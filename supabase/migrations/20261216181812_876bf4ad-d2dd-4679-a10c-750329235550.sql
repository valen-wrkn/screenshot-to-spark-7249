ALTER TABLE public.user_roles ADD COLUMN administra boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION skills_private.people_admin() RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$ SELECT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.user_id=auth.uid() AND r.administra AND r.role='superadmin' AND p.activa AND r.persona_id=skills_private.effective_persona()) $fn$;
REVOKE ALL ON FUNCTION skills_private.people_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION skills_private.people_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.people_admin() RETURNS boolean
 LANGUAGE sql STABLE SET search_path TO 'public'
AS $fn$ SELECT skills_private.people_admin() $fn$;
REVOKE ALL ON FUNCTION public.people_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.people_admin() TO authenticated, service_role;

CREATE FUNCTION pg_temp.patch_fn(fn regprocedure, old text, new text) RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE def text := pg_get_functiondef(fn);
BEGIN
  IF position(old in def)=0 THEN RAISE EXCEPTION 'Patch target not found in %: %', fn, old; END IF;
  EXECUTE replace(def, old, new);
END $fn$;

-- Administration belongs to the People admin, not to every superadmin.
SELECT pg_temp.patch_fn('skills_private.admin_update_person(text,text,text,text,integer,app_role)'::regprocedure,
 $q1$public.viewer_role() IS DISTINCT FROM 'superadmin' OR NOT coalesce(public.has_role(auth.uid(), 'superadmin'), false)$q1$,
 $q2$NOT skills_private.people_admin()$q2$);
SELECT pg_temp.patch_fn('skills_private.cycle_action(text,text)'::regprocedure,
 $q1$public.viewer_role() IS DISTINCT FROM 'superadmin' OR NOT coalesce(public.has_role(auth.uid(), 'superadmin'), false)$q1$,
 $q2$NOT skills_private.people_admin()$q2$);
SELECT pg_temp.patch_fn('skills_private.set_talent_permission(text,boolean)'::regprocedure,
 $q1$public.viewer_role()<>'superadmin' OR NOT public.has_role(auth.uid(),'superadmin')$q1$,
 $q2$NOT skills_private.people_admin()$q2$);
SELECT pg_temp.patch_fn('skills_private.calibration_action(text,text)'::regprocedure,
 $q1$public.viewer_role() = 'superadmin' AND coalesce(public.has_role(auth.uid(), 'superadmin'), false)$q1$,
 $q2$skills_private.people_admin()$q2$);
SELECT pg_temp.patch_fn('skills_private.effective_persona()'::regprocedure,
 $q1$NOT public.has_role(auth.uid(),'superadmin')$q1$,
 $q2$NOT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.user_id=auth.uid() AND r.administra AND r.role='superadmin' AND p.activa)$q2$);

DROP POLICY personas_admin ON public.personas;
CREATE POLICY personas_admin ON public.personas FOR UPDATE TO authenticated USING (skills_private.people_admin()) WITH CHECK (skills_private.people_admin());

-- Draft Bets: saved incomplete, never scheduled until People starts them.
SELECT pg_temp.patch_fn('skills_private.validate_bet()'::regprocedure,
 $q1$'propuesto','seguimiento','cerrado','descartado')$q1$,
 $q2$'borrador','propuesto','seguimiento','cerrado','descartado')$q2$);
SELECT pg_temp.patch_fn('skills_private.validate_bet()'::regprocedure,
 $q1$OR (length(trim(NEW.plan))=0 AND jsonb_array_length(NEW.acciones)=0)$q1$,
 $q2$OR (NEW.estado<>'borrador' AND length(trim(NEW.plan))=0 AND jsonb_array_length(NEW.acciones)=0)$q2$);
