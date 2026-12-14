ALTER TABLE public.bets ADD COLUMN acciones jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION skills_private.bet_baseline(target text, goals jsonb)
 RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public' AS $fn$
 SELECT coalesce(jsonb_object_agg(s.clave::text, CASE WHEN EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(goals,'[]'::jsonb)) g WHERE g->>'skill'=s.clave::text) THEN 'BE' ELSE coalesce(e.calificacion::text,'ME') END),'{}'::jsonb)
 FROM public.skills s JOIN public.personas p ON p.id=target AND s.nivel>=p.nivel LEFT JOIN public.evaluaciones e ON e.persona_id=target AND e.skill=s.clave
$fn$;
REVOKE ALL ON FUNCTION skills_private.bet_baseline(text, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION skills_private.validate_bet()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
 IF NEW.tipo NOT IN ('underperformance','crecimiento','contratacion') THEN RAISE EXCEPTION 'Tipo de Bet inválido'; END IF;
 IF jsonb_typeof(NEW.objetivos_rol)<>'array' OR jsonb_array_length(NEW.objetivos_rol)>10 OR EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.objetivos_rol) r WHERE length(trim(coalesce(r->>'objetivo','')))=0 OR length(r->>'objetivo')>3000 OR (r ? 'peso' AND CASE WHEN coalesce(r->>'peso','') ~ '^[0-9]{1,3}$' THEN (r->>'peso')::integer NOT BETWEEN 1 AND 100 ELSE true END)) THEN RAISE EXCEPTION 'Objetivos del rol inválidos'; END IF;
 IF jsonb_typeof(NEW.acciones)<>'array' OR jsonb_array_length(NEW.acciones)>40 OR EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.acciones) a WHERE length(trim(coalesce(a->>'accion','')))=0 OR length(a->>'accion')>3000 OR coalesce(a->>'fecha','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') THEN RAISE EXCEPTION 'Pasos del plan inválidos'; END IF;
 IF NEW.tipo='underperformance' AND NEW.duracion>90 THEN RAISE EXCEPTION 'Underperformance tiene un máximo de 90 días'; END IF;
 IF NEW.tipo='crecimiento' AND NEW.duracion<>90 THEN RAISE EXCEPTION 'Crecimiento dura 90 días'; END IF;
 IF NEW.duracion<1 OR NEW.duracion>730 OR NEW.decision_fecha<=NEW.inicio OR NEW.estado NOT IN ('propuesto','seguimiento','cerrado','descartado') OR jsonb_typeof(NEW.objetivos)<>'array' OR (length(trim(NEW.plan))=0 AND jsonb_array_length(NEW.acciones)=0) THEN RAISE EXCEPTION 'Plan o fechas inválidos'; END IF;
 IF NEW.estado='propuesto' AND (length(trim(NEW.justificacion))=0 OR NEW.propuesto_por IS NULL OR (TG_OP='UPDATE' AND OLD.estado<>'propuesto')) THEN RAISE EXCEPTION 'La propuesta necesita motivo y autor'; END IF;
 IF NEW.estado='descartado' AND (length(trim(coalesce(NEW.motivo,'')))=0 OR (TG_OP='UPDATE' AND OLD.estado NOT IN ('propuesto','descartado')) OR TG_OP='INSERT') THEN RAISE EXCEPTION 'Solo se descarta una propuesta, con motivo'; END IF;
 IF jsonb_array_length(NEW.objetivos)=0 AND jsonb_array_length(NEW.objetivos_rol)=0 THEN RAISE EXCEPTION 'El plan necesita al menos un skill o un objetivo del rol'; END IF;
 IF NEW.persona_id IN (NEW.lider_id,NEW.people_id) OR NOT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.persona_id=NEW.people_id AND r.role='superadmin' AND p.activa) OR NOT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.persona_id=NEW.lider_id AND r.role IN ('lider','superadmin') AND p.activa) THEN RAISE EXCEPTION 'Responsables inválidos'; END IF;
 IF NEW.estado='cerrado' AND (NEW.resultado NOT IN ('superado','no_superado','cancelado') OR NEW.resultado IS NULL OR length(trim(coalesce(NEW.motivo,'')))=0 OR NEW.cierre_fecha IS NULL OR NEW.cierre_fecha<NEW.inicio) THEN RAISE EXCEPTION 'Resultado, motivo y fecha de cierre obligatorios'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.objetivos) o WHERE length(trim(coalesce(o->>'objetivo','')))=0 OR NOT EXISTS(SELECT 1 FROM public.skills s JOIN public.personas p ON p.id=NEW.persona_id WHERE s.clave::text=o->>'skill' AND s.nivel>=p.nivel) OR coalesce(NEW.iniciales->>(o->>'skill'),'') NOT IN ('BE','ME','EE')) THEN RAISE EXCEPTION 'Skills u objetivos inválidos'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(NEW.objetivos))<>(SELECT count(DISTINCT o->>'skill') FROM jsonb_array_elements(NEW.objetivos) o) THEN RAISE EXCEPTION 'Skills duplicados'; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION skills_private.bet_action(input jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b public.bets; ev public.bet_eventos; target text; kind text; sid uuid; baseline jsonb; o jsonb; d integer; ext integer; close_date date; people_owner text; BEGIN
 IF auth.uid() IS NULL OR skills_private.actual_persona() IS NULL THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 kind:=input->>'kind';
 IF kind='open' THEN
  target:=input->>'personId';
  IF skills_private.viewer_role()<>'superadmin' OR NOT coalesce(skills_private.talent_allowed(target),false) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.personas WHERE id=target AND activa) THEN RAISE EXCEPTION 'Persona inactiva'; END IF;
  baseline:=skills_private.bet_baseline(target,input->'goals');
  INSERT INTO public.bets(persona_id,tipo,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,objetivos_rol,iniciales,plan,acuerdos,acciones)
  VALUES(target,coalesce(input->>'type','underperformance'),(input->>'start')::date,(input->>'duration')::integer,(input->>'start')::date+(input->>'duration')::integer,input->>'leaderId',input->>'peopleId',coalesce(input->'goals','[]'::jsonb),coalesce(input->'hardGoals','[]'::jsonb),baseline,input->>'plan',coalesce(input->>'agreements',''),coalesce(input->'steps','[]'::jsonb)) RETURNING * INTO b;
  FOR d IN SELECT skills_private.bet_days(b.duracion) LOOP
   INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END,d,b.inicio+d);
  END LOOP;
  INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'decision',b.duracion,b.decision_fecha);
  INSERT INTO public.estado_talento(persona_id,tipo,bet_inicio) VALUES(target,'bet',b.inicio) ON CONFLICT(persona_id) DO UPDATE SET tipo='bet',bet_inicio=EXCLUDED.bet_inicio;
  RETURN b.id;
 END IF;
 IF kind='propose' THEN
  target:=input->>'personId';
  IF skills_private.viewer_role()<>'lider' OR NOT coalesce(skills_private.talent_allowed(target),false) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.personas WHERE id=target AND activa) THEN RAISE EXCEPTION 'Persona inactiva'; END IF;
  IF length(trim(coalesce(input->>'rationale','')))=0 THEN RAISE EXCEPTION 'Motivo obligatorio'; END IF;
  SELECT r.persona_id INTO people_owner FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.role='superadmin' AND p.activa AND r.persona_id<>target ORDER BY r.persona_id LIMIT 1;
  baseline:=skills_private.bet_baseline(target,input->'goals');
  INSERT INTO public.bets(persona_id,tipo,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,objetivos_rol,iniciales,plan,acuerdos,acciones,estado,justificacion,propuesto_por)
  VALUES(target,input->>'type',(input->>'start')::date,(input->>'duration')::integer,(input->>'start')::date+(input->>'duration')::integer,skills_private.effective_persona(),people_owner,coalesce(input->'goals','[]'::jsonb),coalesce(input->'hardGoals','[]'::jsonb),baseline,input->>'plan',coalesce(input->>'agreements',''),coalesce(input->'steps','[]'::jsonb),'propuesto',trim(input->>'rationale'),skills_private.effective_persona()) RETURNING * INTO b;
  RETURN b.id;
 END IF;
 sid:=(input->>'betId')::uuid;
 SELECT * INTO b FROM public.bets WHERE id=sid FOR UPDATE;
 IF b.id IS NULL OR NOT coalesce(skills_private.talent_allowed(b.persona_id),false) THEN RAISE EXCEPTION 'Bet no disponible'; END IF;
 IF kind='discard' THEN
  IF b.estado<>'propuesto' OR (skills_private.viewer_role()<>'superadmin' AND b.propuesto_por IS DISTINCT FROM skills_private.effective_persona()) THEN RAISE EXCEPTION 'Propuesta no disponible'; END IF;
  IF length(trim(coalesce(input->>'reason','')))=0 THEN RAISE EXCEPTION 'Motivo obligatorio'; END IF;
  UPDATE public.bets SET estado='descartado',motivo=trim(input->>'reason'),cierre_fecha=current_date,version=version+1 WHERE id=b.id;
  RETURN b.id;
 END IF;
 IF kind='confirm' THEN
  IF b.estado<>'propuesto' OR skills_private.viewer_role()<>'superadmin' THEN RAISE EXCEPTION 'Solo People puede confirmar una propuesta'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.personas WHERE id=b.persona_id AND activa) THEN RAISE EXCEPTION 'Persona inactiva'; END IF;
  baseline:=skills_private.bet_baseline(b.persona_id,input->'goals');
  UPDATE public.bets SET estado='seguimiento',tipo=input->>'type',inicio=(input->>'start')::date,duracion=(input->>'duration')::integer,decision_fecha=(input->>'start')::date+(input->>'duration')::integer,lider_id=input->>'leaderId',people_id=input->>'peopleId',plan=input->>'plan',acuerdos=coalesce(input->>'agreements',''),acciones=coalesce(input->'steps','[]'::jsonb),objetivos=coalesce(input->'goals','[]'::jsonb),objetivos_rol=coalesce(input->'hardGoals','[]'::jsonb),iniciales=baseline,version=version+1 WHERE id=b.id RETURNING * INTO b;
  FOR d IN SELECT skills_private.bet_days(b.duracion) LOOP
   IF NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=b.id AND dia=d AND tipo<>'decision') THEN
    INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END,d,b.inicio+d);
   END IF;
  END LOOP;
  INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'decision',b.duracion,b.decision_fecha);
  INSERT INTO public.estado_talento(persona_id,tipo,bet_inicio) VALUES(b.persona_id,'bet',b.inicio) ON CONFLICT(persona_id) DO UPDATE SET tipo='bet',bet_inicio=EXCLUDED.bet_inicio;
  RETURN b.id;
 END IF;
 IF b.estado<>'seguimiento' THEN RAISE EXCEPTION 'Bet no disponible'; END IF;
 IF kind='checkpoint' THEN
  SELECT * INTO ev FROM public.bet_eventos WHERE id=(input->>'eventId')::uuid AND bet_id=b.id AND NOT cancelado FOR UPDATE;
  IF ev.id IS NULL OR (input->>'date')::date<b.inicio THEN RAISE EXCEPTION 'Seguimiento inválido'; END IF;
  FOR o IN SELECT value FROM jsonb_array_elements(b.objetivos) LOOP
   IF coalesce(input->'progress'->(o->>'skill')->>'avance','') NOT IN ('Avanza','Sin cambios','Retrocede') OR length(trim(coalesce(input->'progress'->(o->>'skill')->>'evidencia','')))=0 THEN RAISE EXCEPTION 'Avance y evidencia obligatorios por skill'; END IF;
   IF ev.tipo IN ('revision','decision') AND coalesce(input->'ratings'->>(o->>'skill'),'') NOT IN ('BE','ME','EE') THEN RAISE EXCEPTION 'Recalificá todos los skills del Bet'; END IF;
  END LOOP;
  IF jsonb_array_length(b.objetivos)=0 AND length(trim(coalesce(input->>'comments','')))=0 THEN RAISE EXCEPTION 'Comentarios obligatorios'; END IF;
  UPDATE public.bet_eventos SET registro_fecha=(input->>'date')::date,avances=input->'progress',calificaciones=CASE WHEN ev.tipo IN ('revision','decision') THEN input->'ratings' ELSE '{}'::jsonb END,comentarios=coalesce(input->>'comments',''),proximos_pasos=coalesce(input->>'nextSteps',''),registrado_por=auth.uid() WHERE id=ev.id;
  UPDATE public.bets SET version=version+1 WHERE id=b.id;
  RETURN b.id;
 END IF;
 IF skills_private.viewer_role()<>'superadmin' THEN RAISE EXCEPTION 'Solo People puede cambiar o cerrar un Bet'; END IF;
 IF kind='plan' THEN
  UPDATE public.bets SET tipo=coalesce(input->>'type',tipo),inicio=(input->>'start')::date,duracion=(input->>'duration')::integer,decision_fecha=(input->>'start')::date+(input->>'duration')::integer,lider_id=input->>'leaderId',people_id=input->>'peopleId',plan=input->>'plan',acuerdos=coalesce(input->>'agreements',''),acciones=coalesce(input->'steps','[]'::jsonb),objetivos=coalesce(input->'goals','[]'::jsonb),objetivos_rol=coalesce(input->'hardGoals',objetivos_rol),version=version+1 WHERE id=b.id RETURNING * INTO b;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(b.objetivos) goal_item WHERE NOT b.iniciales ? (goal_item->>'skill')) THEN RAISE EXCEPTION 'No se pueden agregar skills sin calificación inicial'; END IF;
  UPDATE public.bet_eventos SET fecha=b.inicio+dia,cancelado=(dia>=b.duracion) WHERE bet_id=b.id AND registro_fecha IS NULL AND tipo<>'decision';
  UPDATE public.bet_eventos SET fecha=b.decision_fecha,dia=b.duracion WHERE bet_id=b.id AND registro_fecha IS NULL AND tipo='decision' AND NOT cancelado;
  UPDATE public.estado_talento SET bet_inicio=b.inicio WHERE persona_id=b.persona_id;
  RETURN b.id;
 END IF;
 IF kind='close' THEN
  close_date:=(input->>'date')::date;
  IF close_date<b.inicio OR length(trim(coalesce(input->>'reason','')))=0 THEN RAISE EXCEPTION 'Motivo y fecha obligatorios'; END IF;
  IF input->>'outcome'='extender' THEN
   ext:=(input->>'extension')::integer;
   IF ext NOT IN (30,60,90) THEN RAISE EXCEPTION 'Extensión inválida'; END IF;
   UPDATE public.bet_eventos SET cancelado=true WHERE bet_id=b.id AND registro_fecha IS NULL;
   UPDATE public.bets SET decision_fecha=close_date+ext,duracion=close_date+ext-inicio,motivo=input->>'reason',version=version+1 WHERE id=b.id RETURNING * INTO b;
   d:=14; WHILE d<ext LOOP
    INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'checkin',close_date+d-b.inicio,close_date+d); d:=d+14;
   END LOOP;
   INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'decision',b.duracion,b.decision_fecha);
  ELSE
   IF input->>'outcome' NOT IN ('superado','no_superado','cancelado') THEN RAISE EXCEPTION 'Resultado inválido'; END IF;
   UPDATE public.bets SET estado='cerrado',resultado=input->>'outcome',motivo=input->>'reason',cierre_fecha=close_date,version=version+1 WHERE id=b.id;
   UPDATE public.bet_eventos SET cancelado=true WHERE bet_id=b.id AND registro_fecha IS NULL;
   DELETE FROM public.estado_talento WHERE persona_id=b.persona_id AND tipo='bet';
  END IF;
  RETURN b.id;
 END IF;
 RAISE EXCEPTION 'Acción inválida';
END $function$;

CREATE TABLE public.bet_recordatorios (
 id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
 bet_id uuid NOT NULL REFERENCES public.bets(id) ON DELETE CASCADE,
 clave text NOT NULL,
 fecha date NOT NULL,
 canal text NOT NULL,
 mensaje_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (bet_id, clave)
);
GRANT ALL ON public.bet_recordatorios TO service_role;
ALTER TABLE public.bet_recordatorios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bet_recordatorios_no_client_access" ON public.bet_recordatorios FOR ALL TO authenticated USING (false) WITH CHECK (false);
CREATE TRIGGER bet_recordatorios_touch BEFORE UPDATE ON public.bet_recordatorios FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();