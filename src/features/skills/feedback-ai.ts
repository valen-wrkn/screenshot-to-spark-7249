import { z } from "zod";
import type { Conversation, Role } from "./model";

export const transcriptInput = z.object({
  viewerId: z.string().nullable(),
  personId: z.string().min(1),
  transcript: z.string().trim().min(20, "La transcripción es demasiado corta.").max(180_000),
  consent: z.literal(true),
});

export const feedbackSummarySchema = z.object({
  conclusions: z.string().max(3000),
  highlights: z.string().max(3000),
  agreements: z.string().max(8000),
});

export type FeedbackSummary = z.infer<typeof feedbackSummarySchema>;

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
    notes: `Conclusiones\n${summary.conclusions}\n\nHighlights\n${summary.highlights}`,
    agreements: summary.agreements,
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

export function transcriptFileError(name: string, size: number): string | null {
  if (!/\.(txt|md|vtt|srt)$/iu.test(name)) {
    return "Adjuntá una transcripción en formato TXT, MD, VTT o SRT, no un audio ni un video.";
  }
  if (size > 750_000) {
    return "El archivo supera los 750 KB. Pegá un fragmento de la conversación.";
  }
  return null;
}