SELECT pg_temp.patch_fn('skills_private.validate_bet()'::regprocedure,
 $q1$coalesce(a->>'fecha','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'$q1$,
 $q2$(coalesce(a->>'fecha','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND NOT (NEW.estado='borrador' AND coalesce(a->>'fecha','')=''))$q2$);
SELECT pg_temp.patch_fn('skills_private.validate_bet()'::regprocedure,
 $q1$OLD.estado NOT IN ('propuesto','descartado')$q1$,
 $q2$OLD.estado NOT IN ('propuesto','borrador','descartado')$q2$);
SELECT pg_temp.patch_fn('skills_private.validate_bet()'::regprocedure,
 $q1$IF jsonb_array_length(NEW.objetivos)=0 AND jsonb_array_length(NEW.objetivos_rol)=0 THEN$q1$,
 $q2$IF NEW.estado<>'borrador' AND jsonb_array_length(NEW.objetivos)=0 AND jsonb_array_length(NEW.objetivos_rol)=0 THEN$q2$);
SELECT pg_temp.patch_fn('skills_private.validate_bet()'::regprocedure,
 $q1$IF NEW.estado='propuesto' AND (length(trim(NEW.justificacion))=0$q1$,
 $q2$IF NEW.estado='borrador' AND TG_OP='UPDATE' AND OLD.estado<>'borrador' THEN RAISE EXCEPTION 'Un Bet iniciado no vuelve a borrador'; END IF;
 IF NEW.estado='propuesto' AND (length(trim(NEW.justificacion))=0$q2$);
SELECT pg_temp.patch_fn('skills_private.validate_bet_checkins()'::regprocedure,
 $q1$(TG_OP='INSERT' OR NEW.checkins IS DISTINCT FROM OLD.checkins OR NEW.inicio IS DISTINCT FROM OLD.inicio)$q1$,
 $q2$(TG_OP='INSERT' OR NEW.checkins IS DISTINCT FROM OLD.checkins OR NEW.inicio IS DISTINCT FROM OLD.inicio OR NEW.estado IS DISTINCT FROM OLD.estado OR NEW.decision_fecha IS DISTINCT FROM OLD.decision_fecha)$q2$);

SELECT pg_temp.patch_fn('skills_private.bet_action(jsonb)'::regprocedure,
 $q1$IF b.estado<>'propuesto' OR skills_private.viewer_role()<>'superadmin' THEN$q1$,
 $q2$IF b.estado NOT IN ('propuesto','borrador') OR skills_private.viewer_role()<>'superadmin' THEN$q2$);
SELECT pg_temp.patch_fn('skills_private.bet_action(jsonb)'::regprocedure,
 $q1$IF b.estado<>'propuesto' OR (skills_private.viewer_role()<>'superadmin' AND b.propuesto_por IS DISTINCT FROM skills_private.effective_persona()) THEN$q1$,
 $q2$IF b.estado NOT IN ('propuesto','borrador') OR (skills_private.viewer_role()<>'superadmin' AND (b.estado='borrador' OR b.propuesto_por IS DISTINCT FROM skills_private.effective_persona())) THEN$q2$);
SELECT pg_temp.patch_fn('skills_private.bet_action(jsonb)'::regprocedure,
 $q1$AND r.persona_id<>target ORDER BY r.persona_id LIMIT 1$q1$,
 $q2$AND r.persona_id<>target ORDER BY r.administra DESC, r.persona_id LIMIT 1$q2$);
SELECT pg_temp.patch_fn('skills_private.bet_action(jsonb)'::regprocedure,
 $q1$ sid:=(input->>'betId')::uuid;$q1$,
 $q2$ IF kind='draft' THEN
  IF skills_private.viewer_role()<>'superadmin' THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
  IF input ? 'betId' THEN
   SELECT * INTO b FROM public.bets WHERE id=(input->>'betId')::uuid FOR UPDATE;
   IF b.id IS NULL OR b.estado<>'borrador' OR NOT coalesce(skills_private.talent_allowed(b.persona_id),false) THEN RAISE EXCEPTION 'Borrador no disponible'; END IF;
   target:=b.persona_id;
  ELSE
   target:=input->>'personId';
   IF NOT coalesce(skills_private.talent_allowed(target),false) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.personas WHERE id=target AND activa) THEN RAISE EXCEPTION 'Persona inactiva'; END IF;
  END IF;
  baseline:=skills_private.bet_baseline(target,input->'goals');
  people_owner:=coalesce(nullif(input->>'leaderId',''),(SELECT p.lider FROM public.personas p JOIN public.personas l ON l.id=p.lider JOIN public.user_roles r ON r.persona_id=l.id WHERE p.id=target AND l.activa AND r.role IN ('lider','superadmin')),skills_private.effective_persona());
  IF b.id IS NULL THEN
   INSERT INTO public.bets(persona_id,tipo,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,objetivos_rol,iniciales,plan,acuerdos,acciones,checkins,estado,justificacion,propuesto_por)
   VALUES(target,coalesce(input->>'type','underperformance'),(input->>'start')::date,(input->>'duration')::integer,(input->>'start')::date+(input->>'duration')::integer,people_owner,coalesce(nullif(input->>'peopleId',''),skills_private.effective_persona()),coalesce(input->'goals','[]'::jsonb),coalesce(input->'hardGoals','[]'::jsonb),baseline,coalesce(input->>'plan',''),coalesce(input->>'agreements',''),coalesce(input->'steps','[]'::jsonb),coalesce(input->'checkins','[]'::jsonb),'borrador',trim(coalesce(input->>'rationale','')),skills_private.effective_persona()) RETURNING * INTO b;
  ELSE
   UPDATE public.bets SET tipo=coalesce(input->>'type',tipo),inicio=(input->>'start')::date,duracion=(input->>'duration')::integer,decision_fecha=(input->>'start')::date+(input->>'duration')::integer,lider_id=people_owner,people_id=coalesce(nullif(input->>'peopleId',''),people_id),plan=coalesce(input->>'plan',''),acuerdos=coalesce(input->>'agreements',''),acciones=coalesce(input->'steps','[]'::jsonb),checkins=coalesce(input->'checkins','[]'::jsonb),objetivos=coalesce(input->'goals','[]'::jsonb),objetivos_rol=coalesce(input->'hardGoals','[]'::jsonb),iniciales=baseline,justificacion=trim(coalesce(input->>'rationale',justificacion)),version=version+1 WHERE id=b.id RETURNING * INTO b;
  END IF;
  RETURN b.id;
 END IF;
 sid:=(input->>'betId')::uuid;$q2$);

DROP INDEX public.bets_one_active;
CREATE UNIQUE INDEX bets_one_active ON public.bets USING btree (persona_id) WHERE (estado = ANY (ARRAY['seguimiento'::text, 'propuesto'::text, 'borrador'::text]));

DROP FUNCTION pg_temp.patch_fn(regprocedure, text, text);