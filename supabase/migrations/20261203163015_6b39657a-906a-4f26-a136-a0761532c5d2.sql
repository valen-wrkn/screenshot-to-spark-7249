CREATE TABLE public.bets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), persona_id text NOT NULL REFERENCES public.personas(id),
 inicio date NOT NULL, duracion integer NOT NULL DEFAULT 90, decision_fecha date NOT NULL,
 lider_id text NOT NULL REFERENCES public.personas(id), people_id text NOT NULL REFERENCES public.personas(id),
 objetivos jsonb NOT NULL, iniciales jsonb NOT NULL, plan text NOT NULL, acuerdos text NOT NULL DEFAULT '',
 estado text NOT NULL DEFAULT 'seguimiento', resultado text, motivo text, cierre_fecha date,
 version integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.bets TO authenticated;
GRANT ALL ON public.bets TO service_role;
ALTER TABLE public.bets ENABLE ROW LEVEL SECURITY;
CREATE POLICY bets_confidential_read ON public.bets FOR SELECT TO authenticated USING (skills_private.talent_allowed(persona_id));
CREATE UNIQUE INDEX bets_one_active ON public.bets(persona_id) WHERE estado='seguimiento';
CREATE INDEX bets_person ON public.bets(persona_id);
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON public.bets FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.bet_eventos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bet_id uuid NOT NULL REFERENCES public.bets(id),
 tipo text NOT NULL, dia integer NOT NULL, fecha date NOT NULL, cancelado boolean NOT NULL DEFAULT false,
 registro_fecha date, avances jsonb NOT NULL DEFAULT '{}', calificaciones jsonb NOT NULL DEFAULT '{}',
 comentarios text NOT NULL DEFAULT '', proximos_pasos text NOT NULL DEFAULT '',
 registrado_por uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.bet_eventos TO authenticated;
GRANT ALL ON public.bet_eventos TO service_role;
ALTER TABLE public.bet_eventos ENABLE ROW LEVEL SECURITY;
CREATE POLICY bet_events_confidential_read ON public.bet_eventos FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.bets b WHERE b.id=bet_id AND skills_private.talent_allowed(b.persona_id)));
CREATE INDEX bet_events_parent ON public.bet_eventos(bet_id,fecha);
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON public.bet_eventos FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.bet_auditoria (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bet_id uuid NOT NULL REFERENCES public.bets(id),
 actor_id uuid, persona_efectiva text, accion text NOT NULL, detalle jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.bet_auditoria TO authenticated;
GRANT ALL ON public.bet_auditoria TO service_role;
ALTER TABLE public.bet_auditoria ENABLE ROW LEVEL SECURITY;
CREATE POLICY bet_audit_confidential_read ON public.bet_auditoria FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.bets b WHERE b.id=bet_id AND skills_private.talent_allowed(b.persona_id)));
CREATE INDEX bet_audit_parent ON public.bet_auditoria(bet_id,created_at);

CREATE OR REPLACE FUNCTION skills_private.validate_bet() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.duracion<1 OR NEW.duracion>730 OR NEW.decision_fecha<=NEW.inicio OR NEW.estado NOT IN ('seguimiento','cerrado') OR jsonb_typeof(NEW.objetivos)<>'array' OR jsonb_array_length(NEW.objetivos)=0 OR length(trim(NEW.plan))=0 THEN RAISE EXCEPTION 'Plan o fechas inválidos'; END IF;
 IF NEW.persona_id IN (NEW.lider_id,NEW.people_id) OR NOT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.persona_id=NEW.people_id AND r.role='superadmin' AND p.activa) OR NOT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.persona_id=NEW.lider_id AND r.role IN ('lider','superadmin') AND p.activa) THEN RAISE EXCEPTION 'Responsables inválidos'; END IF;
 IF NEW.estado='cerrado' AND (NEW.resultado NOT IN ('superado','no_superado','cancelado') OR NEW.resultado IS NULL OR length(trim(coalesce(NEW.motivo,'')))=0 OR NEW.cierre_fecha IS NULL OR NEW.cierre_fecha<NEW.inicio) THEN RAISE EXCEPTION 'Resultado, motivo y fecha de cierre obligatorios'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.objetivos) o WHERE length(trim(coalesce(o->>'objetivo','')))=0 OR NOT EXISTS(SELECT 1 FROM public.skills s JOIN public.personas p ON p.id=NEW.persona_id WHERE s.clave::text=o->>'skill' AND s.nivel>=p.nivel) OR coalesce(NEW.iniciales->>(o->>'skill'),'') NOT IN ('BE','ME','EE')) THEN RAISE EXCEPTION 'Skills u objetivos inválidos'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(NEW.objetivos))<>(SELECT count(DISTINCT o->>'skill') FROM jsonb_array_elements(NEW.objetivos) o) THEN RAISE EXCEPTION 'Skills duplicados'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_bet BEFORE INSERT OR UPDATE ON public.bets FOR EACH ROW EXECUTE FUNCTION skills_private.validate_bet();

