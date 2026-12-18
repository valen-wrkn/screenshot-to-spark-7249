export type Rating = "BE" | "ME" | "EE";
export type Role = "superadmin" | "lider" | "colaborador";
export type Level = 1 | 2 | 3;
export type SkillKey = "e2e" | "la" | "bfa" | "clr" | "d2d" | "c2c" | "cti";
export type Ratings = Partial<Record<SkillKey, Rating>>;

export interface Skill {
  key: SkillKey;
  name: string;
  level: Level;
  signal: string;
  BE: string;
  ME: string;
  EE: string;
}

export interface Conversation {
  date: string;
  notes: string;
  agreements: string;
  saved: boolean;
  shared: boolean;
}

// The leader's evaluation goes from draft to final through People's calibration.
export type Stage = "borrador" | "listo" | "calibrado" | "final";

export interface Person {
  id: string;
  name: string;
  email: string;
  job: string;
  area: string;
  level: Level;
  leader: string;
  role: Role;
  // Only the People admin manages users, cycles, reporting, calibration and Bets.
  admin: boolean;
  talent: "" | "top" | "bet";
  betStart: string;
  active: boolean;
  leaderRatings: Ratings;
  leaderEvidence: Partial<Record<SkillKey, string>>;
  selfRatings: Ratings;
  evidence: Partial<Record<SkillKey, string>>;
  submitted: string;
  stage: Stage;
  conversation: Conversation;
}

export const levelOptions: ReadonlyArray<Level> = [1, 2, 3];

export const levelNames: Readonly<Record<Level, string>> = {
  1: "Tell our story",
  2: "Choose the challenge",
  3: "Get it done!",
};

export const ratingNames: Readonly<Record<Rating, string>> = {
  BE: "Below expectations",
  ME: "Meets expectations",
  EE: "Exceeds expectations",
};

export const ratingOptions: ReadonlyArray<Rating> = ["BE", "ME", "EE"];

export function skillsFor(
  person: Pick<Person, "level">,
  skills: ReadonlyArray<Skill>,
): Array<Skill> {
  return skills.filter((skill) => skill.level >= person.level);
}

export function ratingsComplete(
  person: Person,
  skills: ReadonlyArray<Skill>,
  ratings: Ratings,
): boolean {
  return skillsFor(person, skills).every((skill) => ratings[skill.key] !== undefined);
}

export function missingLeaderEvidence(
  ratings: Ratings,
  evidence: Partial<Record<SkillKey, string>>,
): Array<SkillKey> {
  const keys: ReadonlyArray<SkillKey> = ["e2e", "la", "bfa", "clr", "d2d", "c2c", "cti"];
  const rated: Array<SkillKey> = [];
  for (const key of keys) {
    if (ratings[key] !== undefined && (evidence[key] ?? "").trim() === "") {
      rated.push(key);
    }
  }
  return rated;
}

export function teamFor(viewer: Person, people: ReadonlyArray<Person>): Array<Person> {
  if (viewer.role === "superadmin") {
    return people.filter((person) => person.active);
  }
  if (viewer.role === "colaborador") {
    return [];
  }
  const descendants = new Set<string>();
  const queue = [viewer.name];
  for (let index = 0; index < queue.length; index += 1) {
    const leader = queue[index];
    for (const person of people) {
      if (person.leader === leader && person.id !== viewer.id && !descendants.has(person.id)) {
        descendants.add(person.id);
        queue.push(person.name);
      }
    }
  }
  return people.filter((person) => person.active && descendants.has(person.id));
}

// Global viewers keep access to the company, but only People and team leaders edit.
export function canEditPerson(viewer: Pick<Person, "role" | "admin">): boolean {
  return (viewer.admin && viewer.role === "superadmin") || viewer.role === "lider";
}

export function canSeeTalent(viewer: Person, enabled: ReadonlyArray<string>): boolean {
  return viewer.role === "superadmin" || (viewer.role === "lider" && enabled.includes(viewer.id));
}

export function canSeePerson(
  viewer: Person,
  person: Person,
  people: ReadonlyArray<Person>,
): boolean {
  return (
    viewer.role === "superadmin" ||
    teamFor(viewer, people).some((member) => member.id === person.id)
  );
}

export function canReadSelf(
  viewer: Person,
  person: Person,
  people: ReadonlyArray<Person>,
): boolean {
  return (
    viewer.role === "superadmin" ||
    viewer.id === person.id ||
    (canSeePerson(viewer, person, people) && person.submitted !== "")
  );
}

export function canShareFeedback(conversation: Conversation, dirty: boolean): boolean {
  return conversation.saved && !dirty && !conversation.shared;
}

export function canReadLeader(
  viewer: Person,
  person: Person,
  people: ReadonlyArray<Person>,
): boolean {
  // The evaluated person never reads their own ratings, shared or not.
  return viewer.id !== person.id && canSeePerson(viewer, person, people);
}

