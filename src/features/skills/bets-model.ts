import { z } from "zod";
import type { Person, Ratings } from "./model";

// One switch disables the simulated clock before real data is used.
export const BET_TEST_MODE_ENABLED = true;
const key = z.enum(["e2e", "la", "bfa", "clr", "d2d", "c2c", "cti"]);
const rating = z.enum(["BE", "ME", "EE"]);
export const betGoals = z
  .array(z.object({ skill: key, objetivo: z.string().trim().min(1).max(3000) }))
  .max(7);
export const betType = z.enum(["underperformance", "crecimiento", "contratacion"]);
export const betHardGoals = z
  .array(
    z.object({
      objetivo: z.string().trim().min(1).max(3000),
      // Weights are optional: role goals are simply listed unless People wants to weigh them.
      peso: z.number().int().min(1).max(100).optional(),
    }),
  )
  .max(10);
// The action plan is a list of dated steps, so each one can be reminded on its day.
export const betSteps = z
  .array(z.object({ fecha: z.iso.date(), accion: z.string().trim().min(1).max(3000) }))
  .max(40);
// A draft may still have steps without a date; they are completed before the Bet starts.
export const betDraftSteps = z
  .array(
    z.object({
      fecha: z.union([z.iso.date(), z.literal("")]),
      accion: z.string().trim().min(1).max(3000),
    }),
  )
  .max(40);
