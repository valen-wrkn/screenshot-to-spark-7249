ALTER TABLE public.bets ADD COLUMN checkins jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION skills_private.validate_bet_checkins()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
 IF jsonb_typeof(NEW.checkins)<>'array' OR jsonb_array_length(NEW.checkins)>24 OR EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.checkins) c WHERE jsonb_typeof(c)<>'string' OR (c#>>'{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') THEN RAISE EXCEPTION 'Fechas de check-in inválidas'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements_text(NEW.checkins))<>(SELECT count(DISTINCT c) FROM jsonb_array_elements_text(NEW.checkins) c) THEN RAISE EXCEPTION 'Check-ins duplicados'; END IF;
 IF NEW.estado IN ('propuesto','seguimiento') AND (TG_OP='INSERT' OR NEW.checkins IS DISTINCT FROM OLD.checkins OR NEW.inicio IS DISTINCT FROM OLD.inicio) AND EXISTS(SELECT 1 FROM jsonb_array_elements_text(NEW.checkins) c WHERE c::date<NEW.inicio OR c::date>=NEW.decision_fecha) THEN RAISE EXCEPTION 'Los check-ins van entre el inicio y la decisión'; END IF;
 RETURN NEW;
END $function$;

CREATE TRIGGER validate_bet_checkins BEFORE INSERT OR UPDATE ON public.bets FOR EACH ROW EXECUTE FUNCTION skills_private.validate_bet_checkins();

CREATE OR REPLACE FUNCTION skills_private.rebuild_bet_checkins(target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE b public.bets; d integer; c date; BEGIN
 SELECT * INTO b FROM public.bets WHERE id=target;
 DELETE FROM public.bet_eventos WHERE bet_id=b.id AND registro_fecha IS NULL AND tipo<>'decision';
 IF jsonb_array_length(b.checkins)=0 THEN
  FOR d IN SELECT skills_private.bet_days(b.duracion) LOOP
   IF NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=b.id AND dia=d AND tipo<>'decision') THEN
    INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END,d,b.inicio+d);
   END IF;
  END LOOP;
 ELSE
  FOR c IN SELECT v::date FROM jsonb_array_elements_text(b.checkins) v ORDER BY 1 LOOP
   IF NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=b.id AND fecha=c AND tipo<>'decision') THEN
    INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'checkin',c-b.inicio,c);
   END IF;
  END LOOP;
 END IF;
END $function$;