export function visibleTalent(
  viewer: Person,
  person: Person,
  enabled: ReadonlyArray<string>,
): boolean {
  return viewer.id !== person.id && canSeeTalent(viewer, enabled);
}

export const selfEvaluationEnabled: boolean = false;

export const cycleStepNames: ReadonlyArray<string> = [
  ...(selfEvaluationEnabled ? ["Autoevaluación"] : []),
  "Borrador del líder",
  "Calibración en people review",
  "Versión final",
  "Conversación 1:1",
  "Devolución compartida",
];

export function cycleSteps(person: Person): Array<boolean> {
  return [
    ...(selfEvaluationEnabled ? [person.submitted !== ""] : []),
    person.stage !== "borrador",
    person.stage === "calibrado" || person.stage === "final",
    person.stage === "final",
    person.conversation.saved,
    person.conversation.shared,
  ];
}

// Each leader's row in the cycle review covers only the people who report to them directly,
// so nobody is counted under two leaders and superadmins do not absorb the whole company.
export function directReports(leader: Person, people: ReadonlyArray<Person>): Array<Person> {
  return people.filter(
    (person) => person.active && person.leader === leader.name && person.id !== leader.id,
  );
}

// Leaders the viewer follows in the cycle review: only those with direct reports.
export function cycleLeaders(viewer: Person, people: ReadonlyArray<Person>): Array<Person> {
  if (viewer.role === "colaborador") {
    return [];
  }
  const scope =
    viewer.role === "superadmin"
      ? people.filter((person) => person.active && person.role !== "colaborador")
      : [viewer, ...teamFor(viewer, people).filter((person) => person.role !== "colaborador")];
  return scope.filter((leader) => directReports(leader, people).length > 0);
}

export interface StepBreakdown {
  done: Array<Person>;
  pending: Array<Person>;
}

export function stepBreakdown(team: ReadonlyArray<Person>, step: number): StepBreakdown {
  const done = team.filter((person) => cycleSteps(person)[step] === true);
  return { done, pending: team.filter((person) => !done.includes(person)) };
}

// Where a person stands: the first step still pending, or the whole cycle done.
export function nextStepName(person: Person): string {
  const index = cycleSteps(person).findIndex((done) => !done);
  const name = index === -1 ? undefined : cycleStepNames[index];
  return name === undefined ? "Ciclo completo" : `Pendiente: ${name}`;
}

export const stageNames: Readonly<Record<Stage, string>> = {
  borrador: "Borrador · previo al people review",
  listo: "Listo para calibrar",
  calibrado: "Calibrada · faltan los ajustes",
  final: "Versión final",
};

export const stageHelp: Readonly<Record<Stage, string>> = {
  borrador:
    "Esta evaluación es tu borrador para llevar al people review: todavía no está calibrada con People y la persona no la ve. Cuando termines, marcala como lista para calibrar.",
  listo:
    "People la va a revisar con vos en el people review. Hasta entonces podés seguir ajustando el borrador.",
  calibrado:
    "People ya la calibró en el people review. Hacé los ajustes que se definieron y guardá la versión final para habilitar la conversación 1:1.",
  final:
    "La evaluación quedó cerrada con lo acordado en el people review. Ya podés tener la conversación 1:1 y compartir la devolución.",
};

// Mirrors `calibration_action`: a draft is ready once every applicable skill has rating and evidence.
export function evaluationComplete(person: Person, skills: ReadonlyArray<Skill>): boolean {
  return (
    ratingsComplete(person, skills, person.leaderRatings) &&
    missingLeaderEvidence(person.leaderRatings, person.leaderEvidence).length === 0
  );
}

// The 1:1 conversation is recorded and shared only on a calibrated, final evaluation.
export function canConverse(person: Pick<Person, "stage">): boolean {
  return person.stage === "final";
}

// Who is waiting on the viewer: People calibrates what is ready, leaders finish what was calibrated.
export function calibrationPending(viewer: Person, people: ReadonlyArray<Person>): Array<Person> {
  const wanted: Stage = viewer.admin ? "listo" : "calibrado";
  return teamFor(viewer, people).filter(
    (person) => person.id !== viewer.id && person.stage === wanted,
  );
}

export function stageProblem(
  stage: Stage,
  step: "ready" | "calibrate" | "final" | "reopen",
): string {
  if (step === "ready" && stage !== "borrador") {
    return "Esta evaluación ya está marcada como lista para calibrar.";
  }
  if (step === "calibrate" && stage !== "listo") {
    return "Solo se puede calibrar una evaluación que el líder marcó como lista para calibrar.";
  }
  if (step === "final" && stage !== "calibrado") {
    return "People todavía no marcó esta evaluación como calibrada.";
  }
  if (step === "reopen" && stage !== "final") {
    return "Esta evaluación no tiene una versión final guardada.";
  }
  return "";
}

