import { describe, expect, it } from "vitest";
import {
  appendFeedbackSummary,
  feedbackSummarySchema,
  summaryToConversation,
  transcriptFileError,
  transcriptInput,
} from "@/features/skills/feedback-ai";

const summary = {
  conclusions: "Se alinearon las expectativas del proyecto.",
  highlights: "Diego destrabó la entrega con el equipo.",
  agreements: "Diego enviará el plan el viernes.",
};

describe("Feedback AI", () => {
  it("keeps conclusions, highlights and agreements in the conversation fields", () => {
    expect(summaryToConversation(summary)).toEqual({
      notes:
        "Conclusiones\nSe alinearon las expectativas del proyecto.\n\nHighlights\nDiego destrabó la entrega con el equipo.",
      agreements: "Diego enviará el plan el viernes.",
    });
  });
  it("preserves existing manual notes and agreements when adding a summary", () => {
    const merged = appendFeedbackSummary("Nota manual", "Seguimiento mensual", summary);
    expect(merged.notes).toBe(`Nota manual\n\n${summaryToConversation(summary).notes}`);
    expect(merged.agreements).toBe("Seguimiento mensual\n\nDiego enviará el plan el viernes.");
  });
  it("requires explicit authorization before sending a transcript to AI", () => {
    const input = {
      viewerId: null,
      personId: "11",
      transcript: "Diego: Voy a enviar el plan el viernes.",
    };
    expect(transcriptInput.safeParse({ ...input, consent: true }).success).toBe(true);
    expect(transcriptInput.safeParse({ ...input, consent: false }).success).toBe(false);
    expect(transcriptInput.safeParse(input).success).toBe(false);
  });
  it("accepts exported Fathom text and subtitle transcripts, not recordings", () => {
    expect(transcriptFileError("fathom.txt", 200)).toBeNull();
    expect(transcriptFileError("meeting.vtt", 200)).toBeNull();
    expect(transcriptFileError("meeting.srt", 200)).toBeNull();
    expect(transcriptFileError("meeting.mp4", 200)).not.toBeNull();
  });
  it("rejects incomplete AI summaries instead of silently losing agreements", () => {
    expect(feedbackSummarySchema.safeParse(summary).success).toBe(true);
    expect(
      feedbackSummarySchema.safeParse({ conclusions: "Resumen", highlights: "Entrega" }).success,
    ).toBe(false);
  });
});
