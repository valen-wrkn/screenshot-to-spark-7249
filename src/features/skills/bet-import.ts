import { z } from "zod";
import { addDays, betDurationProblem, betType, betTypeDuration, elapsedDays } from "./bets-model";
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
  steps: z.array(
    z.object({ accion: z.string().max(3000), fecha: z.string().max(40), dia: z.number() }),
  ),
  agreements: z.string().max(10_000),
  // Check-in dates the document already sets (its Ficha): they replace the automatic schedule.
  checkins: z.array(z.string().max(40)),
  start: z.string().max(40),
  // Closing date of the document; with it the start or the duration can be worked out.
  end: z.string().max(40),
  duration: z.number(),
  // What the document itself leaves "por definir".
  pending: z.array(z.string().max(400)),
});

export type BetDocumentOutput = z.infer<typeof betDocumentOutput>;

export interface BetDraft {
  type: BetType;
  rationale: string;
  hardGoals: Array<BetHardGoal>;
  goals: Array<BetGoal>;
  steps: Array<BetStep>;
  checkins: Array<string>;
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

// The document's own check-in dates are used as they are; only the ones that fall outside the
// Bet are left out, and the reviewer is told. Without any, the automatic schedule applies.
function draftCheckins(
  source: ReadonlyArray<string>,
  start: string,
  duration: number,
  notes: Array<string>,
): Array<string> {
  const dates = [
    ...new Set(
      source.flatMap((item) => {
        const parsed = z.iso.date().safeParse(item.trim());
        return parsed.success ? [parsed.data] : [];
      }),
    ),
  ].toSorted();
  const inside = dates.filter((date) => date >= start && date < addDays(start, duration));
  if (inside.length < dates.length) {
    notes.push(
      "Hay check-ins del documento fuera del período del Bet (antes del inicio o desde la fecha de decisión): no entraron. Revisá inicio y duración.",
    );
  }
  if (inside.length === 0) {
    notes.push(
      "El documento no trae fechas de check-in: la plataforma los agenda cada dos semanas. Podés cargar las tuyas.",
    );
  }
  return inside.slice(0, 24);
}

interface DraftPeriod {
  start: string;
  duration: number;
}

// Bet documents usually give the closing date and no start. With both dates the duration is
// their distance; with only the closing date the start is counted back from it.
function draftPeriod(output: BetDocumentOutput, today: string, notes: Array<string>): DraftPeriod {
  const start = z.iso.date().safeParse(output.start.trim());
  const end = z.iso.date().safeParse(output.end.trim());
  if (start.success) {
    return {
      start: start.data,
      duration:
        end.success && end.data > start.data
          ? elapsedDays(start.data, end.data)
          : output.duration,
    };
  }
  if (end.success) {
    const stated = Math.round(output.duration);
    const length = stated >= 1 && stated <= 730 ? stated : betTypeDuration[output.type];
    notes.push(
      `El documento da el cierre (${end.data}) pero no el inicio: quedó ${length} días antes. Revisá la fecha de inicio.`,
    );
    return { start: addDays(end.data, -length), duration: length };
  }
  notes.push("El documento no trae una fecha de inicio clara: quedó la de hoy.");
  return { start: today, duration: output.duration };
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
    notes.push("No encontré skills ni objetivos del rol: cargá al menos uno.");
  }
  const period = draftPeriod(output, scope.today, notes);
  const duration = draftDuration(output.type, period.duration, notes);
  const steps = draftSteps(output.steps, period.start, notes);
  if (steps.some((step) => step.fecha !== "" && step.fecha < period.start)) {
    notes.push(
      "Hay pasos del plan anteriores a la fecha de inicio: revisá si el Bet empezó antes.",
    );
  }
  const checkins = draftCheckins(output.checkins, period.start, duration, notes);
  const pending = output.pending
    .map((item) => item.trim())
    .filter((item) => item !== "")
    .slice(0, 8);
  if (pending.length > 0) {
    notes.push(`El documento deja por definir: ${pending.join(" · ")}`);
  }
  return {
    type: output.type,
    rationale: output.rationale.trim(),
    hardGoals,
    goals,
    steps,
    checkins,
    agreements: output.agreements.trim(),
    start: period.start,
    duration,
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