// The evaluated person cannot read ratings or an unshared conversation: for them the cycle
// is done once the feedback is shared.
export function ownCycleSteps(person: Person): Array<boolean> {
  return cycleStepNames.map(() => person.conversation.shared);
}

// Skills rated below expectations are named to the person only as "skills foco a trabajar".
export function focusSkillNames(ratings: Ratings, skills: ReadonlyArray<Skill>): Array<string> {
  return skills.flatMap((skill) => (ratings[skill.key] === "BE" ? [skill.name] : []));
}

export function focusTitle(count: number): string {
  return count === 1 ? "Skill foco a trabajar" : "Skills foco a trabajar";
}

export function cycleProgress(person: Person): number {
  return cycleSteps(person).filter(Boolean).length;
}

export function candidate(person: Person, skills: ReadonlyArray<Skill>): "top" | "bet" | "" {
  const applicable = skillsFor(person, skills);
  const values = applicable.map((skill) => person.leaderRatings[skill.key]);
  if (values.filter((value) => value === "BE").length >= 2) {
    return "bet";
  }
  if (
    ratingsComplete(person, skills, person.leaderRatings) &&
    !values.includes("BE") &&
    values.filter((value) => value === "EE").length > applicable.length / 2
  ) {
    return "top";
  }
  return "";
}

export function betPending(person: Person, openIds: ReadonlyArray<string>): boolean {
  return person.active && person.talent === "bet" && !openIds.includes(person.id);
}

export function betDays(start: string, now: string): number {
  const elapsed = Math.floor((Date.parse(now) - Date.parse(start)) / 86_400_000);
  return Math.min(90, Math.max(0, elapsed));
}

export function betDecision(start: string): string {
  return new Date(Date.parse(start) + 90 * 86_400_000).toISOString().slice(0, 10);
}

export function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part.slice(0, 1))
    .slice(0, 2)
    .join("");
}

export function formatDate(value: string): string {
  if (value === "") {
    return "Sin registrar";
  }
  return new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

export interface Cycle {
  id: string;
  name: string;
  open: boolean;
  opened: string;
  closed: string;
}

const noCycle: Cycle = { id: "", name: "Sin ciclo", open: false, opened: "", closed: "" };

// Cycles arrive newest first; the newest one is the cycle the screens show.
export function currentCycle(cycles: ReadonlyArray<Cycle>): Cycle {
  return cycles[0] ?? noCycle;
}

export function cycleStatus(cycle: Cycle): string {
  return cycle.open ? "En curso" : "Cerrado";
}

export interface ProfileUpdate {
  job: string;
  area: string;
  leaderId: string;
  level: Level;
  role: Role;
}

export const roleNames: Readonly<Record<Role, string>> = {
  superadmin: "Superadmin",
  lider: "Líder",
  colaborador: "Colaborador",
};

export const roleOptions: ReadonlyArray<Role> = ["colaborador", "lider", "superadmin"];

function reportIds(person: Person, people: ReadonlyArray<Person>): Set<string> {
  const found = new Set<string>();
  const queue = [person.name];
  for (let index = 0; index < queue.length; index += 1) {
    for (const other of people) {
      if (other.leader === queue[index] && other.id !== person.id && !found.has(other.id)) {
        found.add(other.id);
        queue.push(other.name);
      }
    }
  }
  return found;
}

// Who can lead this person: active leaders or superadmins outside the person's own team.
export function leaderChoices(person: Person, people: ReadonlyArray<Person>): Array<Person> {
  const reports = reportIds(person, people);
  return people.filter(
    (other) =>
      other.active &&
      other.role !== "colaborador" &&
      other.id !== person.id &&
      !reports.has(other.id),
  );
}

// Mirrors the database rules of `admin_update_person`; returns "" when the change is allowed.
export function profileProblem(
  person: Person,
  update: ProfileUpdate,
  people: ReadonlyArray<Person>,
  actorId: string,
): string {
  if (update.job.trim() === "" || update.job.trim().length > 120) {
    return "Completá el puesto (hasta 120 caracteres).";
  }
  if (update.area.trim() === "" || update.area.trim().length > 80) {
    return "Completá el equipo (hasta 80 caracteres).";
  }
  if (update.role !== person.role) {
    if (person.id === actorId) {
      return "No podés cambiar tu propio rol.";
    }
    if (
      update.role === "colaborador" &&
      people.some((other) => other.active && other.leader === person.name && other.id !== person.id)
    ) {
      return "Esta persona tiene gente a cargo: asignales otro líder antes de dejarla como colaboradora.";
    }
  }
  const current = people.find((other) => other.name === person.leader)?.id ?? "";
  if (
    update.leaderId !== "" &&
    update.leaderId !== current &&
    !leaderChoices(person, people).some((other) => other.id === update.leaderId)
  ) {
    return "El líder tiene que ser una persona activa con rol de líder o superadmin, de otro equipo.";
  }
  return "";
}
