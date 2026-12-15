CREATE OR REPLACE FUNCTION skills_private.bet_days(duration integer)
RETURNS SETOF integer LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $fn$
SELECT d FROM unnest(ARRAY[14,28,42,45,56,70,84]) d WHERE d<duration
UNION ALL SELECT d FROM generate_series(112,duration-1,28) d
$fn$;