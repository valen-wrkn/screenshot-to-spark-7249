CREATE FUNCTION pg_temp.patch_fn(fn regprocedure, old text, new text) RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE def text := pg_get_functiondef(fn);
BEGIN
  IF position(old in def)=0 THEN RAISE EXCEPTION 'Patch target not found in %: %', fn, old; END IF;
  EXECUTE replace(def, old, new);
END $fn$;

SELECT pg_temp.patch_fn('skills_private.bet_action(jsonb)'::regprocedure,
 $q1$skills_private.viewer_role()<>'superadmin'$q1$,
 $q2$NOT skills_private.people_admin()$q2$);
SELECT pg_temp.patch_fn('skills_private.bet_action(jsonb)'::regprocedure,
 $q1$AND l.activa AND r.role IN ('lider','superadmin'))$q1$,
 $q2$AND l.activa AND (r.role='superadmin' OR (r.role='lider' AND r.ve_talento)))$q2$);
SELECT pg_temp.patch_fn('skills_private.validate_bet_recipients()'::regprocedure,
 $q1$OLD.estado<>'propuesto' AND NEW.iniciales$q1$,
 $q2$OLD.estado NOT IN ('propuesto','borrador') AND NEW.iniciales$q2$);

DROP POLICY talento_insert ON public.estado_talento;
DROP POLICY talento_update ON public.estado_talento;
DROP POLICY talento_delete ON public.estado_talento;
CREATE POLICY talento_insert ON public.estado_talento FOR INSERT TO authenticated WITH CHECK (skills_private.people_admin() AND skills_private.talent_allowed(persona_id));
CREATE POLICY talento_update ON public.estado_talento FOR UPDATE TO authenticated USING (skills_private.people_admin() AND skills_private.talent_allowed(persona_id)) WITH CHECK (skills_private.people_admin() AND skills_private.talent_allowed(persona_id));
CREATE POLICY talento_delete ON public.estado_talento FOR DELETE TO authenticated USING (skills_private.people_admin() AND skills_private.talent_allowed(persona_id));

DROP FUNCTION pg_temp.patch_fn(regprocedure, text, text);