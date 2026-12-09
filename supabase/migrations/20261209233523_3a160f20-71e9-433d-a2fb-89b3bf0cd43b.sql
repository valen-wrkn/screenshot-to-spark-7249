ALTER TABLE public.bets
  ADD COLUMN justificacion text NOT NULL DEFAULT '',
  ADD COLUMN propuesto_por text REFERENCES public.personas(id),
  ADD CONSTRAINT bets_justificacion_len CHECK (length(justificacion)<=10000);
CREATE INDEX bets_proposer ON public.bets(propuesto_por);
DROP INDEX public.bets_one_active;
CREATE UNIQUE INDEX bets_one_active ON public.bets(persona_id) WHERE estado IN ('seguimiento','propuesto');

CREATE OR REPLACE FUNCTION skills_private.validate_bet()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
 IF NEW.tipo NOT IN ('underperformance','crecimiento','contratacion') THEN RAISE EXCEPTION 'Tipo de Bet inválido'; END IF;
 IF jsonb_typeof(NEW.objetivos_rol)<>'array' OR jsonb_array_length(NEW.objetivos_rol)>10 OR EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.objetivos_rol) r WHERE length(trim(coalesce(r->>'objetivo','')))=0 OR length(r->>'objetivo')>3000 OR coalesce(r->>'peso','') !~ '^[0-9]{1,3}$' OR (r->>'peso')::integer NOT BETWEEN 1 AND 100) THEN RAISE EXCEPTION 'Objetivos del rol inválidos'; END IF;
 IF jsonb_array_length(NEW.objetivos_rol)>0 AND (SELECT sum((r->>'peso')::integer) FROM jsonb_array_elements(NEW.objetivos_rol) r)<>100 THEN RAISE EXCEPTION 'Los pesos de los objetivos del rol deben sumar 100'; END IF;
 IF NEW.tipo='underperformance' AND NEW.duracion>90 THEN RAISE EXCEPTION 'Underperformance tiene un máximo de 90 días'; END IF;
 IF NEW.tipo='crecimiento' AND NEW.duracion<>90 THEN RAISE EXCEPTION 'Crecimiento dura 90 días'; END IF;
 IF NEW.duracion<1 OR NEW.duracion>730 OR NEW.decision_fecha<=NEW.inicio OR NEW.estado NOT IN ('propuesto','seguimiento','cerrado','descartado') OR jsonb_typeof(NEW.objetivos)<>'array' OR length(trim(NEW.plan))=0 THEN RAISE EXCEPTION 'Plan o fechas inválidos'; END IF;
 IF NEW.estado='propuesto' AND (length(trim(NEW.justificacion))=0 OR NEW.propuesto_por IS NULL OR (TG_OP='UPDATE' AND OLD.estado<>'propuesto')) THEN RAISE EXCEPTION 'La propuesta necesita motivo y autor'; END IF;
 IF NEW.estado='descartado' AND (length(trim(coalesce(NEW.motivo,'')))=0 OR (TG_OP='UPDATE' AND OLD.estado NOT IN ('propuesto','descartado')) OR TG_OP='INSERT') THEN RAISE EXCEPTION 'Solo se descarta una propuesta, con motivo'; END IF;
 IF jsonb_array_length(NEW.objetivos)=0 AND (NEW.tipo='underperformance' OR jsonb_array_length(NEW.objetivos_rol)=0) THEN RAISE EXCEPTION 'El plan necesita al menos un skill o un objetivo del rol'; END IF;
 IF NEW.persona_id IN (NEW.lider_id,NEW.people_id) OR NOT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.persona_id=NEW.people_id AND r.role='superadmin' AND p.activa) OR NOT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.persona_id=NEW.lider_id AND r.role IN ('lider','superadmin') AND p.activa) THEN RAISE EXCEPTION 'Responsables inválidos'; END IF;
 IF NEW.estado='cerrado' AND (NEW.resultado NOT IN ('superado','no_superado','cancelado') OR NEW.resultado IS NULL OR length(trim(coalesce(NEW.motivo,'')))=0 OR NEW.cierre_fecha IS NULL OR NEW.cierre_fecha<NEW.inicio) THEN RAISE EXCEPTION 'Resultado, motivo y fecha de cierre obligatorios'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.objetivos) o WHERE length(trim(coalesce(o->>'objetivo','')))=0 OR NOT EXISTS(SELECT 1 FROM public.skills s JOIN public.personas p ON p.id=NEW.persona_id WHERE s.clave::text=o->>'skill' AND s.nivel>=p.nivel) OR coalesce(NEW.iniciales->>(o->>'skill'),'') NOT IN ('BE','ME','EE')) THEN RAISE EXCEPTION 'Skills u objetivos inválidos'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(NEW.objetivos))<>(SELECT count(DISTINCT o->>'skill') FROM jsonb_array_elements(NEW.objetivos) o) THEN RAISE EXCEPTION 'Skills duplicados'; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION skills_private.validate_bet_recipients()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
 IF EXISTS(SELECT 1 FROM public.personas target JOIN public.personas recipient ON recipient.id IN (NEW.lider_id,NEW.people_id) WHERE target.id=NEW.persona_id AND lower(target.email)=lower(recipient.email)) THEN RAISE EXCEPTION 'La persona evaluada nunca puede ser invitada'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE persona_id=NEW.lider_id AND role='superadmin') THEN
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE persona_id=NEW.lider_id AND role='lider' AND ve_talento) OR NOT EXISTS(WITH RECURSIVE team AS (SELECT id FROM public.personas WHERE lider=NEW.lider_id UNION SELECT p.id FROM public.personas p JOIN team t ON p.lider=t.id) SELECT 1 FROM team WHERE id=NEW.persona_id) THEN RAISE EXCEPTION 'El líder debe estar habilitado y gestionar esa persona'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND OLD.estado<>'propuesto' AND NEW.iniciales IS DISTINCT FROM OLD.iniciales THEN RAISE EXCEPTION 'La evaluación inicial es inmutable'; END IF;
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
  SELECT coalesce(jsonb_object_agg(skill::text,calificacion::text),'{}') INTO baseline FROM public.evaluaciones WHERE persona_id=target;
  INSERT INTO public.bets(persona_id,tipo,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,objetivos_rol,iniciales,plan,acuerdos)
  VALUES(target,coalesce(input->>'type','underperformance'),(input->>'start')::date,(input->>'duration')::integer,(input->>'start')::date+(input->>'duration')::integer,input->>'leaderId',input->>'peopleId',coalesce(input->'goals','[]'::jsonb),coalesce(input->'hardGoals','[]'::jsonb),baseline,input->>'plan',coalesce(input->>'agreements','')) RETURNING * INTO b;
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
  SELECT coalesce(jsonb_object_agg(skill::text,calificacion::text),'{}') INTO baseline FROM public.evaluaciones WHERE persona_id=target;
  INSERT INTO public.bets(persona_id,tipo,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,objetivos_rol,iniciales,plan,acuerdos,estado,justificacion,propuesto_por)
  VALUES(target,input->>'type',(input->>'start')::date,(input->>'duration')::integer,(input->>'start')::date+(input->>'duration')::integer,skills_private.effective_persona(),people_owner,coalesce(input->'goals','[]'::jsonb),coalesce(input->'hardGoals','[]'::jsonb),baseline,input->>'plan',coalesce(input->>'agreements',''),'propuesto',trim(input->>'rationale'),skills_private.effective_persona()) RETURNING * INTO b;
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
  SELECT coalesce(jsonb_object_agg(skill::text,calificacion::text),'{}') INTO baseline FROM public.evaluaciones WHERE persona_id=b.persona_id;
  UPDATE public.bets SET estado='seguimiento',tipo=input->>'type',inicio=(input->>'start')::date,duracion=(input->>'duration')::integer,decision_fecha=(input->>'start')::date+(input->>'duration')::integer,lider_id=input->>'leaderId',people_id=input->>'peopleId',plan=input->>'plan',acuerdos=coalesce(input->>'agreements',''),objetivos=coalesce(input->'goals','[]'::jsonb),objetivos_rol=coalesce(input->'hardGoals','[]'::jsonb),iniciales=baseline,version=version+1 WHERE id=b.id RETURNING * INTO b;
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
  UPDATE public.bets SET tipo=coalesce(input->>'type',tipo),inicio=(input->>'start')::date,duracion=(input->>'duration')::integer,decision_fecha=(input->>'start')::date+(input->>'duration')::integer,lider_id=input->>'leaderId',people_id=input->>'peopleId',plan=input->>'plan',acuerdos=coalesce(input->>'agreements',''),objetivos=coalesce(input->'goals','[]'::jsonb),objetivos_rol=coalesce(input->'hardGoals',objetivos_rol),version=version+1 WHERE id=b.id RETURNING * INTO b;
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