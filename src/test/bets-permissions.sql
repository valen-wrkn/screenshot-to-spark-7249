-- Run as database owner in a transaction; all lifecycle mutations roll back.
-- No test function is installed and no credentials are created.
SET LOCAL ROLE authenticated;
DO $$
DECLARE visible integer; denied boolean; test_id uuid; event_id uuid; initial jsonb; outcome text; ext integer; payload jsonb; BEGIN
 PERFORM set_config('request.headers','{}',true);
 PERFORM set_config('request.jwt.claim.sub','afa78359-b316-49f2-a0e5-fa13370abaeb',true);
 IF (SELECT count(*) FROM public.bets)<>0 OR (SELECT count(*) FROM public.bet_eventos)<>0 OR (SELECT count(*) FROM public.bet_auditoria)<>0 OR public.bet_contacts()<>'{}'::jsonb THEN RAISE EXCEPTION 'Evaluated collaborator can read confidential data'; END IF;
 denied:=false; BEGIN PERFORM public.bet_action('{"kind":"close","betId":"a6000000-0000-4000-8000-000000000006","date":"2026-12-03","reason":"Test","outcome":"cancelado","extension":30}'); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Collaborator can close Bet'; END IF;
 PERFORM set_config('request.jwt.claim.sub','3e6fb7aa-c52b-4c83-885f-8a34fe8b8a91',true);
 IF (SELECT count(*) FROM public.bets)<>0 OR (SELECT count(*) FROM public.bet_eventos)<>0 OR (SELECT count(*) FROM public.bet_auditoria)<>0 THEN RAISE EXCEPTION 'Disabled leader can read Bets'; END IF;
 PERFORM set_config('request.jwt.claim.sub','180adf6e-669c-4cb7-9847-d54172ab645e',true);
 IF (SELECT count(*) FROM public.bets)<>0 THEN RAISE EXCEPTION 'Out-of-team leader can read Bets'; END IF;
 PERFORM set_config('request.jwt.claim.sub','d51fb475-e2c1-46ee-bb37-4fb0367285b1',true);
 IF (SELECT count(*) FROM public.bets)<>2 OR (SELECT count(*) FROM public.bet_eventos)<>8 OR (SELECT count(*) FROM public.bet_auditoria)=0 THEN RAISE EXCEPTION 'Enabled leader cannot read team history and followups'; END IF;
 IF NOT public.bet_contacts() ? 'a6000000-0000-4000-8000-000000000006' THEN RAISE EXCEPTION 'Enabled leader cannot get safe calendar contacts'; END IF;
 denied:=false; BEGIN PERFORM public.bet_action('{"kind":"close","betId":"a6000000-0000-4000-8000-000000000006","date":"2026-12-03","reason":"Test","outcome":"cancelado","extension":30}'); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Leader can close a Bet'; END IF;
 BEGIN
  SELECT id INTO event_id FROM public.bet_eventos WHERE bet_id='a6000000-0000-4000-8000-000000000006' AND dia=45;
  PERFORM public.bet_action(jsonb_build_object('kind','checkpoint','betId','a6000000-0000-4000-8000-000000000006','eventId',event_id,'date','2026-12-17','progress','{"e2e":{"avance":"Avanza","evidencia":"Test E2E"},"la":{"avance":"Avanza","evidencia":"Test LA"}}'::jsonb,'ratings','{"e2e":"ME","la":"ME"}'::jsonb,'comments','Test','nextSteps','Test'));
  IF NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE id=event_id AND registro_fecha='2026-12-17' AND calificaciones->>'e2e'='ME') THEN RAISE EXCEPTION 'Leader followup failed to read back'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Rollback successful test';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','ef8bba9b-6e50-484b-b688-a8798342511d',true);
 IF (SELECT count(*) FROM public.bets)<>2 THEN RAISE EXCEPTION 'Superadmin cannot read Bets'; END IF;
 PERFORM set_config('request.headers','{"x-skills-viewer":"6"}',true);
 IF (SELECT count(*) FROM public.bets)<>0 OR (SELECT count(*) FROM public.bet_eventos)<>0 OR (SELECT count(*) FROM public.bet_auditoria)<>0 THEN RAISE EXCEPTION 'Simulation leaks evaluated person Bet'; END IF;
 PERFORM set_config('request.headers','{"x-skills-viewer":"4"}',true);
 IF (SELECT count(*) FROM public.bets)<>2 THEN RAISE EXCEPTION 'Enabled leader simulation is incorrect'; END IF;
 PERFORM set_config('request.headers','{}',true);
 IF has_table_privilege('authenticated','public.bets','INSERT') OR has_table_privilege('authenticated','public.bets','UPDATE') OR has_table_privilege('authenticated','public.bet_eventos','INSERT') OR has_table_privilege('authenticated','public.bet_auditoria','UPDATE') OR has_table_privilege('anon','public.bets','SELECT') THEN RAISE EXCEPTION 'Unsafe direct table grants'; END IF;
 payload:='{"kind":"open","personId":"10","start":"2026-12-03","duration":90,"leaderId":"1","peopleId":"1","goals":[{"skill":"e2e","objetivo":"Deliver"},{"skill":"bfa","objetivo":"Act"}],"plan":"Test plan","agreements":"Test"}'::jsonb;
 FOREACH outcome IN ARRAY ARRAY['superado','no_superado','cancelado'] LOOP
  BEGIN
   test_id:=public.bet_action(payload);
   SELECT iniciales INTO initial FROM public.bets WHERE id=test_id;
   IF initial->>'e2e'<>'BE' OR initial->>'bfa'<>'BE' OR (SELECT count(*) FROM public.bet_eventos WHERE bet_id=test_id)<>7 THEN RAISE EXCEPTION 'Opening baseline or schedule incorrect'; END IF;
   PERFORM public.bet_action(jsonb_build_object('kind','close','betId',test_id,'date','2026-12-04','reason','Test reason','outcome',outcome,'extension',30));
   IF NOT EXISTS(SELECT 1 FROM public.bets WHERE id=test_id AND estado='cerrado' AND resultado=outcome AND cierre_fecha='2026-12-04') OR EXISTS(SELECT 1 FROM public.estado_talento WHERE persona_id='10' AND tipo='bet') OR EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=test_id AND NOT cancelado) OR (SELECT count(*) FROM public.bet_auditoria WHERE bet_id=test_id)<2 THEN RAISE EXCEPTION 'Closing, cancellation, talent or audit incorrect'; END IF;
   RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Rollback successful test';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 END LOOP;
 FOREACH ext IN ARRAY ARRAY[30,60,90] LOOP
  BEGIN
   test_id:=public.bet_action(payload);
   PERFORM public.bet_action(jsonb_build_object('kind','close','betId',test_id,'date','2026-12-04','reason','Consolidate','outcome','extender','extension',ext));
   IF NOT EXISTS(SELECT 1 FROM public.bets WHERE id=test_id AND estado='seguimiento' AND decision_fecha='2026-12-04'::date+ext) OR NOT EXISTS(SELECT 1 FROM public.estado_talento WHERE persona_id='10' AND tipo='bet') OR (SELECT count(*) FROM public.bet_eventos WHERE bet_id=test_id AND NOT cancelado AND tipo='decision')<>1 THEN RAISE EXCEPTION 'Extension incorrect'; END IF;
   RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Rollback successful test';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 END LOOP;
 BEGIN
  test_id:=public.bet_action(payload);
  PERFORM public.bet_action((payload-'personId')||jsonb_build_object('kind','plan','betId',test_id,'start','2026-12-04','duration',100));
  IF NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=test_id AND tipo='decision' AND fecha='2027-03-14') THEN RAISE EXCEPTION 'Calendar reschedule failed'; END IF;
  denied:=false; BEGIN PERFORM public.bet_action(jsonb_build_object('kind','close','betId',test_id,'date','2026-12-04','reason','','outcome','cancelado','extension',30)); EXCEPTION WHEN OTHERS THEN denied:=true; END;
  IF NOT denied OR NOT EXISTS(SELECT 1 FROM public.bets WHERE id=test_id AND estado='seguimiento') THEN RAISE EXCEPTION 'Missing close reason accepted'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Rollback successful test';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 PERFORM set_config('request.headers','{}',true);
 PERFORM set_config('request.jwt.claim.sub','',true);
END $$;
RESET ROLE;
