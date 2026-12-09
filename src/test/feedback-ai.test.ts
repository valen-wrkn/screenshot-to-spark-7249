import { describe, expect, it } from "vitest";
import {
  appendFeedbackSummary,
  feedbackSummarySchema,
  summaryForPerson,
  summaryToConversation,
  transcriptFileError,
  transcriptInput,
} from "@/features/skills/feedback-ai";

const summary = {
  working: "Destrabaste la entrega con el equipo.",
  improvements: "Tenés que afilar tu business mindset.",
  decisions: "Sos la dueña del plan de lanzamiento.",
  nextStep: "Liderar la próxima planificación.",
  agreements: "Enviás el plan el viernes.",
};

describe("Feedback AI", () => {
  it("keeps what works, improvements and decisions in notes, and next step and agreements together", () => {
    expect(summaryToConversation(summary)).toEqual({
      notes:
        "Lo que funciona\nDestrabaste la entrega con el equipo.\n\nLo que hay que mejorar\nTenés que afilar tu business mindset.\n\nDecisiones\nSos la dueña del plan de lanzamiento.",
      agreements:
        "Próximo paso de desarrollo\nLiderar la próxima planificación.\n\nAcuerdos\nEnviás el plan el viernes.",
    });
  });
  it("returns no summary when the transcript does not talk about the person of the conversation", () => {
    expect(summaryForPerson({ ...summary, mentioned: true }, "Carla")).toEqual(summary);
    expect(() => summaryForPerson({ ...summary, mentioned: false }, "Carla")).toThrow(
      "La transcripción no habla de Carla",
    );
  });
  it("preserves existing manual notes and agreements when adding a summary", () => {
    const merged = appendFeedbackSummary("Nota manual", "Seguimiento mensual", summary);
    expect(merged.notes).toBe(`Nota manual\n\n${summaryToConversation(summary).notes}`);
    expect(merged.agreements).toBe(
      `Seguimiento mensual\n\n${summaryToConversation(summary).agreements}`,
    );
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
      feedbackSummarySchema.safeParse({ working: "Resumen", improvements: "Entrega" }).success,
    ).toBe(false);
  });
});
