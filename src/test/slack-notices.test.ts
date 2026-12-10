import { describe, expect, it } from "vitest";
import {
  deliveryNote,
  feedbackMessage,
  feedbackRecipients,
  proposalMessage,
  proposalRecipients,
} from "@/features/skills/slack";

const ana = { id: "1", name: "Ana", email: "ana@example.com" };
const bruno = { id: "2", name: "Bruno", email: "bruno@example.com" };
const carla = { id: "3", name: "Carla", email: "carla@example.com" };

describe("Slack notices", () => {
  it("the shared feedback reaches the collaborator and their leader", () => {
    expect(feedbackRecipients(carla, bruno)).toEqual([carla, bruno]);
    expect(feedbackRecipients(carla, null)).toEqual([carla]);
  });
  it("a Bet proposal reaches People but never the evaluated person", () => {
    expect(proposalRecipients([ana, bruno], "2")).toEqual([ana]);
    expect(proposalRecipients([ana, bruno], "3")).toEqual([ana, bruno]);
  });
  it("the proposal notice carries no plan or reasons, only who and what type", () => {
    const text = proposalMessage({
      leader: "Bruno",
      person: "Carla",
      type: "Crecimiento",
      url: "https://example.com/bets/1",
    });
    expect(text).toContain("Bruno propuso un Bet de crecimiento para Carla.");
    expect(text).toContain("<https://example.com/bets/1|");
  });
  it("the feedback message carries ratings, notes and agreements", () => {
    const text = feedbackMessage({
      name: "Carla",
      date: "2026-12-01",
      ratings: [{ skill: "Learning Agility", rating: "ME" }],
      notes: "**Decisión:** foco en <ownership>",
      agreements: "Revisar en marzo",
      url: "https://example.com/mi-evaluacion",
    });
    expect(text).toContain("*People Review · Carla*");
    expect(text).toContain("• *Learning Agility:* Meets expectations");
    expect(text).toContain("*Decisión:* foco en &lt;ownership&gt;");
    expect(text).toContain("*Acuerdos y próximos pasos*\nRevisar en marzo");
  });
  it("tells the sender who could not be reached", () => {
    expect(
      deliveryNote([
        { name: "Carla", delivered: false },
        { name: "Bruno", delivered: true },
      ]),
    ).toBe(
      "Aviso por Slack enviado a Bruno. No se pudo avisar por Slack a Carla: avisale por tu cuenta.",
    );
  });
});
