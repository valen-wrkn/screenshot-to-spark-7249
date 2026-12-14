import { z } from "zod";
import { addDays, betDurationProblem, betType, betTypeDuration } from "./bets-model";
import type { BetGoal, BetHardGoal, BetStep, BetType } from "./bets-model";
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
  hardGoals: z.array(z.object({ objetivo: z.string().max(3000) })),
  skills: z.array(z.object({ skill: skillKey, objetivo: z.string().max(3000) })),
  steps: z.array(z.object({ accion: z.string().max(3000), fecha: z.string().max(40), dia: z.number() })),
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
  steps: Array<BetStep>;
  agreements: string;
  start: string;
  duration: number;
  // Things the person loading the document has to check before sending.
  notes: Array<string>;
}

interface DraftScope {
  personName: string;
  today: string;
  // Skills of the person's level: a skill named in the document becomes a focus skill.
  applicable: ReadonlyArray<{ key: string; name: string }>;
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

function draftHardGoals(
  source: BetDocumentOutput["hardGoals"],
  notes: Array<string>,
): Array<BetHardGoal> {
  const listed = source
    .map((goal) => ({ objetivo: goal.objetivo.trim() }))
    .filter((goal) => goal.objetivo !== "");
  if (listed.length > 10) {
    notes.push("El documento trae más de 10 objetivos del rol: quedaron los primeros 10.");
  }
  return listed.slice(0, 10);
}

// A step keeps its exact date, or the day counted from the start; without either it is left
// undated for the person to complete.
function draftSteps(
  source: BetDocumentOutput["steps"],
  start: string,
  notes: Array<string>,
): Array<BetStep> {
  const steps = source
    .map((step): BetStep => {
      const dated = z.iso.date().safeParse(step.fecha.trim());
      const day = Math.round(step.dia);
      return {
        accion: step.accion.trim(),
        fecha: dated.success ? dated.data : day >= 0 && day <= 730 ? addDays(start, day) : "",
      };
    })
    .filter((step) => step.accion !== "")
    .slice(0, 40);
  if (steps.length === 0) {
    notes.push("No encontré un plan de acción en el documento: cargá los pasos con su fecha.");
  } else if (steps.some((step) => step.fecha === "")) {
    notes.push("Hay pasos del plan sin fecha clara en el documento: completá su fecha.");
  }
  return [
    ...steps.filter((step) => step.fecha !== "").toSorted((a, b) => a.fecha.localeCompare(b.fecha)),
    ...steps.filter((step) => step.fecha === ""),
  ];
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
    if (scope.applicable.some((skill) => skill.key === item.skill)) {
      goals.push({ skill: item.skill, objetivo });
    } else {
      skipped.push(scope.skillNames[item.skill] ?? item.skill);
    }
  }
  if (skipped.length > 0) {
    notes.push(
      `El documento menciona skills que no corresponden al nivel de ${scope.personName} (${skipped.join(", ")}): no entraron al plan.`,
    );
  }
  const hardGoals = draftHardGoals(output.hardGoals, notes);
  if (goals.length === 0 && hardGoals.length === 0) {
    notes.push("No encontré skills ni objetivos del rol en el documento: cargá al menos uno.");
  }
  const dated = z.iso.date().safeParse(step.fecha.trim());
      const day = Math.round(step.dia);
      return {
        accion: step.accion.trim(),
        fecha: dated.success ? dated.data : day >= 0 && day <= 730 ? addDays(start, day) : "",
      };
    })
    .filter((step) => step.accion !== "")
    .slice(0, 40);
  if (steps.length === 0) {
    notes.push("No encontré un plan de acción en el documento: cargá los pasos con su fecha.");
  } else if (steps.some((step) => step.fecha === "")) {
    notes.push("Hay pasos del plan sin fecha clara en el documento: completá su fecha.");
  }
  return [
    ...steps.filter((step) => step.fecha !== "").toSorted((a, b) => a.fecha.localeCompare(b.fecha)),
    ...steps.filter((step) => step.fecha === ""),
  ];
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
    if (scope.applicable.some((skill) => skill.key === item.skill)) {
      goals.push({ skill: item.skill, objetivo });
    } else {
      skipped.push(scope.skillNames[item.skill] ?? item.skill);
    }
  }
  if (skipped.length > 0) {
    notes.push(
      `El documento menciona skills que no corresponden al nivel de ${scope.personName} (${skipped.join(", ")}): no entraron al plan.`,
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
  const start = dated.success ? dated.data : scope.today;
  return {
    type: output.type,
    rationale: output.rationale.trim(),
    hardGoals,
    goals,
    steps: draftSteps(output.steps, start, notes),
    agreements: output.agreements.trim(),
    start,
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
