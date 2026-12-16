import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import {
  betDocumentFileError,
  canImportBet,
  draftFromDocument,
} from "@/features/skills/bet-import";
import type { BetDocumentOutput } from "@/features/skills/bet-import";
import { docxText } from "@/features/skills/docx-text";
import { betSchedule, checkinsProblem, planProblem } from "@/features/skills/bets-model";

const scope = {
  personName: "Prueba Finance",
  today: "2026-12-11",
  applicable: [{ key: "e2e", name: "End to end" }],
  skillNames: { e2e: "End to end", la: "Learning agility" },
};

const output: BetDocumentOutput = {
  mentioned: true,
  type: "underperformance",
  rationale: "No llegó al cierre mensual dos veces.",
  hardGoals: [
    { objetivo: "Cerrar el mes en 5 días hábiles" },
    { objetivo: "Cero errores en conciliaciones" },
  ],
  skills: [
    { skill: "e2e", objetivo: "Cierra sus entregas sin seguimiento." },
    { skill: "la", objetivo: "Pide feedback cada semana." },
  ],
  steps: [{ accion: "Revisión semanal con su líder.", fecha: "2026-11-16", dia: -1 }],
  agreements: "",
  checkins: [],
  start: "2026-11-02",
  end: "",
  duration: 90,
  pending: [],
};

