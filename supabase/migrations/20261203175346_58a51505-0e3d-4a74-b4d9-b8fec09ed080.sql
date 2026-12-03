CREATE OR REPLACE FUNCTION skills_private.bet_action(input jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b public.bets; ev public.bet_eventos; target text; kind text; sid uuid; baseline jsonb; o jsonb; d integer; ext integer; close_date date; BEGIN
 IF auth.uid() IS NULL OR skills_private.actual_persona() IS NULL THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 kind:=input->>'kind';
 IF kind='open' THEN
  target:=input->>'personId';
  IF skills_private.viewer_role()<>'superadmin' OR NOT coalesce(skills_private.talent_allowed(target),false) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.personas WHERE id=target AND activa) THEN RAISE EXCEPTION 'Persona inactiva'; END IF;
  SELECT coalesce(jsonb_object_agg(skill::text,calificacion::text),'{}') INTO baseline FROM public.evaluaciones WHERE persona_id=target;
  INSERT INTO public.bets(persona_id,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,iniciales,plan,acuerdos)
  VALUES(target,(input->>'start')::date,(input->>'duration')::integer,(input->>'start')::date+(input->>'duration')::integer,input->>'leaderId',input->>'peopleId',input->'goals',baseline,input->>'plan',coalesce(input->>'agreements','')) RETURNING * INTO b;
  FOREACH d IN ARRAY ARRAY[14,28,45,56,70,84] LOOP
   IF d<b.duracion THEN INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END,d,b.inicio+d); END IF;
  END LOOP;
  INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'decision',b.duracion,b.decision_fecha);
  INSERT INTO public.estado_talento(persona_id,tipo,bet_inicio) VALUES(target,'bet',b.inicio) ON CONFLICT(persona_id) DO UPDATE SET tipo='bet',bet_inicio=EXCLUDED.bet_inicio;
  RETURN b.id;
 END IF;
 sid:=(input->>'betId')::uuid;
 SELECT * INTO b FROM public.bets WHERE id=sid FOR UPDATE;
 IF b.id IS NULL OR NOT coalesce(skills_private.talent_allowed(b.persona_id),false) OR b.estado<>'seguimiento' THEN RAISE EXCEPTION 'Bet no disponible'; END IF;
 IF kind='checkpoint' THEN
  SELECT * INTO ev FROM public.bet_eventos WHERE id=(input->>'eventId')::uuid AND bet_id=b.id AND NOT cancelado FOR UPDATE;
  IF ev.id IS NULL OR (input->>'date')::date<b.inicio THEN RAISE EXCEPTION 'Seguimiento inválido'; END IF;
  FOR o IN SELECT value FROM jsonb_array_elements(b.objetivos) LOOP
   IF coalesce(input->'progress'->(o->>'skill')->>'avance','') NOT IN ('Avanza','Sin cambios','Retrocede') OR length(trim(coalesce(input->'progress'->(o->>'skill')->>'evidencia','')))=0 THEN RAISE EXCEPTION 'Avance y evidencia obligatorios por skill'; END IF;
   IF ev.tipo IN ('revision','decision') AND coalesce(input->'ratings'->>(o->>'skill'),'') NOT IN ('BE','ME','EE') THEN RAISE EXCEPTION 'Recalificá todos los skills del Bet'; END IF;
  END LOOP;
  UPDATE public.bet_eventos SET registro_fecha=(input->>'date')::date,avances=input->'progress',calificaciones=CASE WHEN ev.tipo IN ('revision','decision') THEN input->'ratings' ELSE '{}'::jsonb END,comentarios=coalesce(input->>'comments',''),proximos_pasos=coalesce(input->>'nextSteps',''),registrado_por=auth.uid() WHERE id=ev.id;
  UPDATE public.bets SET version=version+1 WHERE id=b.id;
  RETURN b.id;
 END IF;
 IF skills_private.viewer_role()<>'superadmin' THEN RAISE EXCEPTION 'Solo People puede cambiar o cerrar un Bet'; END IF;
 IF kind='plan' THEN
  UPDATE public.bets SET inicio=(input->>'start')::date,duracion=(input->>'duration')::integer,decision_fecha=(input->>'start')::date+(input->>'duration')::integer,lider_id=input->>'leaderId',people_id=input->>'peopleId',plan=input->>'plan',acuerdos=coalesce(input->>'agreements',''),objetivos=input->'goals',version=version+1 WHERE id=b.id RETURNING * INTO b;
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