// Check-in dates a Bet brings from its document; empty means the automatic schedule.
export const betCheckins = z.array(z.iso.date()).max(24);
export const betRatings = z.partialRecord(key, rating);
export const betProgress = z.partialRecord(
  key,
  z.object({
    avance: z.enum(["Avanza", "Sin cambios", "Retrocede"]),
    evidencia: z.string().trim().min(1).max(5000),
  }),
);
const planFields = {
  type: betType,
  hardGoals: betHardGoals,
  start: z.iso.date(),
  duration: z.number().int().min(1).max(730),
  leaderId: z.string().min(1),
  peopleId: z.string().min(1),
  goals: betGoals,
  steps: betSteps.min(1),
  checkins: betCheckins,
  plan: z.string().max(10_000),
  agreements: z.string().max(10_000),
};
export const betAction = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("open"), personId: z.string().min(1), ...planFields })
    .refine((value) => betDurationProblem(value.type, value.duration) === "", {
      message: "Duración inválida para el tipo de Bet",
      path: ["duration"],
    }),
  z
    .object({ kind: z.literal("plan"), betId: z.uuid(), ...planFields })
    .refine((value) => betDurationProblem(value.type, value.duration) === "", {
      message: "Duración inválida para el tipo de Bet",
      path: ["duration"],
    }),
  z
    .object({
      kind: z.literal("propose"),
      personId: z.string().min(1),
      rationale: z.string().trim().min(1).max(10_000),
      type: betType,
      hardGoals: betHardGoals,
      start: z.iso.date(),
      duration: z.number().int().min(1).max(730),
      goals: betGoals,
      steps: betSteps.min(1),
      checkins: betCheckins,
      plan: z.string().max(10_000),
      agreements: z.string().max(10_000),
    })
    .refine((value) => betDurationProblem(value.type, value.duration) === "", {
      message: "Duración inválida para el tipo de Bet",
      path: ["duration"],
    }),
  z
    .object({ kind: z.literal("confirm"), betId: z.uuid(), ...planFields })
    .refine((value) => betDurationProblem(value.type, value.duration) === "", {
      message: "Duración inválida para el tipo de Bet",
      path: ["duration"],
    }),
  // People saves a Bet without starting it: no schedule, no reminders, gaps allowed.
  z
    .object({
      kind: z.literal("draft"),
      personId: z.string().min(1).optional(),
      betId: z.uuid().optional(),
      rationale: z.string().trim().max(10_000),
      type: betType,
      hardGoals: betHardGoals,
      start: z.iso.date(),
      duration: z.number().int().min(1).max(730),
      leaderId: z.string().max(60).optional(),
      peopleId: z.string().max(60).optional(),
      goals: betGoals,
      steps: betDraftSteps,
      checkins: betCheckins,
      plan: z.string().max(10_000),
      agreements: z.string().max(10_000),
    })
    .refine((value) => (value.personId === undefined) !== (value.betId === undefined), {
      message: "El borrador es de una persona o de un Bet existente",
      path: ["betId"],
    })
    .refine((value) => betDurationProblem(value.type, value.duration) === "", {
      message: "Duración inválida para el tipo de Bet",
      path: ["duration"],
    }),
  z.object({
    kind: z.literal("discard"),
    betId: z.uuid(),
    reason: z.string().trim().min(1).max(10_000),
  }),
  z.object({
    kind: z.literal("checkpoint"),
    betId: z.uuid(),
    eventId: z.uuid(),
    date: z.iso.date(),
    progress: betProgress,
    ratings: betRatings,
    comments: z.string().max(10_000),
    nextSteps: z.string().max(10_000),
  }),
  z.object({
    kind: z.literal("close"),
    betId: z.uuid(),
    date: z.iso.date(),
    reason: z.string().trim().min(1).max(10_000),
    outcome: z.enum(["superado", "extender", "no_superado", "cancelado"]),
    extension: z.union([z.literal(30), z.literal(60), z.literal(90)]),
  }),
]);
export const betMutation = z.object({ viewerId: z.string().nullable(), action: betAction });
export type BetAction = z.infer<typeof betAction>;
export type BetGoal = z.infer<typeof betGoals>[number];
export type BetType = z.infer<typeof betType>;
export type BetHardGoal = z.infer<typeof betHardGoals>[number];
// While it is being written a step may still lack its date.
export interface BetStep {
  fecha: string;
  accion: string;
}
export const betTypeOptions: ReadonlyArray<BetType> = [
  "underperformance",
  "crecimiento",
  "contratacion",
];
export const betTypeNames: Readonly<Record<BetType, string>> = {
  underperformance: "Underperformance",
  crecimiento: "Crecimiento",
  contratacion: "Nueva contratación",
};
export const betTypeHelp: Readonly<Record<BetType, string>> = {
  underperformance: "Gaps grandes en skills o no llega a los objetivos del rol.",
  crecimiento: "Pasa a un rol de más impacto o alcance.",
  contratacion: "Persona nueva que tiene que consolidarse en el rol.",
};
export const betTypeDuration: Readonly<Record<BetType, number>> = {
  underperformance: 90,
  crecimiento: 90,
  contratacion: 90,
};
export function betDurationProblem(type: BetType, duration: number): string {
  if (!Number.isInteger(duration) || duration < 1 || duration > 730) {
    return "Ingresá una duración válida.";
  }
  if (type === "underperformance" && duration > 90) {
    return "Underperformance tiene un máximo de 90 días.";
  }
  if (type === "crecimiento" && duration !== 90) {
    return "Crecimiento dura 90 días para revisar el avance cada Q.";
  }
  return "";
}
export function planProblem(
  goals: ReadonlyArray<BetGoal>,
  hardGoals: ReadonlyArray<BetHardGoal>,
  steps: ReadonlyArray<BetStep>,
): string {
  if (goals.some((goal) => goal.objetivo.trim() === "")) {
    return "Completá el objetivo de cada skill elegido.";
  }
  if (hardGoals.some((goal) => goal.objetivo.trim() === "")) {
    return "Completá el texto de cada objetivo del rol.";
  }
  if (goals.length === 0 && hardGoals.length === 0) {
    return "Cargá al menos un skill foco o un objetivo del rol.";
  }
  if (steps.length === 0) {
    return "Cargá al menos un paso del plan de acción con su fecha.";
  }
  if (
    steps.some((step) => step.accion.trim() === "" || !z.iso.date().safeParse(step.fecha).success)
  ) {
    return "Cada paso del plan de acción necesita una fecha y qué se revisa ese día.";
  }
  return "";
}
// Kept in the plan column so older readers of a Bet still get a readable plan.
export function planText(steps: ReadonlyArray<BetStep>): string {
  return steps.map((step) => `${step.fecha} · ${step.accion.trim()}`).join("\n");
}
// Skills in a Bet start as below expectations; leaders read them as focus skills, not grades.
export function betSkillLabel(value: "BE" | "ME" | "EE" | undefined): string {
  if (value === "ME") {
    return "Cumple lo esperado";
  }
  if (value === "EE") {
    return "Supera lo esperado";
  }
  return "Skill foco a trabajar";
}
export type BetProgress = z.infer<typeof betProgress>;
export type BetStatus = "borrador" | "propuesto" | "seguimiento" | "cerrado" | "descartado";
export const betStatusNames: Readonly<Record<BetStatus, string>> = {
  borrador: "Borrador · sin iniciar",
  propuesto: "Propuesto · espera a People",
  seguimiento: "En seguimiento",
  cerrado: "Cerrado",
  descartado: "Propuesta descartada",
};
export function isBetStatus(value: string): value is BetStatus {
  return (
    value === "borrador" ||
    value === "propuesto" ||
    value === "seguimiento" ||
    value === "cerrado" ||
    value === "descartado"
  );
}
export interface BetEvent {
  id: string;
  betId: string;
  kind: "checkin" | "revision" | "decision";
  day: number;
  date: string;
  cancelled: boolean;
  recorded: string | null;
  progress: BetProgress;
  ratings: Ratings;
  comments: string;
  nextSteps: string;
  author: string | null;
}
export interface BetAudit {
  id: string;
  betId: string;
  actor: string | null;
  effective: string | null;
  action: string;
  date: string;
  details: string;
}
export interface Bet {
  contacts: { leader: BetContact; people: BetContact };
  id: string;
  personId: string;
  type: BetType;
  hardGoals: Array<BetHardGoal>;
  start: string;
  duration: number;
  decision: string;
  leaderId: string;
  peopleId: string;
  goals: Array<BetGoal>;
  initial: Ratings;
  plan: string;
  steps: Array<BetStep>;
  checkins: Array<string>;
  agreements: string;
  status: BetStatus;
  rationale: string;
  proposedBy: string | null;
  outcome: "superado" | "no_superado" | "cancelado" | null;
  reason: string | null;
  closed: string | null;
  version: number;
  updated: string;
  events: Array<BetEvent>;
  audit: Array<BetAudit>;
}
export interface BetContact {
  id: string;
  name: string;
  email: string;
}
export const betContacts = z.record(
  z.string(),
  z.object({
    leader: z.object({ id: z.string(), name: z.string(), email: z.email() }),
    people: z.object({ id: z.string(), name: z.string(), email: z.email() }),
  }),
);
interface BetSuggestion {
  outcome: "superado" | "no_superado" | "extender";
  reason: string;
}
// A closed Bet always says whether it ended well, so reporting can count it.
export const outcomeNames = {
  superado: "Cerrado con éxito",
  extender: "Extender",
  no_superado: "Cerrado sin éxito",
  cancelado: "Cancelar Bet",
};
export type BetOutcome = "superado" | "extender" | "no_superado" | "cancelado";
export const outcomeOptions: ReadonlyArray<BetOutcome> = [
  "superado",
  "extender",
  "no_superado",
  "cancelado",
];
// Every decision needs its why; the question follows the result People picked.
export const outcomeReasonLabel: Readonly<Record<BetOutcome, string>> = {
  superado: "¿Por qué se cierra con éxito? (obligatorio)",
  no_superado: "¿Por qué se cierra sin éxito? (obligatorio)",
  extender: "¿Por qué se extiende? (obligatorio)",
  cancelado: "¿Por qué se cancela? (obligatorio)",
};
export const closedOutcomeNames: Readonly<
  Record<"superado" | "no_superado" | "cancelado", string>
