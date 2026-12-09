DO $migration$
DECLARE definition text; updated text;
BEGIN
 definition := pg_get_functiondef('skills_private.validate_bet()'::regprocedure);
 updated := replace(definition, 'IF NEW.duracion<1 OR NEW.duracion>730', 'IF NEW.tipo=''underperformance'' AND NEW.duracion>90 THEN RAISE EXCEPTION ''Underperformance tiene un máximo de 90 días''; END IF;
 IF NEW.tipo=''crecimiento'' AND NEW.duracion<>90 THEN RAISE EXCEPTION ''Crecimiento dura 90 días''; END IF;
 IF NEW.duracion<1 OR NEW.duracion>730');
 IF updated=definition THEN RAISE EXCEPTION 'No se encontró la validación de duración'; END IF;
 EXECUTE updated;
END $migration$;