REVOKE ALL ON FUNCTION skills_private.rebuild_bet_checkins(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION skills_private.reconcile_bet_schedule()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE d integer; BEGIN
 IF jsonb_array_length(NEW.checkins)=0 AND NEW.estado='seguimiento' AND (NEW.inicio IS DISTINCT FROM OLD.inicio OR NEW.duracion IS DISTINCT FROM OLD.duracion) AND NEW.decision_fecha=NEW.inicio+NEW.duracion AND NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=NEW.id AND tipo='decision' AND cancelado AND registro_fecha IS NULL) THEN
  FOR d IN SELECT skills_private.bet_days(NEW.duracion) LOOP
   IF NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=NEW.id AND dia=d AND tipo=CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END) THEN INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(NEW.id,CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END,d,NEW.inicio+d); END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION skills_private.bet_action(input jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b public.bets; ev public.bet_eventos; target text; kind text; sid uuid; baseline jsonb; o jsonb; d integer; ext integer; close_date date; people_owner text; had_custom boolean; BEGIN
 IF auth.uid() IS NULL OR skills_private.actual_persona() IS NULL THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 kind:=input->>'kind';
 IF kind='open' THEN
  target:=input->>'personId';
  IF skills_private.viewer_role()<>'superadmin' OR NOT coalesce(skills_private.talent_allowed(target),false) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.personas WHERE id=target AND activa) THEN RAISE EXCEPTION 'Persona inactiva'; END IF;
  baseline:=skills_private.bet_baseline(target,input->'goals');
  INSERT INTO public.bets(persona_id,tipo,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,objetivos_rol,iniciales,plan,acuerdos,acciones,checkins)
  VALUES(target,coalesce(input->>'type','underperformance'),(input->>'start')::date,(input->>'duration')::integer,(input->>'start')::date+(input->>'duration')::integer,input->>'leaderId',input->>'peopleId',coalesce(input->'goals','[]'::jsonb),coalesce(input->'hardGoals','[]'::jsonb),baseline,input->>'plan',coalesce(input->>'agreements',''),coalesce(input->'steps','[]'::jsonb),coalesce(input->'checkins','[]'::jsonb)) RETURNING * INTO b;
  FOR d IN SELECT skills_private.bet_days(b.duracion) LOOP
   INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END,d,b.inicio+d);
  END LOOP;
  INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'decision',b.duracion,b.decision_fecha);
  IF jsonb_array_length(b.checkins)>0 THEN PERFORM skills_private.rebuild_bet_checkins(b.id); END IF;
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
  INSERT INTO public.bets(persona_id,tipo,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,objetivos_rol,iniciales,plan,acuerdos,acciones,checkins,estado,justificacion,propuesto_por)
  VALUES(target,input->>'type',(input->>'start')::date,(input->>'duration')::integer,(input->>'start')::date+(input->>'duration')::integer,skills_private.effective_persona(),people_owner,coalesce(input->'goals','[]'::jsonb),coalesce(input->'hardGoals','[]'::jsonb),baseline,input->>'plan',coalesce(input->>'agreements',''),coalesce(input->'steps','[]'::jsonb),coalesce(input->'checkins','[]'::jsonb),'propuesto',trim(input->>'rationale'),skills_private.effective_persona()) RETURNING * INTO b;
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
  UPDATE public.bets SET estado='seguimiento',tipo=input->>'type',inicio=(input->>'start')::date,duracion=(input->>'duration')::integer,decision_fecha=(input->>'start')::date+(input->>'duration')::integer,lider_id=input->>'leaderId',people_id=input->>'peopleId',plan=input->>'plan',acuerdos=coalesce(input->>'agreements',''),acciones=coalesce(input->'steps','[]'::jsonb),checkins=coalesce(input->'checkins',checkins),objetivos=coalesce(input->'goals','[]'::jsonb),objetivos_rol=coalesce(input->'hardGoals','[]'::jsonb),iniciales=baseline,version=version+1 WHERE id=b.id RETURNING * INTO b;
  FOR d IN SELECT skills_private.bet_days(b.duracion) LOOP
   IF NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=b.id AND dia=d AND tipo<>'decision') THEN
    INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END,d,b.inicio+d);
   END IF;
  END LOOP;
  INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'decision',b.duracion,b.decision_fecha);
  IF jsonb_array_length(b.checkins)>0 THEN PERFORM skills_private.rebuild_bet_checkins(b.id); END IF;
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
  had_custom:=jsonb_array_length(b.checkins)>0;
  UPDATE public.bets SET tipo=coalesce(input->>'type',tipo),inicio=(input->>'start')::date,duracion=(input->>'duration')::integer,decision_fecha=(input->>'start')::date+(input->>'duration')::integer,lider_id=input->>'leaderId',people_id=input->>'peopleId',plan=input->>'plan',acuerdos=coalesce(input->>'agreements',''),acciones=coalesce(input->'steps','[]'::jsonb),checkins=coalesce(input->'checkins',checkins),objetivos=coalesce(input->'goals','[]'::jsonb),objetivos_rol=coalesce(input->'hardGoals',objetivos_rol),version=version+1 WHERE id=b.id RETURNING * INTO b;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(b.objetivos) goal_item WHERE NOT b.iniciales ? (goal_item->>'skill')) THEN RAISE EXCEPTION 'No se pueden agregar skills sin calificación inicial'; END IF;
  UPDATE public.bet_eventos SET fecha=b.inicio+dia,cancelado=(dia>=b.duracion) WHERE bet_id=b.id AND registro_fecha IS NULL AND tipo<>'decision';
  UPDATE public.bet_eventos SET fecha=b.decision_fecha,dia=b.duracion WHERE bet_id=b.id AND registro_fecha IS NULL AND tipo='decision' AND NOT cancelado;
  IF had_custom OR jsonb_array_length(b.checkins)>0 THEN PERFORM skills_private.rebuild_bet_checkins(b.id); END IF;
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