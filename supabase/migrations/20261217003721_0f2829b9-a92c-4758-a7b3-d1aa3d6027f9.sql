CREATE OR REPLACE FUNCTION skills_private.can_edit(target text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$ SELECT skills_private.can_manage(target) AND (skills_private.people_admin() OR skills_private.viewer_role()='lider') $fn$;
REVOKE ALL ON FUNCTION skills_private.can_edit(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION skills_private.can_edit(text) TO authenticated, service_role;

ALTER POLICY evaluaciones_write ON public.evaluaciones USING (skills_private.can_edit(persona_id) AND skills_private.cycle_open() AND skills_private.evaluation_stage(persona_id)<>'final') WITH CHECK (skills_private.can_edit(persona_id) AND skills_private.cycle_open() AND skills_private.evaluation_stage(persona_id)<>'final');
ALTER POLICY conversaciones_write ON public.conversaciones USING (skills_private.can_edit(persona_id) AND skills_private.cycle_open() AND skills_private.evaluation_stage(persona_id)='final') WITH CHECK (skills_private.can_edit(persona_id) AND skills_private.cycle_open() AND skills_private.evaluation_stage(persona_id)='final');

DO $fn$ DECLARE def text; BEGIN
 def:=pg_get_functiondef('skills_private.bet_action(jsonb)'::regprocedure);
 IF position($q1$ kind:=input->>'kind';$q1$ in def)=0 THEN RAISE EXCEPTION 'Bet patch target not found'; END IF;
 EXECUTE replace(def,$q1$ kind:=input->>'kind';$q1$,$q2$ IF skills_private.viewer_role()='superadmin' AND NOT skills_private.people_admin() THEN RAISE EXCEPTION 'Tu acceso es de solo lectura'; END IF;
 kind:=input->>'kind';$q2$);
 def:=pg_get_functiondef('skills_private.calibration_action(text,text)'::regprocedure);
 IF position('skills_private.can_manage(target)' in def)=0 THEN RAISE EXCEPTION 'Calibration patch target not found'; END IF;
 EXECUTE replace(def,'skills_private.can_manage(target)','skills_private.can_edit(target)');
END $fn$;