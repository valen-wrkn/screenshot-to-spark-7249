CREATE TABLE public.calibraciones (
  persona_id text NOT NULL PRIMARY KEY REFERENCES public.personas(id),
  estado text NOT NULL CHECK (estado IN ('listo','calibrado','final')),
  listo_el timestamptz NOT NULL DEFAULT now(),
  calibrado_el timestamptz,
  calibrado_por text REFERENCES public.personas(id),
  final_el timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.calibraciones_historial (
  ciclo_id uuid NOT NULL REFERENCES public.ciclos(id),
  persona_id text NOT NULL REFERENCES public.personas(id),
  estado text NOT NULL,
  listo_el timestamptz NOT NULL,
  calibrado_el timestamptz,
  calibrado_por text REFERENCES public.personas(id),
  final_el timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ciclo_id, persona_id)
);
GRANT SELECT ON public.calibraciones, public.calibraciones_historial TO authenticated;
GRANT ALL ON public.calibraciones, public.calibraciones_historial TO service_role;
ALTER TABLE public.calibraciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calibraciones_historial ENABLE ROW LEVEL SECURITY;
CREATE POLICY calibraciones_read ON public.calibraciones FOR SELECT TO authenticated USING (skills_private.can_manage(persona_id));
CREATE POLICY calibraciones_historial_read ON public.calibraciones_historial FOR SELECT TO authenticated USING (skills_private.can_manage(persona_id));
CREATE INDEX calibraciones_calibrado_por_idx ON public.calibraciones (calibrado_por);
CREATE INDEX calibraciones_historial_persona_idx ON public.calibraciones_historial (persona_id);
CREATE INDEX calibraciones_historial_calibrado_por_idx ON public.calibraciones_historial (calibrado_por);
CREATE TRIGGER calibraciones_touch BEFORE UPDATE ON public.calibraciones FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.calibraciones (persona_id, estado, calibrado_el, final_el)
  SELECT persona_id, 'final', now(), now() FROM public.conversaciones;