> = {
  superado: "Cerrado con éxito",
  no_superado: "Cerrado sin éxito",
  cancelado: "Cancelado",
};
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
export function elapsedDays(start: string, today: string): number {
  return Math.max(0, Math.floor((Date.parse(today) - Date.parse(start)) / 86_400_000));
}
// Mirrors the database rule: check-in dates go from the start up to the day before the decision.
export function checkinsProblem(
  checkins: ReadonlyArray<string>,
  start: string,
  duration: number,
): string {
  if (checkins.some((date) => !z.iso.date().safeParse(date).success)) {
    return "Completá la fecha de cada check-in o quitá los que no uses.";
  }
  if (new Set(checkins).size !== checkins.length) {
    return "Hay fechas de check-in repetidas.";
  }
  if (checkins.some((date) => date < start || date >= addDays(start, duration))) {
    return "Los check-ins tienen que caer entre el inicio y la fecha de decisión.";
  }
  return "";
}
// With its own dates a Bet is followed on those days; without them, on the automatic schedule.
export function betSchedule(
  start: string,
  duration = 90,
  checkins: ReadonlyArray<string> = [],
): Array<{ day: number; date: string; kind: BetEvent["kind"] }> {
  if (checkins.length > 0) {
    return [
      ...checkins.toSorted().map(
        (date) =>
          ({ day: elapsedDays(start, date), date, kind: "checkin" }) satisfies {
            day: number;
            date: string;
            kind: BetEvent["kind"];
          },
      ),
      { day: duration, date: addDays(start, duration), kind: "decision" },
    ];
  }
  const days = [14, 28, 42, 45, 56, 70, 84];
  for (let day = 112; day < duration; day += 28) {
    days.push(day);
  }
  return [
    ...days.flatMap((day) =>
      day < duration
        ? [
            {
              day,
              date: addDays(start, day),
              kind: day === 45 ? "revision" : "checkin",
            } satisfies { day: number; date: string; kind: BetEvent["kind"] },
          ]
        : [],
    ),
    { day: duration, date: addDays(start, duration), kind: "decision" },
  ];
}
export function currentBetRatings(bet: Bet): Ratings {
  const current = { ...bet.initial };
  for (const event of bet.events
    .filter((item) => item.recorded !== null)
    .toSorted((a, b) => (a.recorded ?? "").localeCompare(b.recorded ?? "") || a.day - b.day)) {
    Object.assign(current, event.ratings);
  }
  return current;
}
export function suggestOutcome(bet: Bet, external: Ratings, today: string): BetSuggestion {
  const current = currentBetRatings(bet);
  if (bet.goals.length === 0) {
    return {
      outcome: today >= bet.decision ? "superado" : "extender",
      reason:
        "Este Bet no tiene skills en el plan: decidí según el cumplimiento de los objetivos del rol.",
    };
  }
  const complete = bet.goals.every(
    (goal) => current[goal.skill] === "ME" || current[goal.skill] === "EE",
  );
  const newBE = Object.entries(external).some(
    ([skill, value]) =>
      value === "BE" &&
      bet.initial[parseSkill(skill)] !== "BE" &&
      !bet.goals.some((goal) => goal.skill === skill),
  );
  if (complete && !newBE) {
    return {
      outcome: "superado",
      reason:
        "Todos los skills del plan están en ME o EE y no hay BE nuevos en la evaluación disponible.",
    };
  }
  if (today >= bet.decision && bet.goals.some((goal) => current[goal.skill] === "BE")) {
    return {
      outcome: "no_superado",
      reason: "Llegó la fecha de decisión y queda al menos un skill del plan en BE.",
    };
  }
  return {
    outcome: "extender",
    reason: newBE
      ? "Hay un BE nuevo fuera del plan; falta consolidar la mejora."
      : "Todavía no se cumplen todas las condiciones para superar el plan.",
  };
}
function parseSkill(value: string): z.infer<typeof key> {
  return key.parse(value);
}
export interface BetCheck {
  key: string;
  date: string;
  title: string;
  detail: string;
  event: BetEvent | null;
}
export function eventTitle(event: Pick<BetEvent, "kind" | "day">): string {
  return `${
    event.kind === "revision"
      ? "Revisión formal"
      : event.kind === "decision"
        ? "Decisión"
        : "Check-in"
  } · Día ${event.day}`;
}
// Every dated check of a Bet in one list: its follow-up events and the steps of its plan.
export function betChecks(bet: Pick<Bet, "events" | "steps">): Array<BetCheck> {
  return [
    ...bet.events.map((event): BetCheck => ({
      key: event.id,
      date: event.date,
      title: eventTitle(event),
      detail: "",
      event,
    })),
    ...bet.steps.map((step, index): BetCheck => ({
      key: `paso-${index}`,
      date: step.fecha,
      title: "Paso del plan",
      detail: step.accion,
      event: null,
    })),
  ].toSorted((a, b) => a.date.localeCompare(b.date));
}
// Checks still ahead: events nobody recorded and plan steps dated today or later.
export function upcomingChecks(
  bet: Pick<Bet, "events" | "steps" | "status">,
  today: string,
): Array<BetCheck> {
  return bet.status === "seguimiento"
    ? betChecks(bet).filter((check) =>
        check.event === null
          ? check.date >= today
          : !check.event.cancelled && check.event.recorded === null,
      )
    : [];
}
export function pendingEvents(bet: Bet): Array<BetEvent> {
  return bet.status === "seguimiento"
    ? bet.events
        .filter((event) => !event.cancelled && event.recorded === null)
        .toSorted((a, b) => a.date.localeCompare(b.date))
    : [];
}
export function isOverdue(event: BetEvent, today: string): boolean {
  return !event.cancelled && event.recorded === null && event.date < today;
}
export function isDueDecision(bet: Bet, today: string): boolean {
  return bet.status === "seguimiento" && today >= addDays(bet.decision, -10);
}
export function canReadBet(
  viewer: Person,
  actualId: string,
  person: Person,
  enabled: ReadonlyArray<string>,
  teamIds: ReadonlyArray<string>,
): boolean {
  return (
    person.id !== viewer.id &&
    person.id !== actualId &&
    (viewer.role === "superadmin" ||
      (viewer.role === "lider" && enabled.includes(viewer.id) && teamIds.includes(person.id)))
  );
}
// A person has at most one Bet under way: a draft, waiting for People or in follow-up.
export function hasOpenBet(personId: string, bets: ReadonlyArray<Bet>): boolean {
  return bets.some(
    (bet) =>
      bet.personId === personId &&
      (bet.status === "seguimiento" || bet.status === "propuesto" || bet.status === "borrador"),
  );
}
// Leaders propose for their team; People opens directly, so it never proposes.
export function canProposeBet(
  viewer: Person,
  actualId: string,
  person: Person,
  enabled: ReadonlyArray<string>,
  teamIds: ReadonlyArray<string>,
  bets: ReadonlyArray<Bet>,
): boolean {
  return (
    viewer.role === "lider" &&
    person.active &&
    canReadBet(viewer, actualId, person, enabled, teamIds) &&
    !hasOpenBet(person.id, bets)
  );
}
export function canDecideProposal(viewer: Person, bet: Bet): boolean {
  return (
    (bet.status === "propuesto" || bet.status === "borrador") &&
    viewer.role === "superadmin" &&
    viewer.admin
  );
}
export function canWithdrawProposal(viewer: Person, bet: Bet): boolean {
  if (bet.status === "borrador") {
    return viewer.role === "superadmin" && viewer.admin;
  }
  return bet.status === "propuesto" && (viewer.admin || bet.proposedBy === viewer.id);
}
function escapeIcs(value: string): string {
  return value
    .replaceAll("\\", String.raw`\\`)
    .replaceAll("\r", "")
    .replaceAll("\n", String.raw`\n`)
    .replaceAll(",", String.raw`\,`)
    .replaceAll(";", String.raw`\;`);
}
function foldIcs(line: string): string {
  const parts: Array<string> = [];
  let part = "";
  let bytes = 0;
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    if (bytes + size > 73) {
      parts.push(part);
      part = " ";
      bytes = 1;
    }
    part += char;
    bytes += size;
  }
  parts.push(part);
  return parts.join("\r\n");
}
export function calendarForBet(
  bet: Bet,
  person: BetContact,
  leader: BetContact,
  people: BetContact,
): string {
  if (
    person.id === leader.id ||
    person.id === people.id ||
    person.email.toLowerCase() === leader.email.toLowerCase() ||
    person.email.toLowerCase() === people.email.toLowerCase()
  ) {
    throw new Error("La persona evaluada no puede ser invitada.");
  }
  const cancelled = bet.status === "cerrado";
  const stamp = new Date(bet.updated).toISOString().replaceAll(/[-:]/gu, "").replace(/\.\d+/u, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Piramide de Skills//Desarrollo//ES",
    `METHOD:${cancelled ? "CANCEL" : "REQUEST"}`,
    "CALSCALE:GREGORIAN",
  ];
  for (const event of bet.events) {
    const date = event.date.replaceAll("-", "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@piramide-skills`,
      `DTSTAMP:${stamp}`,
      `SEQUENCE:${bet.version}`,
      `DTSTART:${date}T130000Z`,
      `DTEND:${date}T133000Z`,
      `SUMMARY:${escapeIcs(`Check-in de desarrollo · ${person.name}`)}`,
      `ORGANIZER;CN=${escapeIcs(people.name)}:mailto:${people.email}`,
      `STATUS:${cancelled || event.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    );
    for (const recipient of new Map([
      [leader.id, leader],
      [people.id, people],
    ]).values()) {
      lines.push(`ATTENDEE;RSVP=TRUE:mailto:${recipient.email}`);
    }
    if (!cancelled && !event.cancelled) {
      lines.push(
        "BEGIN:VALARM",
        "TRIGGER:-P1D",
        "ACTION:DISPLAY",
        "DESCRIPTION:Check-in de desarrollo",
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map((line) => foldIcs(line)).join("\r\n") + "\r\n";
}
export function downloadBetCalendar(
  bet: Bet,
  person: BetContact,
  leader: BetContact,
  people: BetContact,
): void {
  const url = URL.createObjectURL(
    new Blob([calendarForBet(bet, person, leader, people)], {
      type: "text/calendar;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `desarrollo-${person.id}-${bet.status === "cerrado" ? "cancelacion" : "agenda"}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}
