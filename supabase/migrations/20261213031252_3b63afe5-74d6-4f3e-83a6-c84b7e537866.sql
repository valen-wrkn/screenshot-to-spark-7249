DROP POLICY IF EXISTS evaluaciones_read ON public.evaluaciones;
CREATE POLICY evaluaciones_read ON public.evaluaciones FOR SELECT TO authenticated
  USING (skills_private.can_manage(persona_id));

DROP POLICY IF EXISTS evaluaciones_historial_read ON public.evaluaciones_historial;
CREATE POLICY evaluaciones_historial_read ON public.evaluaciones_historial FOR SELECT TO authenticated
  USING (skills_private.can_manage(persona_id));

CREATE OR REPLACE FUNCTION skills_private.focus_skills()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(array_agg(e.skill::text ORDER BY e.skill::text), '{}'::text[])
  FROM public.evaluaciones e
  WHERE e.persona_id = public.effective_persona()
    AND e.calificacion = 'BE'
    AND skills_private.feedback_shared(e.persona_id)
$function$;

CREATE OR REPLACE FUNCTION public.focus_skills()
 RETURNS text[]
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$ SELECT skills_private.focus_skills() $function$;

REVOKE ALL ON FUNCTION skills_private.focus_skills() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.focus_skills() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION skills_private.focus_skills() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.focus_skills() TO authenticated, service_role;