CREATE OR REPLACE FUNCTION skills_private.audit_bet() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE parent uuid; BEGIN
 parent:=CASE WHEN TG_TABLE_NAME='bets' THEN (to_jsonb(NEW)->>'id')::uuid ELSE (to_jsonb(NEW)->>'bet_id')::uuid END;
 INSERT INTO public.bet_auditoria(bet_id,actor_id,persona_efectiva,accion,detalle) VALUES(parent,auth.uid(),skills_private.effective_persona(),TG_TABLE_NAME||':'||TG_OP,jsonb_build_object('antes',CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE NULL END,'despues',to_jsonb(NEW)));
 RETURN NEW;
END $$;
CREATE TRIGGER audit_bets AFTER INSERT OR UPDATE ON public.bets FOR EACH ROW EXECUTE FUNCTION skills_private.audit_bet();
CREATE TRIGGER audit_bet_events AFTER INSERT OR UPDATE ON public.bet_eventos FOR EACH ROW EXECUTE FUNCTION skills_private.audit_bet();

CREATE OR REPLACE FUNCTION skills_private.bet_action(input jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.bets; ev public.bet_eventos; target text; kind text; sid uuid; baseline jsonb; o jsonb; d integer; days integer[]; ext integer; close_date date; BEGIN
 IF auth.uid() IS NULL OR skills_private.actual_persona() IS NULL THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 kind:=input->>'kind';
 IF kind='open' THEN
  target:=input->>'personId';
  IF skills_private.viewer_role()<>'superadmin' OR NOT coalesce(skills_private.talent_allowed(target),false) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.personas WHERE id=target AND activa) THEN RAISE EXCEPTION 'Persona inactiva'; END IF;
  SELECT coalesce(jsonb_object_agg(skill::text,calificacion::text),'{}') INTO baseline FROM public.evaluaciones WHERE persona_id=target;
  INSERT INTO public.bets(persona_id,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,iniciales,plan,acuerdos)
  VALUES(target,(input->>'start')::date,(input->>'duration')::integer,(input->>'start')::date+(input->>'duration')::integer,input->>'leaderId',input->>'peopleId',input->'goals',baseline,input->>'plan',coalesce(input->>'agreements','')) RETURNING * INTO b;
  FOREACH d IN ARRAY ARRAY[14,28,45,56,70,84] LOOP
   IF d<b.duracion THEN INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,CASE WHEN d=45 THEN 'revision' ELSE 'checkin' END,d,b.inicio+d); END IF;
  END LOOP;
  INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'decision',b.duracion,b.decision_fecha);
  INSERT INTO public.estado_talento(persona_id,tipo,bet_inicio) VALUES(target,'bet',b.inicio) ON CONFLICT(persona_id) DO UPDATE SET tipo='bet',bet_inicio=EXCLUDED.bet_inicio;
  RETURN b.id;
 END IF;
 sid:=(input->>'betId')::uuid;
 SELECT * INTO b FROM public.bets WHERE id=sid FOR UPDATE;
 IF b.id IS NULL OR NOT coalesce(skills_private.talent_allowed(b.persona_id),false) OR b.estado<>'seguimiento' THEN RAISE EXCEPTION 'Bet no disponible'; END IF;
 IF kind='checkpoint' THEN
  SELECT * INTO ev FROM public.bet_eventos WHERE id=(input->>'eventId')::uuid AND bet_id=b.id AND NOT cancelado FOR UPDATE;
  IF ev.id IS NULL OR (input->>'date')::date<b.inicio THEN RAISE EXCEPTION 'Seguimiento inválido'; END IF;
  FOR o IN SELECT value FROM jsonb_array_elements(b.objetivos) LOOP
   IF coalesce(input->'progress'->(o->>'skill')->>'avance','') NOT IN ('Avanza','Sin cambios','Retrocede') OR length(trim(coalesce(input->'progress'->(o->>'skill')->>'evidencia','')))=0 THEN RAISE EXCEPTION 'Avance y evidencia obligatorios por skill'; END IF;
   IF ev.tipo IN ('revision','decision') AND coalesce(input->'ratings'->>(o->>'skill'),'') NOT IN ('BE','ME','EE') THEN RAISE EXCEPTION 'Recalificá todos los skills del Bet'; END IF;
  END LOOP;
  UPDATE public.bet_eventos SET registro_fecha=(input->>'date')::date,avances=input->'progress',calificaciones=CASE WHEN ev.tipo IN ('revision','decision') THEN input->'ratings' ELSE '{}'::jsonb END,comentarios=coalesce(input->>'comments',''),proximos_pasos=coalesce(input->>'nextSteps',''),registrado_por=auth.uid() WHERE id=ev.id;
  UPDATE public.bets SET version=version+1 WHERE id=b.id;
  RETURN b.id;
 END IF;
 IF skills_private.viewer_role()<>'superadmin' THEN RAISE EXCEPTION 'Solo People puede cambiar o cerrar un Bet'; END IF;
 IF kind='plan' THEN
  UPDATE public.bets SET inicio=(input->>'start')::date,duracion=(input->>'duration')::integer,decision_fecha=(input->>'start')::date+(input->>'duration')::integer,lider_id=input->>'leaderId',people_id=input->>'peopleId',plan=input->>'plan',acuerdos=coalesce(input->>'agreements',''),objetivos=input->'goals',version=version+1 WHERE id=b.id RETURNING * INTO b;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(b.objetivos) o WHERE NOT b.iniciales ? (o->>'skill')) THEN RAISE EXCEPTION 'No se pueden agregar skills sin calificación inicial'; END IF;
  UPDATE public.bet_eventos SET fecha=b.inicio+dia,cancelado=(dia>=b.duracion) WHERE bet_id=b.id AND registro_fecha IS NULL AND tipo<>'decision';
  UPDATE public.bet_eventos SET fecha=b.decision_fecha,dia=b.duracion WHERE bet_id=b.id AND registro_fecha IS NULL AND tipo='decision' AND NOT cancelado;
  UPDATE public.estado_talento SET bet_inicio=b.inicio WHERE persona_id=b.persona_id;
  RETURN b.id;
 END IF;
 IF kind='close' THEN
  close_date:=(input->>'date')::date;
  IF close_date<b.inicio OR length(trim(coalesce(input->>'reason','')))=0 THEN RAISE EXCEPTION 'Motivo y fecha obligatorios'; END IF;
  IF input->>'outcome'='extender' THEN
   ext:=(input->>'extension')::integer;
   IF ext NOT IN (30,60,90) THEN RAISE EXCEPTION 'Extensión inválida'; END IF;
   UPDATE public.bet_eventos SET cancelado=true WHERE bet_id=b.id AND registro_fecha IS NULL;
   UPDATE public.bets SET decision_fecha=close_date+ext,duracion=close_date+ext-inicio,motivo=input->>'reason',version=version+1 WHERE id=b.id RETURNING * INTO b;
   d:=14; WHILE d<ext LOOP
    INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'checkin',close_date+d-b.inicio,close_date+d); d:=d+14;
   END LOOP;
   INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES(b.id,'decision',b.duracion,b.decision_fecha);
  ELSE
   IF input->>'outcome' NOT IN ('superado','no_superado','cancelado') THEN RAISE EXCEPTION 'Resultado inválido'; END IF;
   UPDATE public.bets SET estado='cerrado',resultado=input->>'outcome',motivo=input->>'reason',cierre_fecha=close_date,version=version+1 WHERE id=b.id;
   UPDATE public.bet_eventos SET cancelado=true WHERE bet_id=b.id AND registro_fecha IS NULL;
   DELETE FROM public.estado_talento WHERE persona_id=b.persona_id AND tipo='bet';
  END IF;
  RETURN b.id;
 END IF;
 RAISE EXCEPTION 'Acción inválida';
