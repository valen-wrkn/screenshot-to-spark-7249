import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getRequestHeader } from "@tanstack/react-start/server";
import type { Database, Tables } from "@/integrations/supabase/types";
import { missingLeaderEvidence, selfEvaluationEnabled } from "./model";
import type { Person, Skill, Ratings, SkillKey } from "./model";
import type { CycleAction, SkillsSnapshot, SaveAction } from "./contracts";
import {
  betGoals,
  betHardGoals,
  betDraftSteps,
  betCheckins,
  betType,
  betRatings,
  betProgress,
  betContacts,
  isBetStatus,
} from "./bets-model";
import type { Bet } from "./bets-model";
import { receivesBetNotices } from "./slack";
import { skillKey } from "./contracts";
import { z } from "zod";

type Client = SupabaseClient<Database>;

export async function scopedClient(
  client: Client,
  userId: string,
  viewerId: string | null,
): Promise<Client> {
  if (viewerId === null) {
    return client;
  }
  const { data, error } = await client.rpc("people_admin");
  if (error !== null || !data) {
    throw new Error("Solo quien administra la plataforma puede usar Ver como…");
  }
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const authorization = getRequestHeader("authorization");
  if (url === undefined || key === undefined || authorization === undefined) {
    throw new Error("No se pudo validar la sesión.");
  }
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { apikey: key, Authorization: authorization, "x-skills-viewer": viewerId } },
  });
}

function personFromRow(
  row: Tables<"personas">,
  role: Person["role"],
  names: ReadonlyMap<string, string>,
  admin: boolean,
): Person {
  if (row.nivel !== 1 && row.nivel !== 2 && row.nivel !== 3) {
    throw new Error("Nivel de persona inválido.");
  }
  return {
    id: row.id,
    name: row.nombre,
    email: row.email,
    job: row.rol,
    area: row.area,
    level: row.nivel,
    leader: row.lider === null ? "" : (names.get(row.lider) ?? ""),
    role,
    admin: admin && role === "superadmin",
    active: row.activa,
    talent: "",
    betStart: "",
    leaderRatings: {},
    leaderEvidence: {},
    selfRatings: {},
    evidence: {},
    submitted: "",
    stage: "borrador",
    conversation: { date: "", notes: "", agreements: "", saved: false, shared: false },
  };
}

