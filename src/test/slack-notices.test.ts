import { describe, expect, it } from "vitest";
import {
  calibrationMessage,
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
  it("the feedback message names focus skills and never carries ratings", () => {
    const text = feedbackMessage({
      name: "Carla",
      date: "2026-12-01",
      leader: "Bruno",
      focus: ["Learning Agility"],
      notes:
        "Lo que funciona\nDestrabaste la entrega con el equipo.\n\nLo que hay que mejorar\nNo surgió en la conversación.\n\nDecisiones\n**Decisión:** foco en <ownership>\nSos la dueña del plan.",
      agreements: "Revisar en marzo",
      url: "https://example.com/mi-evaluacion",
    });
    expect(text).toContain("*People Review · Carla*");
    expect(text).toContain("con Bruno");
    expect(text).toContain("*Skill foco a trabajar*\n• Learning Agility");
    expect(text).toContain("*Lo que funciona*\nDestrabaste la entrega con el equipo.");
    expect(text).toContain(
      "*Decisiones*\n• *Decisión:* foco en &lt;ownership&gt;\n• Sos la dueña del plan.",
    );
    expect(text).toContain("*Acuerdos y próximos pasos*\nRevisar en marzo");
    expect(text).not.toContain("Lo que hay que mejorar");
    expect(text).not.toMatch(/expectations|Below|Meets|Exceeds/iu);
  });
  it("two or more focus skills are announced in plural, and none leaves the block out", () => {
    const base = {
      name: "Carla",
      date: "2026-12-01",
      leader: "",
      notes: "Nota",
      agreements: "",
      url: "u",
    };
    expect(feedbackMessage({ ...base, focus: ["A", "B"] })).toContain(
      "*Skills foco a trabajar*\n• A\n• B",
    );
    expect(feedbackMessage({ ...base, focus: [] })).not.toContain("foco a trabajar");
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
  it("the calibration notice tells the leader what to do and carries no ratings", () => {
    const text = calibrationMessage({ person: "Prueba Finance", url: "https://app/personas/49" });
    expect(text).toContain("Evaluación calibrada · Prueba Finance");
    expect(text).toContain("Guardá la versión final");
    expect(text).toContain("conversación 1:1");
    expect(text).not.toMatch(/below|meets|exceeds|\bBE\b|\bME\b|\bEE\b/iu);
  });
});
