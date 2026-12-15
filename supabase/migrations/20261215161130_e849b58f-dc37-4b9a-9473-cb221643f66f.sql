CREATE OR REPLACE FUNCTION skills_private.bet_baseline(target text, goals jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public' AS $fn$
SELECT coalesce(jsonb_object_agg(s.clave::text, CASE WHEN EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(goals,'[]'::jsonb)) g WHERE g->>'skill'=s.clave::text) THEN 'BE' ELSE 'ME' END),'{}'::jsonb)
FROM public.skills s JOIN public.personas p ON p.id=target AND s.nivel>=p.nivel
$fn$;
REVOKE ALL ON FUNCTION skills_private.bet_baseline(text,jsonb) FROM PUBLIC,anon,authenticated;