export async function readSnapshot(
  base: Client,
  client: Client,
  userId: string,
): Promise<SkillsSnapshot> {
  const [
    persons,
    roles,
    skills,
    evaluations,
    selfEvaluations,
    conversations,
    talent,
    actorRow,
    actorRole,
    bets,
    betEvents,
    betAudit,
    contacts,
    cycles,
    focus,
    stages,
  ] = await Promise.all([
    client.from("personas").select("*").order("created_at").order("id"),
    client.from("user_roles").select("*"),
    client.from("skills").select("*"),
    client.from("evaluaciones").select("*"),
    client.from("autoevaluaciones").select("*"),
    client.from("conversaciones").select("*"),
    client.from("estado_talento").select("*"),
    base.from("personas").select("*").eq("user_id", userId).maybeSingle(),
    base.from("user_roles").select("*").eq("user_id", userId).maybeSingle(),
    client.from("bets").select("*").order("inicio", { ascending: false }),
    client.from("bet_eventos").select("*"),
    client.from("bet_auditoria").select("*").order("created_at"),
    client.rpc("bet_contacts"),
    client.from("ciclos").select("*").order("created_at", { ascending: false }),
    client.rpc("focus_skills"),
    client.from("calibraciones").select("persona_id, estado"),
  ]);
  const results = [
    persons,
    roles,
    skills,
    evaluations,
    selfEvaluations,
    conversations,
    talent,
    actorRow,
    actorRole,
    bets,
    betEvents,
    betAudit,
    contacts,
    cycles,
    focus,
    stages,
  ];
  if (results.some((result) => result.error !== null)) {
    throw new Error("No se pudieron cargar las evaluaciones. Volvé a intentar.");
  }
  if (actorRow.data === null || actorRole.data === null || !actorRow.data.activa) {
    throw new Error(
      "Tu cuenta no está vinculada a una persona activa. Contactá a quien administra el ciclo.",
    );
  }
  const names = new Map((persons.data ?? []).map((row) => [row.id, row.nombre]));
  const roleMap = new Map((roles.data ?? []).map((row) => [row.persona_id, row.role]));
  const adminIds = new Set(
    (roles.data ?? []).filter((row) => row.administra).map((row) => row.persona_id),
  );
  const people = (persons.data ?? []).map((row) =>
    personFromRow(row, roleMap.get(row.id) ?? "colaborador", names, adminIds.has(row.id)),
  );
  const personMap = new Map(people.map((person) => [person.id, person]));
  for (const row of evaluations.data ?? []) {
    const person = personMap.get(row.persona_id);
    if (person !== undefined) {
      person.leaderRatings[row.skill] = row.calificacion;
      person.leaderEvidence[row.skill] = row.evidencia;
    }
  }
  for (const row of selfEvaluations.data ?? []) {
    const person = personMap.get(row.persona_id);
    if (person !== undefined) {
      person.selfRatings[row.skill] = row.calificacion;
      person.evidence[row.skill] = row.evidencia;
      person.submitted = row.fecha_envio ?? "";
    }
  }
  for (const row of conversations.data ?? []) {
    const person = personMap.get(row.persona_id);
    if (person !== undefined) {
      person.conversation = {
        date: row.fecha,
        notes: row.notas,
        agreements: row.acuerdos,
        saved: true,
        shared: row.compartida,
      };
    }
  }
  for (const row of stages.data ?? []) {
    const person = personMap.get(row.persona_id);
    if (
      person !== undefined &&
      (row.estado === "listo" || row.estado === "calibrado" || row.estado === "final")
    ) {
      person.stage = row.estado;
    }
  }
  for (const row of talent.data ?? []) {
    const person = personMap.get(row.persona_id);
    if (person !== undefined && (row.tipo === "top" || row.tipo === "bet")) {
      person.talent = row.tipo;
      person.betStart = row.bet_inicio ?? "";
    }
  }
  const { data: effective, error: effectiveError } = await client.rpc("effective_persona");
  if (effectiveError !== null || effective === null || !personMap.has(effective)) {
    throw new Error("No se encontró la persona de esta sesión.");
  }
  const actor = personFromRow(actorRow.data, actorRole.data.role, names, actorRole.data.administra);
  let choices: SkillsSnapshot["choices"] = [];
  if (actor.admin) {
    const [allPeople, allRoles] = await Promise.all([
      base.from("personas").select("id,nombre,activa"),
      base.from("user_roles").select("persona_id,role"),
    ]);
    if (allPeople.error !== null || allRoles.error !== null) {
      throw new Error("No se pudieron cargar las personas para simular.");
    }
    const allRoleMap = new Map((allRoles.data ?? []).map((row) => [row.persona_id, row.role]));
    choices = (allPeople.data ?? []).map((row) => ({
      id: row.id,
      name: row.nombre,
      active: row.activa,
      role: allRoleMap.get(row.id) ?? "colaborador",
    }));
  }
  const mappedSkills: Array<Skill> = (skills.data ?? []).map((row) => {
    if (row.nivel !== 1 && row.nivel !== 2 && row.nivel !== 3) {
      throw new Error("Nivel de skill inválido.");
    }
    return {
      key: row.clave,
      name: row.nombre,
      level: row.nivel,
      signal: row.senal,
      BE: row.be,
      ME: row.me,
      EE: row.ee,
    };
  });
  const contactMap = betContacts.parse(contacts.data);
  const viewer = personMap.get(effective);
  return {
    betNoticesEnabled:
      viewer?.admin === true &&
      receivesBetNotices(viewer.email, process.env["BET_NOTIFICATION_EMAIL"]),
    bets: (bets.data ?? []).map((row): Bet => {
      if (
        !isBetStatus(row.estado) ||
        (row.resultado !== null &&
          row.resultado !== "superado" &&
          row.resultado !== "no_superado" &&
          row.resultado !== "cancelado")
      ) {
        throw new Error("Estado de Bet inválido.");
      }
      return {
        contacts: contactMap[row.id] ?? {
          leader: { id: row.lider_id, name: row.lider_id, email: "" },
          people: { id: row.people_id, name: row.people_id, email: "" },
        },
        id: row.id,
        personId: row.persona_id,
        type: betType.parse(row.tipo),
        hardGoals: betHardGoals.parse(row.objetivos_rol),
        start: row.inicio,
        duration: row.duracion,
        decision: row.decision_fecha,
        leaderId: row.lider_id,
        peopleId: row.people_id,
        goals: betGoals.parse(row.objetivos),
        initial: betRatings.parse(row.iniciales),
        plan: row.plan,
        steps: betDraftSteps.parse(row.acciones),
        checkins: betCheckins.parse(row.checkins),
        agreements: row.acuerdos,
        status: row.estado,
        rationale: row.justificacion,
        proposedBy: row.propuesto_por,
        outcome: row.resultado,
        reason: row.motivo,
        closed: row.cierre_fecha,
        version: row.version,
        updated: row.updated_at,
        events: (betEvents.data ?? [])
          .filter((event) => event.bet_id === row.id)
          .map((event) => {
            if (
              event.tipo !== "checkin" &&
              event.tipo !== "revision" &&
              event.tipo !== "decision"
            ) {
              throw new Error("Evento de Bet inválido.");
            }
            return {
              id: event.id,
              betId: event.bet_id,
              kind: event.tipo,
              day: event.dia,
              date: event.fecha,
              cancelled: event.cancelado,
              recorded: event.registro_fecha,
              progress: betProgress.parse(event.avances),
              ratings: betRatings.parse(event.calificaciones),
              comments: event.comentarios,
              nextSteps: event.proximos_pasos,
              author: event.registrado_por,
            };
          }),
        audit: (betAudit.data ?? [])
          .filter((entry) => entry.bet_id === row.id)
          .map((entry) => ({
            id: entry.id,
            betId: entry.bet_id,
            actor: entry.actor_id,
            effective: entry.persona_efectiva,
            action: entry.accion,
            date: entry.created_at,
            details: JSON.stringify(entry.detalle),
          })),
      };
    }),
    cycles: (cycles.data ?? []).map((row) => ({
      id: row.id,
      name: row.nombre,
      open: row.estado === "abierto",
      opened: row.abierto_el,
      closed: row.cerrado_el ?? "",
    })),
    focusSkills: z.array(skillKey).parse(focus.data),
    people,
    skills: mappedSkills,
    actor,
    viewerId: effective,
    choices,
    talentEnabled: (roles.data ?? []).filter((row) => row.ve_talento).map((row) => row.persona_id),
  };
}

