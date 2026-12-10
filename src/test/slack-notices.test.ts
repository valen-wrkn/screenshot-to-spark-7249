import { describe, expect, it } from "vitest";
import {
  deliveryNote,
  feedbackMessage,
  feedbackRecipients,
  proposalMessage,
  proposalRecipients,
  receivesBetNotices,
  slackAddress,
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
    expect(proposalRecipients([ana, bruno], "2", ana.email)).toEqual([ana]);
    expect(proposalRecipients([ana, bruno], "1", ana.email)).toEqual([]);
  });
  it("notifies only the configured People recipient, not the other two superadmins", () => {
    expect(proposalRecipients([ana, bruno, carla], "4", ana.email)).toEqual([ana]);
    expect(receivesBetNotices(bruno.email, ana.email)).toBe(false);
    expect(receivesBetNotices(carla.email, ana.email)).toBe(false);
    expect(receivesBetNotices(ana.email, ana.email)).toBe(true);
  });
  it("never falls back to notifying all People when configuration is missing", () => {
    expect(proposalRecipients([ana, bruno, carla], "4", "")).toEqual([]);
    expect(receivesBetNotices(ana.email, "")).toBe(false);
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

  it("redirects only the configured test person to a real Slack account", () => {
    const aliases = "prueba@example.com=ana@example.com";
    expect(slackAddress("Prueba@example.com", aliases)).toBe("ana@example.com");
    expect(slackAddress(bruno.email, aliases)).toBe(bruno.email);
    expect(slackAddress(bruno.email, "")).toBe(bruno.email);
    expect(slackAddress("prueba@example.com", "prueba@example.com=")).toBe("prueba@example.com");
  });
});
