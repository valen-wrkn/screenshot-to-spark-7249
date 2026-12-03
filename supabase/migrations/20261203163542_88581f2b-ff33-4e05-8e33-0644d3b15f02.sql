CREATE INDEX bets_leader ON public.bets(lider_id);
CREATE INDEX bets_people ON public.bets(people_id);
UPDATE public.user_roles SET ve_talento=true WHERE persona_id='4';
CREATE OR REPLACE FUNCTION skills_private.bet_contacts() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_object_agg(b.id::text,jsonb_build_object('leader',jsonb_build_object('id',l.id,'name',l.nombre,'email',l.email),'people',jsonb_build_object('id',p.id,'name',p.nombre,'email',p.email))),'{}'::jsonb) FROM public.bets b JOIN public.personas l ON l.id=b.lider_id JOIN public.personas p ON p.id=b.people_id WHERE skills_private.talent_allowed(b.persona_id)
$$;
CREATE OR REPLACE FUNCTION public.bet_contacts() RETURNS jsonb LANGUAGE sql STABLE SET search_path=public AS $$ SELECT skills_private.bet_contacts() $$;
REVOKE ALL ON FUNCTION skills_private.bet_contacts(),public.bet_contacts() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION skills_private.bet_contacts(),public.bet_contacts() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION skills_private.validate_bet_recipients() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.personas target JOIN public.personas recipient ON recipient.id IN (NEW.lider_id,NEW.people_id) WHERE target.id=NEW.persona_id AND lower(target.email)=lower(recipient.email)) THEN RAISE EXCEPTION 'La persona evaluada nunca puede ser invitada'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE persona_id=NEW.lider_id AND role='superadmin') THEN
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE persona_id=NEW.lider_id AND role='lider' AND ve_talento) OR NOT EXISTS(WITH RECURSIVE team AS (SELECT id FROM public.personas WHERE lider=NEW.lider_id UNION SELECT p.id FROM public.personas p JOIN team t ON p.lider=t.id) SELECT 1 FROM team WHERE id=NEW.persona_id) THEN RAISE EXCEPTION 'El líder debe estar habilitado y gestionar esa persona'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND NEW.iniciales IS DISTINCT FROM OLD.iniciales THEN RAISE EXCEPTION 'La evaluación inicial es inmutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_bet_recipients BEFORE INSERT OR UPDATE ON public.bets FOR EACH ROW EXECUTE FUNCTION skills_private.validate_bet_recipients();
REVOKE ALL ON FUNCTION skills_private.validate_bet_recipients() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION skills_private.reconcile_bet_schedule() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE d integer; BEGIN
 IF NEW.estado='seguimiento' AND (NEW.inicio IS DISTINCT FROM OLD.inicio OR NEW.duracion IS DISTINCT FROM OLD.duracion) AND NEW.decision_fecha=NEW.inicio+NEW.duracion AND NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=NEW.id AND tipo='decision' AND cancelado AND registro_fecha IS NULL) THEN
  FOREACH d IN ARRAY ARRAY[14,28,45,56,70,84] LOOP
   IF d<NEW.duracion AND NOT EXISTS(SELECT 1 FROM public.bet_eventos WHERE bet_id=NEW.id AND dia=d AND tipo=CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END) THEN INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(NEW.id,CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END,d,NEW.inicio+d); END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reconcile_bet_schedule AFTER UPDATE ON public.bets FOR EACH ROW EXECUTE FUNCTION skills_private.reconcile_bet_schedule();
REVOKE ALL ON FUNCTION skills_private.reconcile_bet_schedule() FROM PUBLIC,anon,authenticated;