const keys: ReadonlyArray<SkillKey> = ["e2e", "la", "bfa", "clr", "d2d", "c2c", "cti"];
function ratingRows(
  personId: string,
  ratings: Ratings,
): Array<{ persona_id: string; skill: SkillKey; calificacion: "BE" | "ME" | "EE" }> {
  return keys.flatMap((skill) => {
    const calificacion = ratings[skill];
    return calificacion === undefined ? [] : [{ persona_id: personId, skill, calificacion }];
  });
}

// Our database rules raise P0001 with a message written for the person; anything else stays generic.
function ruleMessage(error: { code: string; message: string }, fallback: string): string {
  return error.code === "P0001" ? error.message : fallback;
}

async function requireOpenCycle(client: Client): Promise<void> {
  const { data, error } = await client.from("ciclos").select("id").eq("estado", "abierto");
  if (error !== null) {
    throw new Error("No se pudo comprobar el ciclo.");
  }
  if (data.length === 0) {
    throw new Error(
      "El ciclo está cerrado: las evaluaciones y conversaciones quedan en solo lectura.",
    );
  }
}

export async function persistCycle(client: Client, action: CycleAction): Promise<void> {
  const { error } = await client.rpc("cycle_action", {
    action: action.kind,
    cycle_name: action.kind === "open" ? action.name : "",
  });
  if (error !== null) {
    throw new Error(ruleMessage(error, "No se pudo cambiar el ciclo."));
  }
}

async function stageOf(client: Client, personId: string): Promise<string> {
  const { data, error } = await client
    .from("calibraciones")
    .select("estado")
    .eq("persona_id", personId)
    .maybeSingle();
  if (error !== null) {
    throw new Error("No se pudo comprobar la etapa de la evaluación.");
  }
  return data?.estado ?? "borrador";
}

async function moveStage(client: Client, personId: string, step: string): Promise<void> {
  const { error } = await client.rpc("calibration_action", { target: personId, action: step });
  if (error !== null) {
    throw new Error(ruleMessage(error, "No se pudo cambiar la etapa de la evaluación."));
  }
}