END $$;
CREATE OR REPLACE FUNCTION public.bet_action(input jsonb) RETURNS uuid LANGUAGE sql SET search_path=public AS $$ SELECT skills_private.bet_action(input) $$;
REVOKE ALL ON FUNCTION public.bet_action(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION skills_private.bet_action(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bet_action(jsonb),skills_private.bet_action(jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION skills_private.audit_bet(),skills_private.validate_bet() FROM PUBLIC, anon, authenticated;

INSERT INTO public.bets(id,persona_id,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,iniciales,plan,acuerdos)
SELECT 'a6000000-0000-4000-8000-000000000006','6','2026-11-02',90,'2027-01-31','4','1',
 '[{"skill":"e2e","objetivo":"Entregar compromisos acordados con alcance y fecha visibles."},{"skill":"la","objetivo":"Proponer alternativas y aplicar feedback en la siguiente entrega."}]'::jsonb,
 coalesce(jsonb_object_agg(skill::text,calificacion::text),'{}'), 'Ejemplo ficticio: revisar entregables cada dos semanas y practicar anticipación de riesgos.','Acordar prioridades semanales y documentar evidencias.' FROM public.evaluaciones WHERE persona_id='6';
INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha,registro_fecha,avances,comentarios,proximos_pasos)
VALUES
('a6000000-0000-4000-8000-000000000006','checkin',14,'2026-11-16','2026-11-16','{"e2e":{"avance":"Avanza","evidencia":"Entregó el primer compromiso en la fecha acordada."},"la":{"avance":"Sin cambios","evidencia":"Necesitó acompañamiento para definir alternativas."}}','Ejemplo ficticio: primera revisión.','Documentar dos alternativas antes de la próxima entrega.'),
('a6000000-0000-4000-8000-000000000006','checkin',28,'2026-11-30','2026-11-30','{"e2e":{"avance":"Avanza","evidencia":"Anticipó un riesgo y renegoció el alcance a tiempo."},"la":{"avance":"Avanza","evidencia":"Propuso dos opciones y aplicó el feedback recibido."}}','Ejemplo ficticio: progreso sostenido.','Sostener autonomía y traer evidencias a la revisión formal.');
INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha) VALUES
('a6000000-0000-4000-8000-000000000006','revision',45,'2026-12-17'),('a6000000-0000-4000-8000-000000000006','checkin',56,'2026-12-28'),('a6000000-0000-4000-8000-000000000006','checkin',70,'2027-01-11'),('a6000000-0000-4000-8000-000000000006','checkin',84,'2027-01-25'),('a6000000-0000-4000-8000-000000000006','decision',90,'2027-01-31');
INSERT INTO public.bets(id,persona_id,inicio,duracion,decision_fecha,lider_id,people_id,objetivos,iniciales,plan,estado,resultado,motivo,cierre_fecha)
VALUES('a7000000-0000-4000-8000-000000000007','7','2026-07-01',90,'2026-09-29','4','1','[{"skill":"e2e","objetivo":"Sostener entregas completas y a tiempo."}]','{"e2e":"BE","la":"ME","bfa":"ME"}','Ejemplo ficticio de acompañamiento finalizado.','cerrado','superado','Ejemplo ficticio: sostuvo entregas en ME sin nuevos BE.','2026-09-29');
INSERT INTO public.bet_eventos(bet_id,tipo,dia,fecha,registro_fecha,avances,calificaciones,comentarios) VALUES('a7000000-0000-4000-8000-000000000007','decision',90,'2026-09-29','2026-09-29','{"e2e":{"avance":"Avanza","evidencia":"Cumplió los compromisos de las últimas tres entregas."}}','{"e2e":"ME"}','Ejemplo ficticio de decisión final.');
