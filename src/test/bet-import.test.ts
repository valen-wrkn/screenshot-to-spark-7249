import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import {
  betDocumentFileError,
  canImportBet,
  draftFromDocument,
} from "@/features/skills/bet-import";
import type { BetDocumentOutput } from "@/features/skills/bet-import";
import { docxText } from "@/features/skills/docx-text";
import { planProblem } from "@/features/skills/bets-model";

const scope = {
  personName: "Prueba Finance",
  today: "2026-12-11",
  rated: [{ key: "e2e", name: "End to end" }],
  skillNames: { e2e: "End to end", la: "Learning agility" },
};

const output: BetDocumentOutput = {
  mentioned: true,
  type: "underperformance",
  rationale: "No llegó al cierre mensual dos veces.",
  hardGoals: [
    { objetivo: "Cerrar el mes en 5 días hábiles", peso: 60 },
    { objetivo: "Cero errores en conciliaciones", peso: 40 },
  ],
  skills: [
    { skill: "e2e", objetivo: "Cierra sus entregas sin seguimiento." },
    { skill: "la", objetivo: "Pide feedback cada semana." },
  ],
  plan: "Revisión semanal con su líder.",
  agreements: "",
  start: "2026-11-02",
  duration: 90,
};

describe("Bet document import", () => {
  it("fills a draft that already satisfies the Bet plan rules", () => {
    const draft = draftFromDocument(output, scope);
    expect(draft.start).toBe("2026-11-02");
    expect(draft.duration).toBe(90);
    expect(draft.hardGoals).toEqual(output.hardGoals);
    expect(planProblem(draft.type, draft.goals, draft.hardGoals)).toBe("");
  });
  it("keeps only skills the leader already rated and says which were left out", () => {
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
  it("splits weights evenly to 100 when the document has none", () => {
    const draft = draftFromDocument(
      {
        ...output,
        hardGoals: [
          { objetivo: "A", peso: 0 },
          { objetivo: "B", peso: 0 },
          { objetivo: "C", peso: 0 },
        ],
      },
      scope,
    );
    expect(draft.hardGoals.map((goal) => goal.peso)).toEqual([34, 33, 33]);
  });
  it("warns instead of silently fixing weights that do not add up to 100", () => {
    const draft = draftFromDocument(
      {
        ...output,
        hardGoals: [
          { objetivo: "A", peso: 50 },
          { objetivo: "B", peso: 30 },
        ],
      },
      scope,
    );
    expect(draft.hardGoals.map((goal) => goal.peso)).toEqual([50, 30]);
    expect(draft.notes.some((note) => note.includes("no suman 100"))).toBe(true);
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
