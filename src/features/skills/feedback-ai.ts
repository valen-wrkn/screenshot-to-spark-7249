import { z } from "zod";
import type { Conversation, Role } from "./model";

export const transcriptInput = z.object({
  viewerId: z.string().nullable(),
  personId: z.string().min(1),
  transcript: z.string().trim().min(20, "La transcripción es demasiado corta.").max(180_000),
  consent: z.literal(true),
});

export const feedbackSummarySchema = z.object({
  working: z.string().max(3000),
  improvements: z.string().max(3000),
  decisions: z.string().max(3000),
  nextStep: z.string().max(3000),
  agreements: z.string().max(5000),
});

export type FeedbackSummary = z.infer<typeof feedbackSummarySchema>;

export const feedbackSections: ReadonlyArray<{ key: keyof FeedbackSummary; label: string }> = [
  { key: "working", label: "Lo que funciona" },
  { key: "improvements", label: "Lo que hay que mejorar" },
  { key: "decisions", label: "Decisiones" },
  { key: "nextStep", label: "Próximo paso de desarrollo" },
  { key: "agreements", label: "Acuerdos" },
];

export const feedbackOutputSchema = feedbackSummarySchema.extend({ mentioned: z.boolean() });

export type FeedbackOutput = z.infer<typeof feedbackOutputSchema>;

export function summaryForPerson(output: FeedbackOutput, personName: string): FeedbackSummary {
  if (!output.mentioned) {
    throw new Error(
      `La transcripción no habla de ${personName}. Revisá que sea la conversación correcta.`,
    );
  }
  return feedbackSummarySchema.parse(output);
}

type ConversationText = Pick<Conversation, "notes" | "agreements">;

interface FeedbackAnalysisScope {
  permission: boolean;
  role: Role | null;
  effectiveId: string | null;
  targetId: string;
  active: boolean;
}

export function canAnalyzeFeedback(scope: FeedbackAnalysisScope): boolean {
  return (
    scope.permission &&
    (scope.role === "superadmin" || scope.role === "lider") &&
    scope.effectiveId !== null &&
    scope.effectiveId !== scope.targetId &&
    scope.active
  );
}

export function summaryToConversation(summary: FeedbackSummary): ConversationText {
  return {
    notes: `Lo que funciona\n${summary.working}\n\nLo que hay que mejorar\n${summary.improvements}\n\nDecisiones\n${summary.decisions}`,
    agreements: `Próximo paso de desarrollo\n${summary.nextStep}\n\nAcuerdos\n${summary.agreements}`,
  };
}

export function appendFeedbackSummary(
  notes: string,
  agreements: string,
  summary: FeedbackSummary,
): ConversationText {
  const generated = summaryToConversation(summary);
  return {
    notes: [notes.trim(), generated.notes].filter((value) => value !== "").join("\n\n"),
    agreements: [agreements.trim(), generated.agreements]
      .filter((value) => value !== "")
      .join("\n\n"),
  };
}

export interface ConversationSection {
  title: string;
  lines: Array<string>;
}

const emptySection = "no surgió en la conversación.";

function sectionsOf(text: string, fallback: string): Array<ConversationSection> {
  const labels = new Map(feedbackSections.map((section) => [section.label.toLowerCase(), section]));
  const sections: Array<ConversationSection> = [{ title: fallback, lines: [] }];
  for (const raw of text.split("\n")) {
    const line = raw.trim().replace(/^[-•]\s+/u, "");
    const heading = labels.get(line.replace(/:$/u, "").toLowerCase());
    if (heading !== undefined) {
      sections.push({ title: heading.label, lines: [] });
    } else if (line !== "" && line.toLowerCase() !== emptySection) {
      sections.at(-1)?.lines.push(line);
    }
  }
  return sections.filter((section) => section.lines.length > 0);
}

// What the evaluated person receives, on screen and by Slack: the saved conversation split by
// its headings, without empty sections.
export function conversationSections(
  notes: string,
  agreements: string,
): Array<ConversationSection> {
  return [
    ...sectionsOf(notes, "Lo que conversamos"),
    ...sectionsOf(agreements, "Acuerdos y próximos pasos"),
  ];
}

export function transcriptFileError(name: string, size: number): string | null {
  if (!/\.(txt|md|vtt|srt)$/iu.test(name)) {
    return "Adjuntá una transcripción en formato TXT, MD, VTT o SRT, no un audio ni un video.";
  }
  if (size > 750_000) {
    return "El archivo supera los 750 KB. Pegá un fragmento de la conversación.";
  }
  return null;
}
