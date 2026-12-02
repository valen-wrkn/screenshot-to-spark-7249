CREATE TYPE public.app_role AS ENUM ('superadmin','lider','colaborador');
CREATE TYPE public.skill_key AS ENUM ('e2e','la','bfa','clr','d2d','c2c','cti');
CREATE TYPE public.skill_rating AS ENUM ('BE','ME','EE');
CREATE TABLE public.personas (id text PRIMARY KEY, nombre text NOT NULL, email text NOT NULL UNIQUE, rol text NOT NULL, area text NOT NULL, nivel integer NOT NULL CHECK(nivel IN (1,2,3)), lider text REFERENCES public.personas(id), activa boolean NOT NULL DEFAULT true, user_id uuid UNIQUE, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, UPDATE ON public.personas TO authenticated; GRANT ALL ON public.personas TO service_role;
ALTER TABLE public.personas ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), persona_id text NOT NULL UNIQUE REFERENCES public.personas(id), user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL, role public.app_role NOT NULL, ve_talento boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.skills (clave public.skill_key PRIMARY KEY, nombre text NOT NULL, nivel integer NOT NULL CHECK(nivel IN (1,2,3)), senal text NOT NULL, be text NOT NULL, me text NOT NULL, ee text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.skills TO authenticated; GRANT ALL ON public.skills TO service_role;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.evaluaciones (persona_id text NOT NULL REFERENCES public.personas(id), skill public.skill_key NOT NULL REFERENCES public.skills(clave), calificacion public.skill_rating NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(persona_id,skill));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.evaluaciones TO authenticated; GRANT ALL ON public.evaluaciones TO service_role;
ALTER TABLE public.evaluaciones ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.autoevaluaciones (persona_id text NOT NULL REFERENCES public.personas(id), skill public.skill_key NOT NULL REFERENCES public.skills(clave), calificacion public.skill_rating NOT NULL, evidencia text NOT NULL DEFAULT '', fecha_envio date, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(persona_id,skill));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.autoevaluaciones TO authenticated; GRANT ALL ON public.autoevaluaciones TO service_role;
ALTER TABLE public.autoevaluaciones ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.conversaciones (persona_id text PRIMARY KEY REFERENCES public.personas(id), fecha date NOT NULL, notas text NOT NULL, acuerdos text NOT NULL DEFAULT '', compartida boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.conversaciones TO authenticated; GRANT ALL ON public.conversaciones TO service_role;
ALTER TABLE public.conversaciones ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.estado_talento (persona_id text PRIMARY KEY REFERENCES public.personas(id), tipo text NOT NULL CHECK(tipo IN ('top','bet')), bet_inicio date, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.estado_talento TO authenticated; GRANT ALL ON public.estado_talento TO service_role;
ALTER TABLE public.estado_talento ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles r JOIN public.personas p ON p.id=r.persona_id WHERE r.user_id=_user_id AND r.role=_role AND p.activa) $$;
CREATE FUNCTION public.actual_persona() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT id FROM public.personas WHERE user_id=auth.uid() AND activa $$;
CREATE FUNCTION public.effective_persona() RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ DECLARE target text; actual text; BEGIN actual:=public.actual_persona(); target:=nullif(current_setting('request.headers',true)::jsonb->>'x-skills-viewer',''); IF target IS NULL THEN RETURN actual; END IF; IF actual IS NULL OR NOT public.has_role(auth.uid(),'superadmin') THEN RAISE EXCEPTION 'Simulación no autorizada'; END IF; IF NOT EXISTS(SELECT 1 FROM public.personas WHERE id=target AND activa) THEN RAISE EXCEPTION 'Persona no disponible'; END IF; RETURN target; END $$;
CREATE FUNCTION public.viewer_role() RETURNS public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT role FROM public.user_roles WHERE persona_id=public.effective_persona() $$;
CREATE FUNCTION public.in_team(target text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ WITH RECURSIVE team AS (SELECT id FROM public.personas WHERE lider=public.effective_persona() UNION SELECT p.id FROM public.personas p JOIN team t ON p.lider=t.id) SELECT target<>public.effective_persona() AND EXISTS(SELECT 1 FROM team WHERE id=target) $$;
CREATE FUNCTION public.can_manage(target text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.viewer_role()='superadmin' OR (public.viewer_role()='lider' AND public.in_team(target)) $$;
CREATE FUNCTION public.feedback_shared(target text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.conversaciones WHERE persona_id=target AND compartida) $$;
CREATE FUNCTION public.talent_allowed(target text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT target<>public.effective_persona() AND target<>public.actual_persona() AND (public.viewer_role()='superadmin' OR (public.viewer_role()='lider' AND public.in_team(target) AND EXISTS(SELECT 1 FROM public.user_roles WHERE persona_id=public.effective_persona() AND ve_talento))) $$;
CREATE POLICY personas_read ON public.personas FOR SELECT TO authenticated USING(id=public.effective_persona() OR public.can_manage(id));
CREATE POLICY personas_admin ON public.personas FOR UPDATE TO authenticated USING(public.viewer_role()='superadmin') WITH CHECK(public.viewer_role()='superadmin');
CREATE POLICY roles_read ON public.user_roles FOR SELECT TO authenticated USING(persona_id=public.effective_persona() OR public.can_manage(persona_id));
CREATE POLICY skills_read ON public.skills FOR SELECT TO authenticated USING(public.effective_persona() IS NOT NULL);
CREATE POLICY evaluaciones_read ON public.evaluaciones FOR SELECT TO authenticated USING(public.can_manage(persona_id) OR (persona_id=public.effective_persona() AND public.feedback_shared(persona_id)));
CREATE POLICY evaluaciones_write ON public.evaluaciones FOR ALL TO authenticated USING(public.can_manage(persona_id)) WITH CHECK(public.can_manage(persona_id));
CREATE POLICY autoevaluaciones_read ON public.autoevaluaciones FOR SELECT TO authenticated USING(persona_id=public.effective_persona() OR public.viewer_role()='superadmin' OR (public.can_manage(persona_id) AND fecha_envio IS NOT NULL));
CREATE POLICY autoevaluaciones_insert ON public.autoevaluaciones FOR INSERT TO authenticated WITH CHECK(persona_id=public.effective_persona() OR public.viewer_role()='superadmin');
CREATE POLICY autoevaluaciones_update ON public.autoevaluaciones FOR UPDATE TO authenticated USING((persona_id=public.effective_persona() AND fecha_envio IS NULL) OR public.viewer_role()='superadmin') WITH CHECK(persona_id=public.effective_persona() OR public.viewer_role()='superadmin');
CREATE POLICY autoevaluaciones_delete ON public.autoevaluaciones FOR DELETE TO authenticated USING((persona_id=public.effective_persona() AND fecha_envio IS NULL) OR public.viewer_role()='superadmin');
CREATE POLICY conversaciones_read ON public.conversaciones FOR SELECT TO authenticated USING(public.can_manage(persona_id) OR (persona_id=public.effective_persona() AND compartida));
CREATE POLICY conversaciones_write ON public.conversaciones FOR ALL TO authenticated USING(public.can_manage(persona_id)) WITH CHECK(public.can_manage(persona_id));
CREATE POLICY talento_read ON public.estado_talento FOR SELECT TO authenticated USING(public.talent_allowed(persona_id));
CREATE POLICY talento_insert ON public.estado_talento FOR INSERT TO authenticated WITH CHECK(public.viewer_role()='superadmin' AND public.talent_allowed(persona_id));
CREATE POLICY talento_update ON public.estado_talento FOR UPDATE TO authenticated USING(public.viewer_role()='superadmin' AND public.talent_allowed(persona_id)) WITH CHECK(public.viewer_role()='superadmin' AND public.talent_allowed(persona_id));
CREATE POLICY talento_delete ON public.estado_talento FOR DELETE TO authenticated USING(public.viewer_role()='superadmin' AND public.talent_allowed(persona_id));
CREATE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at:=now(); RETURN NEW; END $$;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['personas','user_roles','skills','evaluaciones','autoevaluaciones','conversaciones','estado_talento'] LOOP EXECUTE format('CREATE TRIGGER touch_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at()',t); END LOOP; END $$;
CREATE FUNCTION public.link_persona_on_signup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE p text; BEGIN SELECT id INTO p FROM public.personas WHERE lower(email)=lower(NEW.email) AND activa; IF p IS NOT NULL THEN UPDATE public.personas SET user_id=NEW.id WHERE id=p AND (user_id IS NULL OR user_id=NEW.id); UPDATE public.user_roles SET user_id=NEW.id WHERE persona_id=p AND (user_id IS NULL OR user_id=NEW.id); END IF; RETURN NEW; END $$;
CREATE TRIGGER skills_link_persona AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.link_persona_on_signup();
CREATE FUNCTION public.set_talent_permission(target text,enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF public.viewer_role()<>'superadmin' OR NOT public.has_role(auth.uid(),'superadmin') THEN RAISE EXCEPTION 'No autorizado'; END IF; UPDATE public.user_roles SET ve_talento=enabled WHERE persona_id=target AND role='lider'; IF NOT FOUND THEN RAISE EXCEPTION 'Líder inexistente'; END IF; END $$;
CREATE FUNCTION public.submit_self_evaluation(target text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF target IS DISTINCT FROM public.effective_persona() THEN RAISE EXCEPTION 'Solo podés enviar tu autoevaluación'; END IF; IF EXISTS(SELECT 1 FROM public.skills s JOIN public.personas p ON p.id=target WHERE s.nivel>=p.nivel AND NOT EXISTS(SELECT 1 FROM public.autoevaluaciones a WHERE a.persona_id=target AND a.skill=s.clave)) THEN RAISE EXCEPTION 'Faltan skills por calificar'; END IF; UPDATE public.autoevaluaciones SET fecha_envio=current_date WHERE persona_id=target AND fecha_envio IS NULL; END $$;
REVOKE ALL ON FUNCTION public.has_role(uuid,public.app_role),public.actual_persona(),public.effective_persona(),public.viewer_role(),public.in_team(text),public.can_manage(text),public.feedback_shared(text),public.talent_allowed(text),public.set_talent_permission(text,boolean),public.submit_self_evaluation(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role),public.actual_persona(),public.effective_persona(),public.viewer_role(),public.in_team(text),public.can_manage(text),public.feedback_shared(text),public.talent_allowed(text),public.set_talent_permission(text,boolean),public.submit_self_evaluation(text) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.touch_updated_at(),public.link_persona_on_signup() FROM PUBLIC,anon,authenticated;
INSERT INTO public.personas(id,nombre,email,rol,area,nivel,lider) VALUES
('1','Ana Duarte','ana.duarte@example.com','CEO','Dirección',1,NULL),
('2','Mateo Salinas','mateo.salinas@example.com','Head de Ventas','Ventas',1,'1'),
('3','Camila Herrera','camila.herrera@example.com','Product Lead','Producto & Tech',2,'1'),
('4','Bruno Acosta','bruno.acosta@example.com','Sales Team Lead','Ventas',2,'2'),
('5','Lucía Paredes','lucia.paredes@example.com','Account Executive','Ventas',3,'4'),
('6','Joaquín Mena','joaquin.mena@example.com','BDR','Ventas',3,'4'),
('7','Valeria Ortiz','valeria.ortiz@example.com','BDR','Ventas',3,'4'),
('8','Sergio Ledesma','sergio.ledesma@example.com','Account Manager','Ventas',3,'4'),
('9','Rocío Funes','rocio.funes@example.com','Sales Ops','Ventas',3,'2'),
('10','Hernán Bravo','hernan.bravo@example.com','Sales Analyst','Ventas',3,'2'),
('11','Diego Fuentes','diego.fuentes@example.com','Sr. Backend Engineer','Producto & Tech',2,'3'),
('12','Martina Solís','martina.solis@example.com','Sr. Frontend Engineer','Producto & Tech',2,'3'),
('13','Elisa Montes','elisa.montes@example.com','Product Designer','Producto & Tech',2,'3'),
('14','Nahuel Ibarra','nahuel.ibarra@example.com','UI Designer','Producto & Tech',3,'3'),
('15','Julieta Cruz','julieta.cruz@example.com','QA Analyst','Producto & Tech',3,'3'),
('16','Tomás Villar','tomas.villar@example.com','Data Analyst','Producto & Tech',3,'3'),
('17','Gonzalo Pardo','gonzalo.pardo@example.com','Finance Ops','Operaciones',3,'1'),
('18','Florencia Ayala','florencia.ayala@example.com','Customer Support','Operaciones',3,'1'),
('19','Ramiro Vega','ramiro.vega@example.com','Marketing Specialist','Marketing',3,'1'),
('20','Carolina Núñez','carolina.nunez@example.com','People Ops Analyst','Operaciones',3,'1');
INSERT INTO public.user_roles(persona_id,role) SELECT id, CASE WHEN id='1' THEN 'superadmin'::public.app_role WHEN id IN ('2','3','4') THEN 'lider'::public.app_role ELSE 'colaborador'::public.app_role END FROM public.personas;
INSERT INTO public.skills(clave,nombre,nivel,senal,be,me,ee) VALUES
('e2e','End-to-End Ownership',3,'lo que tomás llega a destino sin que nadie tenga que estar atrás tuyo.','Las tareas quedan a mitad de camino o necesitan que alguien haga el seguimiento.','Lo que toma llega a destino. Destraba obstáculos y pide ayuda a tiempo.','Se hace cargo más allá de su perímetro: cierra loops que nadie veía y destraba a otros.'),
('la','Learning Agility',3,'mostrás algo que hoy hacés mejor o más rápido gracias a lo que aprendiste y aplicaste.','Repite la misma forma de trabajar aunque no funcione.','Prueba herramientas e IA, se queda con las que mejoran sus resultados y lo puede mostrar.','Lo que aprende escala: lo enseña, lo documenta y el equipo mejora con eso.'),
('bfa','Bias for Action',3,'tomás la iniciativa y llevás tus ideas a una primera prueba real en pocos días.','Espera certeza total o que alguien lo empuje para arrancar.','Avanza con la información disponible y lleva sus ideas a una prueba real en pocos días.','Genera un ritmo de pruebas chicas y aprendizajes rápidos que contagia al equipo.'),
('clr','Customer-Led Reinvention',2,'mostrás qué cambiaste a partir de lo que aprendiste del cliente y cómo mejoró el resultado.','Resuelve lo pedido sin entender el problema real del cliente.','Encuadra bien el problema del cliente y propone soluciones con IA que mejoran el resultado.','Reinventa cómo trabajamos: sus cambios mueven métricas del cliente y otros equipos los adoptan.'),
('d2d','Debate to Done',2,'tus discusiones terminan en una decisión con dueño y fecha, y lo decidido no se reabre sin información nueva.','Evita el desacuerdo o reabre lo decidido sin información nueva.','Lleva el desacuerdo con datos y una alternativa. Las discusiones terminan con dueño y fecha.','Hace que el equipo decida mejor y más rápido, y ejecuta con todo aunque no haya sido su idea.'),
('c2c','Context to Clarity',1,'otros avanzan con lo que compartís sin volver a vos para entender qué hacer y por qué.','El contexto queda en su cabeza. Los demás vuelven a preguntar qué hacer y por qué.','Hace explícitos el porqué, las prioridades y los límites. Su equipo, y los modelos de IA que usa, avanzan sin volver a consultarle.','Su contexto se vuelve referencia: otros equipos lo reutilizan y las decisiones se toman más rápido.'),
('cti','Cross-Team Influence',1,'cuando una iniciativa cruza equipos, conseguís acuerdos claros y que los compromisos se cumplan.','Las iniciativas que cruzan equipos se traban o solo avanzan escalando.','Consigue acuerdos claros con equipos que no le reportan y los compromisos se cumplen.','Alinea a varios equipos en objetivos difíciles sin autoridad formal. Lo buscan para destrabar.');
INSERT INTO public.evaluaciones(persona_id,skill,calificacion)
SELECT p.id,k::public.skill_key,v::public.skill_rating FROM (VALUES
('1','{"e2e":"ME","la":"ME","bfa":"ME","clr":"ME","d2d":"ME","c2c":"ME","cti":"ME"}'::jsonb),
('2','{"e2e":"EE","la":"ME","bfa":"ME","clr":"ME","d2d":"ME","c2c":"BE","cti":"ME"}'::jsonb),
('3','{"e2e":"ME","la":"ME","bfa":"EE","clr":"ME","d2d":"ME"}'::jsonb),
('4','{"e2e":"ME","la":"ME","bfa":"ME","clr":"BE","d2d":"ME"}'::jsonb),
('5','{"e2e":"EE","la":"EE","bfa":"ME"}'::jsonb),
('6','{"e2e":"BE","la":"BE","bfa":"ME"}'::jsonb),
('7','{"e2e":"ME","la":"ME","bfa":"ME"}'::jsonb),
('8','{"e2e":"ME"}'::jsonb),
('9','{"e2e":"ME","la":"ME","bfa":"ME"}'::jsonb),
('10','{"e2e":"BE","la":"ME","bfa":"BE"}'::jsonb),
('11','{"e2e":"EE","la":"EE","bfa":"EE","clr":"ME","d2d":"ME"}'::jsonb),
('12','{"e2e":"EE","la":"EE","bfa":"ME","clr":"EE","d2d":"ME"}'::jsonb),
('13','{"e2e":"ME","la":"ME","bfa":"ME","clr":"ME","d2d":"BE"}'::jsonb),
('14','{"e2e":"ME","la":"ME","bfa":"ME"}'::jsonb),
('15','{"e2e":"ME","la":"ME","bfa":"EE"}'::jsonb),
('17','{"e2e":"ME","la":"ME","bfa":"ME"}'::jsonb),
('18','{"e2e":"ME","la":"BE","bfa":"ME"}'::jsonb),
('19','{"e2e":"ME","la":"ME","bfa":"ME"}'::jsonb),
('20','{"e2e":"EE","la":"ME","bfa":"ME"}'::jsonb)) p(id,ratings),LATERAL jsonb_each_text(p.ratings) r(k,v);
INSERT INTO public.autoevaluaciones(persona_id,skill,calificacion,evidencia,fecha_envio)
SELECT p.id,k::public.skill_key,v::public.skill_rating,p.evidence,p.sent::date FROM (VALUES
('5','{"e2e":"EE","la":"ME","bfa":"ME"}'::jsonb,'Cerré 3 cuentas que estaban frenadas, coordiné con Soporte y no necesité seguimiento. Armé una guía de objeciones que usa el equipo.','2026-11-03'),
('6','{"e2e":"ME","la":"ME","bfa":"ME"}'::jsonb,'Hice mi prospección completa todas las semanas y probé 2 mensajes nuevos con IA.','2026-11-04'),
('11','{"e2e":"EE","la":"EE","bfa":"ME","clr":"ME","d2d":"ME"}'::jsonb,'Migré el servicio de pagos sin incidentes y documenté el proceso para el resto del equipo.','2026-11-02'),
('17','{"e2e":"ME","la":"ME","bfa":"ME"}'::jsonb,'Cerré la conciliación mensual en tiempo y automaticé un reporte que antes era manual.','2026-11-05'),
('7','{"e2e":"ME","la":"ME","bfa":"BE"}'::jsonb,'Me costó lanzar pruebas rápidas; quiero trabajar en eso el próximo ciclo.','2026-11-06')) p(id,ratings,evidence,sent),LATERAL jsonb_each_text(p.ratings) r(k,v);
INSERT INTO public.conversaciones(persona_id,fecha,notas,acuerdos,compartida) VALUES
('11','2026-11-10','Repasamos sus tres EE. Hay buena coincidencia con su autoevaluación.','Liderar un taller interno sobre migraciones. Revisar en el próximo ciclo.',true),
('6','2026-11-06','Hablamos de los dos gaps. Él los reconoce y pidió acompañamiento.','Plan de 90 días con check-in cada dos semanas. Primer objetivo: cerrar tareas sin seguimiento.',false);
INSERT INTO public.estado_talento(persona_id,tipo,bet_inicio) VALUES ('6','bet','2026-11-02'),('11','top',NULL);
UPDATE public.personas p SET user_id=u.id FROM auth.users u WHERE lower(p.email)=lower(u.email);
UPDATE public.user_roles r SET user_id=p.user_id FROM public.personas p WHERE p.id=r.persona_id AND p.user_id IS NOT NULL;