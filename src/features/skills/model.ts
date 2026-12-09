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

export interface Person {
  id: string;
  name: string;
  email: string;
  job: string;
  area: string;
  level: Level;
  leader: string;
  role: Role;
  talent: "" | "top" | "bet";
  betStart: string;
  active: boolean;
  leaderRatings: Ratings;
  leaderEvidence: Partial<Record<SkillKey, string>>;
  selfRatings: Ratings;
  evidence: Partial<Record<SkillKey, string>>;
  submitted: string;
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
  if (viewer.id === person.id) {
    return person.conversation.shared;
  }
  return canSeePerson(viewer, person, people);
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
  "Evaluación del líder",
  "Conversación 1:1",
  "Devolución compartida",
];

export function cycleSteps(person: Person, skills: ReadonlyArray<Skill>): Array<boolean> {
  return [
    ...(selfEvaluationEnabled ? [person.submitted !== ""] : []),
    ratingsComplete(person, skills, person.leaderRatings),
    person.conversation.saved,
    person.conversation.shared,
  ];
}

export function cycleProgress(person: Person, skills: ReadonlyArray<Skill>): number {
  return cycleSteps(person, skills).filter(Boolean).length;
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
