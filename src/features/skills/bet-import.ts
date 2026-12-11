import { z } from "zod";
import { betDurationProblem, betType, betTypeDuration } from "./bets-model";
import type { BetGoal, BetHardGoal, BetType } from "./bets-model";
import type { Role } from "./model";

export const betDocumentLimit = 120_000;

export const betDocumentInput = z.object({
  viewerId: z.string().nullable(),
  personId: z.string().min(1),
  document: z.string().trim().min(40, "El documento es demasiado corto.").max(betDocumentLimit),
  consent: z.literal(true),
});

const skillKey = z.enum(["e2e", "la", "bfa", "clr", "d2d", "c2c", "cti"]);

// What the model reads out of the document, before the Bet rules are applied.
export const betDocumentOutput = z.object({
  mentioned: z.boolean(),
  type: betType,
  rationale: z.string().max(10_000),
  hardGoals: z.array(z.object({ objetivo: z.string().max(3000), peso: z.number() })),
  skills: z.array(z.object({ skill: skillKey, objetivo: z.string().max(3000) })),
  plan: z.string().max(10_000),
  agreements: z.string().max(10_000),
  start: z.string().max(40),
  duration: z.number(),
});

export type BetDocumentOutput = z.infer<typeof betDocumentOutput>;

export interface BetDraft {
  type: BetType;
  rationale: string;
  hardGoals: Array<BetHardGoal>;
  goals: Array<BetGoal>;
  plan: string;
  agreements: string;
  start: string;
  duration: number;
  // Things the person loading the document has to check before sending.
  notes: Array<string>;
}

interface DraftScope {
  personName: string;
  today: string;
  // Skills the leader already rated: only these can go into a Bet plan.
  rated: ReadonlyArray<{ key: string; name: string }>;
  skillNames: Readonly<Record<string, string>>;
}

interface BetImportScope {
  talent: boolean;
  role: Role | null;
  effectiveId: string | null;
  targetId: string;
  active: boolean;
}

// Same people who can open or propose a Bet; never the evaluated person.
export function canImportBet(scope: BetImportScope): boolean {
  return (
    scope.talent &&
    (scope.role === "superadmin" || scope.role === "lider") &&
    scope.effectiveId !== null &&
    scope.effectiveId !== scope.targetId &&
    scope.active
  );
}

function evenWeights(count: number): Array<number> {
  const base = Math.floor(100 / count);
  return Array.from({ length: count }, (_, index) =>
    index === 0 ? 100 - base * (count - 1) : base,
  );
}

function draftHardGoals(
  source: BetDocumentOutput["hardGoals"],
  notes: Array<string>,
): Array<BetHardGoal> {
  const listed = source
    .map((goal) => ({ objetivo: goal.objetivo.trim(), peso: Math.round(goal.peso) }))
    .filter((goal) => goal.objetivo !== "");
  if (listed.length > 10) {
    notes.push("El documento trae más de 10 objetivos del rol: quedaron los primeros 10.");
  }
  const goals = listed.slice(0, 10);
  if (goals.length === 0) {
    return [];
  }
  if (goals.every((goal) => goal.peso <= 0)) {
    notes.push(
      "El documento no trae pesos para los objetivos del rol: los repartí en partes iguales.",
    );
    const weights = evenWeights(goals.length);
    return goals.map((goal, index) => ({ objetivo: goal.objetivo, peso: weights[index] ?? 1 }));
  }
  const weighted = goals.map((goal) => ({
    objetivo: goal.objetivo,
    peso: Math.min(100, Math.max(1, goal.peso)),
  }));
  if (weighted.reduce((total, goal) => total + goal.peso, 0) !== 100) {
    notes.push("Los pesos de los objetivos del rol no suman 100: ajustalos antes de enviar.");
  }
  return weighted;
}

function draftDuration(type: BetType, stated: number, notes: Array<string>): number {
  const duration = Math.round(stated);
  if (duration < 1) {
    notes.push("El documento no dice cuánto dura: quedó la duración habitual del tipo de Bet.");
    return betTypeDuration[type];
  }
  if (betDurationProblem(type, duration) === "") {
    return duration;
  }
  notes.push(
    `El documento habla de ${duration} días, pero este tipo de Bet dura ${
      type === "contratacion" ? "hasta 730" : "90"
    }: revisá la duración.`,
  );
  return type === "contratacion" ? Math.min(duration, 730) : 90;
}

export function draftFromDocument(output: BetDocumentOutput, scope: DraftScope): BetDraft {
  if (!output.mentioned) {
    throw new Error(
      `El documento no parece ser el Bet de ${scope.personName}. Revisá que sea el correcto.`,
    );
  }
  const notes: Array<string> = [];
  const goals: Array<BetGoal> = [];
  const skipped: Array<string> = [];
  for (const item of output.skills) {
    const objetivo = item.objetivo.trim();
    if (objetivo === "" || goals.some((goal) => goal.skill === item.skill)) {
      continue;
    }
    if (scope.rated.some((skill) => skill.key === item.skill)) {
      goals.push({ skill: item.skill, objetivo });
    } else {
      skipped.push(scope.skillNames[item.skill] ?? item.skill);
    }
  }
  if (skipped.length > 0) {
    notes.push(
      `El documento menciona skills que ${scope.personName} todavía no tiene calificados por su líder (${skipped.join(", ")}): no entraron al plan.`,
    );
  }
  const hardGoals = draftHardGoals(output.hardGoals, notes);
  if (output.type === "underperformance" && goals.length === 0) {
    notes.push("Un Bet de underperformance necesita al menos un skill: elegilo abajo.");
  }
  const dated = z.iso.date().safeParse(output.start.trim());
  if (!dated.success) {
    notes.push("El documento no trae una fecha de inicio clara: quedó la de hoy.");
  }
  if (output.plan.trim() === "") {
    notes.push("No encontré un plan de acción en el documento: completalo.");
  }
  return {
    type: output.type,
    rationale: output.rationale.trim(),
    hardGoals,
    goals,
    plan: output.plan.trim(),
    agreements: output.agreements.trim(),
    start: dated.success ? dated.data : scope.today,
    duration: draftDuration(output.type, output.duration, notes),
    notes,
  };
}

export function betDocumentFileError(name: string, size: number): string | null {
  if (!/\.(docx|txt|md)$/iu.test(name)) {
    return "Subí el documento en Word (.docx) o texto (.txt, .md). Desde Google Docs: Archivo → Descargar → Microsoft Word.";
  }
  if (size > 5_000_000) {
    return "El archivo supera los 5 MB. Pegá el texto del documento.";
  }
  return null;
}
