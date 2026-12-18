-- Runs through the migration tool. Every success-path write is rolled back in a nested block.
-- Real people are looked up from roles; no account, feedback or imported document is changed.
DO $test$
DECLARE actor uuid; other text; target text; saved_bet uuid; input jsonb; denied boolean;
        before_count integer; test_rows integer;
BEGIN
  SELECT count(*) INTO before_count FROM public.bets;
  IF (SELECT count(*) FROM public.user_roles WHERE administra) <> 1 THEN
    RAISE EXCEPTION 'There must be exactly one People admin';
  END IF;
  SELECT r.user_id INTO actor FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id
    WHERE r.administra AND r.role='superadmin' AND p.activa;
  IF actor IS NULL THEN RAISE EXCEPTION 'Missing People admin account'; END IF;
  SELECT p.id INTO target FROM public.personas p WHERE p.activa AND p.id NOT IN
    (SELECT persona_id FROM public.user_roles WHERE role='superadmin')
    AND NOT EXISTS(SELECT 1 FROM public.bets b WHERE b.persona_id=p.id AND b.estado IN ('borrador','propuesto','seguimiento'))
    ORDER BY CASE WHEN p.email LIKE '%@example.com' THEN 0 ELSE 1 END,p.id LIMIT 1;
  IF target IS NULL THEN RAISE EXCEPTION 'Missing an available person for rollback-only test'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
  PERFORM set_config('request.headers','{}',true);
  IF NOT public.people_admin() THEN RAISE EXCEPTION 'People admin denied'; END IF;
  input := jsonb_build_object('kind','draft','personId',target,'type','underperformance','start','2026-12-15','duration',90,
    'goals','[]'::jsonb,'hardGoals','[]'::jsonb,'steps',jsonb_build_array(jsonb_build_object('fecha','','accion','Paso por completar')),
    'checkins',jsonb_build_array('2027-01-15','2027-02-15'),'plan','','agreements','','rationale','');
  BEGIN
    saved_bet:=public.bet_action(input);
    IF NOT EXISTS(SELECT 1 FROM public.bets b WHERE b.id=saved_bet AND b.estado='borrador') THEN RAISE EXCEPTION 'Draft not saved'; END IF;
    IF EXISTS(SELECT 1 FROM public.bet_eventos e WHERE e.bet_id=saved_bet) OR EXISTS(SELECT 1 FROM public.bet_recordatorios r WHERE r.bet_id=saved_bet) THEN
      RAISE EXCEPTION 'A draft scheduled events or reminders';
    END IF;
    denied:=false;
    BEGIN
      PERFORM public.bet_action(input);
    EXCEPTION WHEN unique_violation THEN denied:=true;
    END;
    IF NOT denied THEN RAISE EXCEPTION 'Duplicate active Bet accepted'; END IF;
    input:=input-'personId'||jsonb_build_object('betId',saved_bet,'rationale','Motivo revisado');
    PERFORM public.bet_action(input);
    IF NOT EXISTS(SELECT 1 FROM public.bets b WHERE b.id=saved_bet AND b.justificacion='Motivo revisado') THEN RAISE EXCEPTION 'Draft edit failed'; END IF;
    denied:=false;
    BEGIN
      PERFORM public.bet_action(input||jsonb_build_object('kind','confirm','leaderId',public.effective_persona(),'peopleId',public.effective_persona()));
    EXCEPTION WHEN raise_exception THEN denied:=true;
    END;
    IF NOT denied THEN RAISE EXCEPTION 'Incomplete draft started'; END IF;
    input:=input||jsonb_build_object('kind','confirm','leaderId',public.effective_persona(),'peopleId',public.effective_persona(),
      'hardGoals',jsonb_build_array(jsonb_build_object('objetivo','Objetivo revisado')),
      'steps',jsonb_build_array(jsonb_build_object('fecha','2027-01-15','accion','Primer check')),'plan','Primer check');
    PERFORM public.bet_action(input);
    SELECT count(*) INTO test_rows FROM public.bet_eventos e WHERE e.bet_id=saved_bet;
    IF test_rows<>3 OR NOT EXISTS(SELECT 1 FROM public.bets b WHERE b.id=saved_bet AND b.estado='seguimiento') THEN
      RAISE EXCEPTION 'Starting a draft did not keep its two own check-ins and decision';
    END IF;
    RAISE EXCEPTION USING ERRCODE='PZ001',MESSAGE='rollback successful test';
  EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
  END;
  IF (SELECT count(*) FROM public.bets)<>before_count THEN RAISE EXCEPTION 'Test data was not rolled back'; END IF;

  FOR other IN SELECT persona_id FROM public.user_roles WHERE role='superadmin' AND NOT administra LOOP
    SELECT user_id INTO actor FROM public.user_roles WHERE persona_id=other;
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
    PERFORM set_config('request.headers','{}',true);
    IF public.people_admin() OR skills_private.can_edit(target) THEN RAISE EXCEPTION 'Global viewer has edit/admin access'; END IF;
    IF NOT public.can_manage(target) OR NOT public.talent_allowed(target) THEN RAISE EXCEPTION 'Global viewer lost read access'; END IF;
    denied:=false;
    BEGIN PERFORM public.bet_action(jsonb_build_object('kind','draft','personId',target));
    EXCEPTION WHEN raise_exception THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'Global viewer can create draft'; END IF;
    denied:=false;
    BEGIN PERFORM public.cycle_action('close','');
    EXCEPTION WHEN raise_exception THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'Global viewer can close cycle'; END IF;
    denied:=false;
    BEGIN PERFORM public.calibration_action(target,'calibrate');
    EXCEPTION WHEN raise_exception THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'Global viewer can calibrate'; END IF;
    denied:=false;
    BEGIN PERFORM public.admin_update_person(target,'test','test',NULL,3,'colaborador');
    EXCEPTION WHEN raise_exception THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'Global viewer can edit users'; END IF;
    denied:=false;
    BEGIN PERFORM public.set_talent_permission(target,true);
    EXCEPTION WHEN raise_exception THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'Global viewer can change permissions'; END IF;
    denied:=false;
    BEGIN
      PERFORM set_config('request.headers',jsonb_build_object('x-skills-viewer',target)::text,true);
      PERFORM public.effective_persona();
    EXCEPTION WHEN raise_exception THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'Global viewer can simulate'; END IF;
    PERFORM set_config('request.headers','{}',true);
  END LOOP;
END $test$;
