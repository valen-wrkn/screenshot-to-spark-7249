CREATE TABLE public.ciclos (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre text NOT NULL UNIQUE CHECK (length(btrim(nombre)) BETWEEN 1 AND 60),
  estado text NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto','cerrado')),
  abierto_el date NOT NULL DEFAULT current_date,
  cerrado_el date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.ciclos TO authenticated;
GRANT ALL ON public.ciclos TO service_role;
ALTER TABLE public.ciclos ENABLE ROW LEVEL SECURITY;
CREATE POLICY ciclos_read ON public.ciclos FOR SELECT TO authenticated USING (skills_private.effective_persona() IS NOT NULL);
CREATE UNIQUE INDEX ciclos_one_open ON public.ciclos ((true)) WHERE estado='abierto';
CREATE TRIGGER ciclos_touch BEFORE UPDATE ON public.ciclos FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
INSERT INTO public.ciclos (nombre) VALUES ('Q4 2026');

CREATE TABLE public.evaluaciones_historial (
  ciclo_id uuid NOT NULL REFERENCES public.ciclos(id),
  persona_id text NOT NULL REFERENCES public.personas(id),
  skill public.skill_key NOT NULL REFERENCES public.skills(clave),
  calificacion public.skill_rating NOT NULL,
  evidencia text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ciclo_id, persona_id, skill)
);
CREATE TABLE public.conversaciones_historial (
  ciclo_id uuid NOT NULL REFERENCES public.ciclos(id),
  persona_id text NOT NULL REFERENCES public.personas(id),
  fecha date NOT NULL,
  notas text NOT NULL,
  acuerdos text NOT NULL DEFAULT '',
  compartida boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ciclo_id, persona_id)
);
CREATE TABLE public.autoevaluaciones_historial (
  ciclo_id uuid NOT NULL REFERENCES public.ciclos(id),
  persona_id text NOT NULL REFERENCES public.personas(id),
  skill public.skill_key NOT NULL REFERENCES public.skills(clave),
  calificacion public.skill_rating NOT NULL,
  evidencia text NOT NULL DEFAULT '',
  fecha_envio date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ciclo_id, persona_id, skill)
);
GRANT SELECT ON public.evaluaciones_historial, public.conversaciones_historial, public.autoevaluaciones_historial TO authenticated;
GRANT ALL ON public.evaluaciones_historial, public.conversaciones_historial, public.autoevaluaciones_historial TO service_role;
ALTER TABLE public.evaluaciones_historial ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversaciones_historial ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.autoevaluaciones_historial ENABLE ROW LEVEL SECURITY;
CREATE INDEX evaluaciones_historial_persona_idx ON public.evaluaciones_historial (persona_id);
CREATE INDEX conversaciones_historial_persona_idx ON public.conversaciones_historial (persona_id);
CREATE INDEX autoevaluaciones_historial_persona_idx ON public.autoevaluaciones_historial (persona_id);
CREATE POLICY conversaciones_historial_read ON public.conversaciones_historial FOR SELECT TO authenticated
  USING (skills_private.can_manage(persona_id) OR (persona_id = skills_private.effective_persona() AND compartida));
CREATE POLICY evaluaciones_historial_read ON public.evaluaciones_historial FOR SELECT TO authenticated
  USING (skills_private.can_manage(persona_id) OR (persona_id = skills_private.effective_persona() AND EXISTS (
    SELECT 1 FROM public.conversaciones_historial c WHERE c.ciclo_id = evaluaciones_historial.ciclo_id AND c.persona_id = evaluaciones_historial.persona_id AND c.compartida)));
CREATE POLICY autoevaluaciones_historial_read ON public.autoevaluaciones_historial FOR SELECT TO authenticated
  USING (persona_id = skills_private.effective_persona() OR skills_private.viewer_role() = 'superadmin' OR (skills_private.can_manage(persona_id) AND fecha_envio IS NOT NULL));

CREATE FUNCTION skills_private.cycle_open() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.ciclos WHERE estado = 'abierto') $$;
REVOKE ALL ON FUNCTION skills_private.cycle_open() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION skills_private.cycle_open() TO authenticated, service_role;

DROP POLICY evaluaciones_write ON public.evaluaciones;
CREATE POLICY evaluaciones_write ON public.evaluaciones FOR ALL TO authenticated
  USING (skills_private.can_manage(persona_id) AND skills_private.cycle_open())
  WITH CHECK (skills_private.can_manage(persona_id) AND skills_private.cycle_open());
DROP POLICY conversaciones_write ON public.conversaciones;
CREATE POLICY conversaciones_write ON public.conversaciones FOR ALL TO authenticated
  USING (skills_private.can_manage(persona_id) AND skills_private.cycle_open())
  WITH CHECK (skills_private.can_manage(persona_id) AND skills_private.cycle_open());
DROP POLICY autoevaluaciones_insert ON public.autoevaluaciones;
CREATE POLICY autoevaluaciones_insert ON public.autoevaluaciones FOR INSERT TO authenticated
  WITH CHECK ((persona_id = skills_private.effective_persona() OR skills_private.viewer_role() = 'superadmin') AND skills_private.cycle_open());
