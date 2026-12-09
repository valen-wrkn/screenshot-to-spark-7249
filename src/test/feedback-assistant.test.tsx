import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FeedbackAssistant } from "@/features/skills/feedback-assistant";
import type { FeedbackSummary } from "@/features/skills/feedback-ai";

const transcript =
  "Líder: ¿Qué acordamos? Diego: Enviaré el plan el viernes y lo revisaremos el lunes.";
const summary: FeedbackSummary = {
  working: "Destrabaste la entrega con el equipo.",
  improvements: "Tenés que anticipar los riesgos.",
  decisions: "Sos el dueño del plan de lanzamiento.",
  nextStep: "Liderar la próxima planificación.",
  agreements: "Enviás el plan el viernes.",
};
afterEach(cleanup);

describe("Feedback review workflow", () => {
  it("requires consent and explicit acceptance of edited conclusions before touching the draft", async () => {
    const analyze = vi.fn<(text: string) => Promise<FeedbackSummary>>().mockResolvedValue(summary);
    const apply = vi.fn<(result: FeedbackSummary) => boolean>().mockReturnValue(true);
    render(
      <FeedbackAssistant personName="Diego" analyze={analyze} apply={apply} disabled={false} />,
    );
    fireEvent.change(screen.getByLabelText("Transcripción · Fathom u otra fuente"), {
      target: { value: transcript },
    });
    fireEvent.click(screen.getByRole("button", { name: "Generar resumen" }));
    expect(analyze).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Generar resumen" }));
    await waitFor(() => {
      expect(analyze).toHaveBeenCalledWith(transcript);
    });
    const working = await screen.findByLabelText("Lo que funciona");
    expect(apply).not.toHaveBeenCalled();
    fireEvent.change(working, { target: { value: "Fortaleza revisada por el líder." } });
    fireEvent.click(screen.getByRole("button", { name: "Agregar al registro" }));
    expect(apply).toHaveBeenCalledExactlyOnceWith({
      ...summary,
      working: "Fortaleza revisada por el líder.",
    });
  });
  it("keeps the transcript and leaves the draft unchanged when analysis fails", async () => {
    const analyze = vi
      .fn<(text: string) => Promise<FeedbackSummary>>()
      .mockRejectedValue(new Error("Servicio no disponible"));
    const apply = vi.fn<(result: FeedbackSummary) => boolean>().mockReturnValue(true);
    render(
      <FeedbackAssistant personName="Diego" analyze={analyze} apply={apply} disabled={false} />,
    );
    fireEvent.change(screen.getByLabelText("Transcripción · Fathom u otra fuente"), {
      target: { value: transcript },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Generar resumen" }));
    await waitFor(() => {
      expect(analyze).toHaveBeenCalledOnce();
    });
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Transcripción · Fathom u otra fuente")).toHaveValue(transcript);
    expect(apply).not.toHaveBeenCalled();
  });
});