export async function persistAction(
  client: Client,
  personId: string,
  action: SaveAction,
): Promise<string> {
  const role = await client.rpc("viewer_role");
  if (role.error !== null) {
    throw new Error("No se pudieron comprobar tus permisos.");
  }
  if (role.data === "superadmin") {
    const admin = await client.rpc("people_admin");
    if (admin.error !== null || !admin.data) {
      throw new Error("Tu acceso es de solo lectura.");
    }
  }
  if (action.kind === "profile") {
    const { error } = await client.rpc("admin_update_person", {
      target: personId,
      new_job: action.job,
      new_area: action.area,
      new_leader: action.leaderId,
      new_level: action.level,
      new_role: action.role,
    });
    if (error !== null) {
      throw new Error(ruleMessage(error, "No se pudieron guardar los cambios de la persona."));
    }
    return "";
  }
  if (action.kind !== "permission" && action.kind !== "active") {
    await requireOpenCycle(client);
  }
  if (action.kind === "stage") {
    await moveStage(client, personId, action.step);
    if (action.step === "calibrate") {
      const { notifyCalibrated } = await import("./slack.server");
      return notifyCalibrated(client, personId);
    }
    return "";
  }
  if (action.kind === "leader") {
    if ((await stageOf(client, personId)) === "final") {
      throw new Error("La versión final ya está guardada: pedile a People que reabra los ajustes.");
    }
    const rows = ratingRows(personId, action.ratings).map((row) => ({
      persona_id: row.persona_id,
      skill: row.skill,
      calificacion: row.calificacion,
      evidencia: (action.evidence[row.skill] ?? "").trim(),
    }));
    if (rows.length === 0) {
      throw new Error("Calificá al menos un skill.");
    }
    if (missingLeaderEvidence(action.ratings, action.evidence).length > 0) {
      throw new Error("Contá la evidencia o los ejemplos de cada skill que calificaste.");
    }
    const { error } = await client.from("evaluaciones").upsert(rows);
    if (error !== null) {
      throw new Error("No se pudo guardar la evaluación.");
    }
    if (action.next !== "none") {
      await moveStage(client, personId, action.next);
    }
    return "";
  }
  if (action.kind === "self") {
    if (!selfEvaluationEnabled) {
      throw new Error("La autoevaluación está en pausa en este ciclo.");
    }
    const rows = ratingRows(personId, action.ratings).map((row) => ({
      persona_id: row.persona_id,
      skill: row.skill,
      calificacion: row.calificacion,
      evidencia: action.evidence[row.skill] ?? "",
    }));
    if (rows.length === 0) {
      throw new Error("Calificá al menos un skill.");
    }
    const { error } = await client.from("autoevaluaciones").upsert(rows);
    if (error !== null) {
      throw new Error("No se pudo guardar tu autoevaluación.");
    }
    if (action.submit) {
      const result = await client.rpc("submit_self_evaluation", { target: personId });
      if (result.error !== null) {
        throw new Error("Completá todos los skills antes de enviar.");
      }
    }
    return "";
  }
  if (action.kind === "permission") {
    const { error } = await client.rpc("set_talent_permission", {
      target: personId,
      enabled: action.enabled,
    });
    if (error !== null) {
      throw new Error("No se pudo cambiar el permiso de talento.");
    }
    return "";
  }
  if (action.kind === "active") {
    const { data, error } = await client
      .from("personas")
      .update({ activa: action.active })
      .eq("id", personId)
      .select("id");
    if (error !== null || data === null || data.length !== 1) {
      throw new Error("No se pudo cambiar el estado de la persona.");
    }
    return "";
  }
  if ((await stageOf(client, personId)) !== "final") {
    throw new Error(
      "La conversación 1:1 se habilita cuando People calibra la evaluación y guardás la versión final.",
    );
  }
  if (action.kind === "share") {
    const { data, error } = await client
      .from("conversaciones")
      .update({ compartida: true })
      .eq("persona_id", personId)
      .select("persona_id");
    if (error !== null || data === null || data.length !== 1) {
      throw new Error("Guardá el registro antes de compartir la devolución.");
    }
    const { notifyFeedbackShared } = await import("./slack.server");
    return notifyFeedbackShared(client, personId);
  }
  const previous = await client
    .from("conversaciones")
    .select("compartida")
    .eq("persona_id", personId)
    .maybeSingle();
  if (previous.error !== null) {
    throw new Error("No se pudo cargar la conversación.");
  }
  const { error } = await client.from("conversaciones").upsert({
    persona_id: personId,
    fecha: action.date,
    notas: action.notes,
    acuerdos: action.agreements,
    compartida: previous.data?.compartida ?? false,
  });
  if (error !== null) {
    throw new Error("No se pudo guardar la conversación.");
  }
  return "";
}