DROP POLICY autoevaluaciones_update ON public.autoevaluaciones;
CREATE POLICY autoevaluaciones_update ON public.autoevaluaciones FOR UPDATE TO authenticated
  USING (((persona_id = skills_private.effective_persona() AND fecha_envio IS NULL) OR skills_private.viewer_role() = 'superadmin') AND skills_private.cycle_open())
  WITH CHECK ((persona_id = skills_private.effective_persona() OR skills_private.viewer_role() = 'superadmin') AND skills_private.cycle_open());
DROP POLICY autoevaluaciones_delete ON public.autoevaluaciones;
CREATE POLICY autoevaluaciones_delete ON public.autoevaluaciones FOR DELETE TO authenticated
  USING (((persona_id = skills_private.effective_persona() AND fecha_envio IS NULL) OR skills_private.viewer_role() = 'superadmin') AND skills_private.cycle_open());

CREATE FUNCTION skills_private.cycle_action(action text, cycle_name text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
      DELETE FROM public.evaluaciones WHERE persona_id IS NOT NULL;
      DELETE FROM public.conversaciones WHERE persona_id IS NOT NULL;
      DELETE FROM public.autoevaluaciones WHERE persona_id IS NOT NULL;
    END IF;
    INSERT INTO public.ciclos (nombre) VALUES (clean);
  ELSE
    RAISE EXCEPTION 'Acción de ciclo inválida.';
  END IF;
END $$;
CREATE FUNCTION public.cycle_action(action text, cycle_name text) RETURNS void LANGUAGE sql SET search_path = public AS $$ SELECT skills_private.cycle_action(action, cycle_name) $$;

CREATE FUNCTION skills_private.admin_update_person(target text, new_job text, new_area text, new_leader text, new_level integer, new_role public.app_role) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE current_row public.personas%ROWTYPE; current_role_value public.app_role; job text := btrim(coalesce(new_job, '')); area_value text := btrim(coalesce(new_area, ''));
BEGIN
  IF public.viewer_role() IS DISTINCT FROM 'superadmin' OR NOT coalesce(public.has_role(auth.uid(), 'superadmin'), false) THEN
    RAISE EXCEPTION 'Solo un superadmin puede cambiar equipos, líderes y roles.';
  END IF;
  SELECT * INTO current_row FROM public.personas WHERE id = target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Persona inexistente.'; END IF;
  IF length(job) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Completá el puesto (hasta 120 caracteres).'; END IF;
  IF length(area_value) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Completá el equipo (hasta 80 caracteres).'; END IF;
  IF new_level IS NULL OR new_level NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'El nivel tiene que ser 1, 2 o 3.'; END IF;
  IF new_role IS NULL THEN RAISE EXCEPTION 'Elegí un rol en la plataforma.'; END IF;
  SELECT role INTO current_role_value FROM public.user_roles WHERE persona_id = target;
  current_role_value := coalesce(current_role_value, 'colaborador');
  IF new_role <> current_role_value THEN
    IF target = public.actual_persona() THEN RAISE EXCEPTION 'No podés cambiar tu propio rol.'; END IF;
    IF new_role = 'colaborador' AND EXISTS (SELECT 1 FROM public.personas WHERE lider = target AND activa) THEN
      RAISE EXCEPTION 'Esta persona tiene gente a cargo: asignales otro líder antes de dejarla como colaboradora.';
    END IF;
  END IF;
  IF new_leader IS NOT NULL AND new_leader IS DISTINCT FROM current_row.lider THEN
    IF new_leader = target THEN RAISE EXCEPTION 'Una persona no puede ser su propio líder.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.personas p JOIN public.user_roles r ON r.persona_id = p.id WHERE p.id = new_leader AND p.activa AND r.role IN ('lider','superadmin')) THEN
      RAISE EXCEPTION 'El nuevo líder tiene que ser una persona activa con rol de líder o superadmin.';
    END IF;
    IF EXISTS (WITH RECURSIVE team AS (SELECT id FROM public.personas WHERE lider = target UNION SELECT p.id FROM public.personas p JOIN team t ON p.lider = t.id) SELECT 1 FROM team WHERE id = new_leader) THEN
      RAISE EXCEPTION 'El nuevo líder depende de esta persona: elegí a alguien de otro equipo.';
    END IF;
  END IF;
  UPDATE public.personas SET rol = job, area = area_value, lider = new_leader, nivel = new_level WHERE id = target;
  INSERT INTO public.user_roles (persona_id, user_id, role, ve_talento) VALUES (target, current_row.user_id, new_role, false)
    ON CONFLICT (persona_id) DO UPDATE SET role = EXCLUDED.role, ve_talento = CASE WHEN EXCLUDED.role = 'lider' THEN public.user_roles.ve_talento ELSE false END;
END $$;
CREATE FUNCTION public.admin_update_person(target text, new_job text, new_area text, new_leader text, new_level integer, new_role public.app_role) RETURNS void LANGUAGE sql SET search_path = public AS $$ SELECT skills_private.admin_update_person(target, new_job, new_area, new_leader, new_level, new_role) $$;

REVOKE ALL ON FUNCTION skills_private.cycle_action(text, text), skills_private.admin_update_person(text, text, text, text, integer, public.app_role), public.cycle_action(text, text), public.admin_update_person(text, text, text, text, integer, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION skills_private.cycle_action(text, text), skills_private.admin_update_person(text, text, text, text, integer, public.app_role), public.cycle_action(text, text), public.admin_update_person(text, text, text, text, integer, public.app_role) TO authenticated, service_role;