CREATE FUNCTION skills_private.evaluation_stage(target text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT estado FROM public.calibraciones WHERE persona_id = target), 'borrador') $$;
REVOKE ALL ON FUNCTION skills_private.evaluation_stage(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION skills_private.evaluation_stage(text) TO authenticated, service_role;

DROP POLICY evaluaciones_write ON public.evaluaciones;
CREATE POLICY evaluaciones_write ON public.evaluaciones FOR ALL TO authenticated
  USING (skills_private.can_manage(persona_id) AND skills_private.cycle_open() AND skills_private.evaluation_stage(persona_id) <> 'final')
  WITH CHECK (skills_private.can_manage(persona_id) AND skills_private.cycle_open() AND skills_private.evaluation_stage(persona_id) <> 'final');
DROP POLICY conversaciones_write ON public.conversaciones;
CREATE POLICY conversaciones_write ON public.conversaciones FOR ALL TO authenticated
  USING (skills_private.can_manage(persona_id) AND skills_private.cycle_open() AND skills_private.evaluation_stage(persona_id) = 'final')
  WITH CHECK (skills_private.can_manage(persona_id) AND skills_private.cycle_open() AND skills_private.evaluation_stage(persona_id) = 'final');

CREATE FUNCTION skills_private.calibration_action(target text, action text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE stage text; needed integer; rated integer; admin boolean;
BEGIN
  IF NOT coalesce(skills_private.can_manage(target), false) OR target = public.effective_persona() THEN
    RAISE EXCEPTION 'No podés cambiar la evaluación de esta persona.';
  END IF;
  IF NOT skills_private.cycle_open() THEN
    RAISE EXCEPTION 'El ciclo está cerrado: las evaluaciones quedan en solo lectura.';
  END IF;
  PERFORM 1 FROM public.personas WHERE id = target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Persona inexistente.'; END IF;
  admin := public.viewer_role() = 'superadmin' AND coalesce(public.has_role(auth.uid(), 'superadmin'), false);
  stage := skills_private.evaluation_stage(target);
  SELECT count(*) INTO needed FROM public.skills s JOIN public.personas p ON p.id = target WHERE s.nivel >= p.nivel;
  SELECT count(*) INTO rated FROM public.evaluaciones e JOIN public.skills s ON s.clave = e.skill JOIN public.personas p ON p.id = e.persona_id
    WHERE e.persona_id = target AND s.nivel >= p.nivel AND btrim(e.evidencia) <> '';
  IF action = 'ready' THEN
    IF stage <> 'borrador' THEN RAISE EXCEPTION 'Esta evaluación ya está marcada como lista para calibrar.'; END IF;
    IF rated < needed THEN RAISE EXCEPTION 'Calificá todos los skills con su evidencia antes de marcar el borrador como listo para calibrar.'; END IF;
    INSERT INTO public.calibraciones (persona_id, estado) VALUES (target, 'listo');
  ELSIF action = 'calibrate' THEN
    IF NOT admin THEN RAISE EXCEPTION 'Solo People puede marcar una evaluación como calibrada.'; END IF;
    IF stage <> 'listo' THEN RAISE EXCEPTION 'Solo se puede calibrar una evaluación que el líder marcó como lista para calibrar.'; END IF;
    UPDATE public.calibraciones SET estado = 'calibrado', calibrado_el = now(), calibrado_por = public.actual_persona() WHERE persona_id = target;
  ELSIF action = 'final' THEN
    IF stage <> 'calibrado' THEN RAISE EXCEPTION 'People todavía no marcó esta evaluación como calibrada.'; END IF;
    IF rated < needed THEN RAISE EXCEPTION 'Calificá todos los skills con su evidencia antes de guardar la versión final.'; END IF;
    UPDATE public.calibraciones SET estado = 'final', final_el = now() WHERE persona_id = target;
  ELSIF action = 'reopen' THEN
    IF NOT admin THEN RAISE EXCEPTION 'Solo People puede reabrir una versión final.'; END IF;
    IF stage <> 'final' THEN RAISE EXCEPTION 'Esta evaluación no tiene una versión final guardada.'; END IF;
    UPDATE public.calibraciones SET estado = 'calibrado', final_el = NULL WHERE persona_id = target;
  ELSE
    RAISE EXCEPTION 'Acción de calibración inválida.';
  END IF;
END $$;
CREATE FUNCTION public.calibration_action(target text, action text) RETURNS void LANGUAGE sql SET search_path = public AS $$ SELECT skills_private.calibration_action(target, action) $$;
REVOKE ALL ON FUNCTION skills_private.calibration_action(text, text), public.calibration_action(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION skills_private.calibration_action(text, text), public.calibration_action(text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION skills_private.cycle_action(action text, cycle_name text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE previous uuid; clean text := btrim(coalesce(cycle_name, ''));
BEGIN
  IF public.viewer_role() IS DISTINCT FROM 'superadmin' OR NOT coalesce(public.has_role(auth.uid(), 'superadmin'), false) THEN
    RAISE EXCEPTION 'Solo un superadmin puede abrir o cerrar ciclos.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('skills_cycle_action'));
  IF action = 'close' THEN
    UPDATE public.ciclos SET estado = 'cerrado', cerrado_el = current_date WHERE estado = 'abierto';
    IF NOT FOUND THEN RAISE EXCEPTION 'No hay un ciclo abierto.'; END IF;
  ELSIF action = 'reopen' THEN
    IF EXISTS (SELECT 1 FROM public.ciclos WHERE estado = 'abierto') THEN RAISE EXCEPTION 'Ya hay un ciclo abierto.'; END IF;
    SELECT id INTO previous FROM public.ciclos ORDER BY created_at DESC LIMIT 1;
    IF previous IS NULL THEN RAISE EXCEPTION 'No hay un ciclo para reabrir.'; END IF;
    UPDATE public.ciclos SET estado = 'abierto', cerrado_el = NULL WHERE id = previous;
  ELSIF action = 'open' THEN
    IF EXISTS (SELECT 1 FROM public.ciclos WHERE estado = 'abierto') THEN RAISE EXCEPTION 'Cerrá el ciclo actual antes de abrir uno nuevo.'; END IF;
    IF length(clean) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Poné un nombre de hasta 60 caracteres para el ciclo.'; END IF;
    IF EXISTS (SELECT 1 FROM public.ciclos WHERE lower(nombre) = lower(clean)) THEN RAISE EXCEPTION 'Ya existe un ciclo con ese nombre.'; END IF;
    SELECT id INTO previous FROM public.ciclos ORDER BY created_at DESC LIMIT 1;
    IF previous IS NOT NULL THEN
      INSERT INTO public.evaluaciones_historial (ciclo_id, persona_id, skill, calificacion, evidencia, created_at, updated_at)
        SELECT previous, persona_id, skill, calificacion, evidencia, created_at, updated_at FROM public.evaluaciones;
      INSERT INTO public.conversaciones_historial (ciclo_id, persona_id, fecha, notas, acuerdos, compartida, created_at, updated_at)
        SELECT previous, persona_id, fecha, notas, acuerdos, compartida, created_at, updated_at FROM public.conversaciones;
      INSERT INTO public.autoevaluaciones_historial (ciclo_id, persona_id, skill, calificacion, evidencia, fecha_envio, created_at, updated_at)
        SELECT previous, persona_id, skill, calificacion, evidencia, fecha_envio, created_at, updated_at FROM public.autoevaluaciones;
      INSERT INTO public.calibraciones_historial (ciclo_id, persona_id, estado, listo_el, calibrado_el, calibrado_por, final_el, created_at, updated_at)
        SELECT previous, persona_id, estado, listo_el, calibrado_el, calibrado_por, final_el, created_at, updated_at FROM public.calibraciones;
      DELETE FROM public.evaluaciones WHERE persona_id IS NOT NULL;
      DELETE FROM public.conversaciones WHERE persona_id IS NOT NULL;
      DELETE FROM public.autoevaluaciones WHERE persona_id IS NOT NULL;
      DELETE FROM public.calibraciones WHERE persona_id IS NOT NULL;
    END IF;
    INSERT INTO public.ciclos (nombre) VALUES (clean);
  ELSE
    RAISE EXCEPTION 'Acción de ciclo inválida.';
  END IF;
END $$;