describe("Bet document import", () => {
  it("fills a draft that already satisfies the Bet plan rules", () => {
    const draft = draftFromDocument(output, scope);
    expect(draft.start).toBe("2026-11-02");
    expect(draft.duration).toBe(90);
    expect(draft.hardGoals).toEqual(output.hardGoals);
    expect(planProblem(draft.goals, draft.hardGoals, draft.steps)).toBe("");
  });
  it("keeps only skills applicable to the person and says which were left out", () => {
    const draft = draftFromDocument(output, scope);
    expect(draft.goals).toEqual([
      { skill: "e2e", objetivo: "Cierra sus entregas sin seguimiento." },
    ]);
    expect(draft.notes.some((note) => note.includes("Learning agility"))).toBe(true);
  });
  it("refuses a document that is about someone else", () => {
    expect(() => draftFromDocument({ ...output, mentioned: false }, scope)).toThrow(
      "no parece ser el Bet de Prueba Finance",
    );
  });
  it("imports role goals without weights, without inventing any", () => {
    const draft = draftFromDocument(output, scope);
    expect(draft.hardGoals).toEqual(output.hardGoals);
    expect(draft.notes.some((note) => note.includes("peso"))).toBe(false);
  });
  it("imports a skill even without a prior leader rating", () => {
    const draft = draftFromDocument(output, {
      ...scope,
      applicable: [
        { key: "e2e", name: "End to end" },
        { key: "la", name: "Learning agility" },
      ],
    });
    expect(draft.goals).toEqual(output.skills);
  });
  it("resolves relative check dates from the start without inventing missing dates", () => {
    const draft = draftFromDocument(
      {
        ...output,
        steps: [
          { accion: "Revisar cierre", fecha: "", dia: 14 },
          { accion: "Mentoría", fecha: "", dia: -1 },
          { accion: "Decisión", fecha: "2027-01-31", dia: -1 },
        ],
      },
      scope,
    );
    expect(draft.steps).toEqual([
      { accion: "Revisar cierre", fecha: "2026-11-16" },
      { accion: "Decisión", fecha: "2027-01-31" },
      { accion: "Mentoría", fecha: "" },
    ]);
    expect(planProblem(draft.goals, draft.hardGoals, draft.steps)).not.toBe("");
    expect(draft.notes.some((note) => note.includes("sin fecha"))).toBe(true);
  });
  it("keeps underperformance and growth at 90 days and uses today without a clear start", () => {
    const long = draftFromDocument({ ...output, duration: 120, start: "marzo" }, scope);
    expect(long.duration).toBe(90);
    expect(long.start).toBe("2026-12-11");
    expect(long.notes.length).toBeGreaterThanOrEqual(2);
    expect(draftFromDocument({ ...output, type: "crecimiento", duration: 0 }, scope).duration).toBe(
      90,
    );
    expect(
      draftFromDocument({ ...output, type: "contratacion", duration: 180 }, scope).duration,
    ).toBe(180);
  });
  it("counts the start back from the closing date when the document gives only the closing", () => {
    const draft = draftFromDocument(
      {
        ...output,
        type: "contratacion",
        start: "",
        end: "2027-03-15",
        duration: 0,
        steps: [
          { accion: "Presentación", fecha: "2026-12-09", dia: -1 },
          { accion: "Check-in 2", fecha: "2027-01-15", dia: -1 },
        ],
      },
      scope,
    );
    expect(draft.start).toBe("2026-12-15");
    expect(draft.duration).toBe(90);
    expect(draft.notes.some((note) => note.includes("2027-03-15"))).toBe(true);
    expect(draft.notes.some((note) => note.includes("anteriores a la fecha de inicio"))).toBe(true);
  });
  it("uses the check-in dates the document already has instead of the automatic schedule", () => {
    const draft = draftFromDocument(
      {
        ...output,
        type: "contratacion",
        start: "",
        end: "2027-03-15",
        duration: 0,
        checkins: ["2027-02-15", "2026-12-15", "2027-01-15", "2027-01-15", "15 de marzo"],
      },
      scope,
    );
    expect(draft.checkins).toEqual(["2026-12-15", "2027-01-15", "2027-02-15"]);
    expect(checkinsProblem(draft.checkins, draft.start, draft.duration)).toBe("");
    expect(
      betSchedule(draft.start, draft.duration, draft.checkins).map((item) => item.date),
    ).toEqual(["2026-12-15", "2027-01-15", "2027-02-15", "2027-03-15"]);
  });
  it("falls back to the automatic schedule when the document has no check-in dates", () => {
    const draft = draftFromDocument(output, scope);
    expect(draft.checkins).toEqual([]);
    expect(draft.notes.some((note) => note.includes("cada dos semanas"))).toBe(true);
    expect(betSchedule(draft.start, draft.duration, draft.checkins)).toHaveLength(8);
  });
  it("leaves out document check-ins that fall outside the Bet and says so", () => {
    const draft = draftFromDocument(
      { ...output, checkins: ["2026-10-15", "2026-12-15", "2027-01-31"] },
      scope,
    );
    expect(draft.checkins).toEqual(["2026-12-15"]);
    expect(draft.notes.some((note) => note.includes("fuera del período"))).toBe(true);
  });
  it("takes the duration from the start and closing dates of the document", () => {
    const draft = draftFromDocument(
      { ...output, start: "2026-12-15", end: "2027-02-13", duration: 0 },
      scope,
    );
    expect(draft.start).toBe("2026-12-15");
    expect(draft.duration).toBe(60);
  });
  it("tells the reviewer what the document leaves undefined instead of filling it in", () => {
    const draft = draftFromDocument(
      { ...output, pending: ["Umbral del objetivo 1", " ", "Meta de adopción"] },
      scope,
    );
    expect(draft.notes).toContain(
      "El documento deja por definir: Umbral del objetivo 1 · Meta de adopción",
    );
    expect(draft.hardGoals).toEqual(output.hardGoals);
  });
  it("lets only People and leaders with talent access load a document, never the evaluated person", () => {
    const base = { talent: true, effectiveId: "18", targetId: "49", active: true };
    expect(canImportBet({ ...base, role: "lider" })).toBe(true);
    expect(canImportBet({ ...base, role: "superadmin" })).toBe(true);
    expect(canImportBet({ ...base, role: "colaborador" })).toBe(false);
    expect(canImportBet({ ...base, role: "lider", talent: false })).toBe(false);
    expect(canImportBet({ ...base, role: "superadmin", effectiveId: "49" })).toBe(false);
    expect(canImportBet({ ...base, role: "lider", active: false })).toBe(false);
  });
  it("accepts Word and text files only", () => {
    expect(betDocumentFileError("bet.docx", 1000)).toBeNull();
    expect(betDocumentFileError("bet.pdf", 1000)).not.toBeNull();
    expect(betDocumentFileError("bet.docx", 6_000_000)).not.toBeNull();
  });
  it("reads paragraphs and table cells out of a Word file", () => {
    const xml =
      "<w:document><w:body><w:p><w:r><w:t>Objetivos Q1 &amp; Q2</w:t></w:r></w:p>" +
      "<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cierre</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>60%</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>";
    const text = docxText(zipSync({ "word/document.xml": strToU8(xml) }));
    expect(text).toContain("Objetivos Q1 & Q2");
    expect(text).toContain("Cierre");
    expect(text).toContain("60%");
    expect(() => docxText(zipSync({ "other.xml": strToU8("x") }))).toThrow("Word válido");
  });
});
