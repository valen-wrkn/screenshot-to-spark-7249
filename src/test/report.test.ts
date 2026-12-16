import { describe, expect, it } from "vitest";
import {
  archivedRatings,
  betReport,
  compareCycles,
  movementsFor,
  peopleMoving,
  ratingCount,
  teamReport,
} from "@/features/skills/report-model";
import type { ReportHistory } from "@/features/skills/report-model";
import { initialPeople } from "@/features/skills/seed";
import type { Person, Ratings } from "@/features/skills/model";

function base(): Person {
  const person = initialPeople[0];
  if (person === undefined) {
    throw new Error("Missing fixture");
  }
  return person;
}

const history: ReportHistory = {
  ratings: [
    { cycleId: "q3", personId: "a", skill: "e2e", rating: "BE" },
    { cycleId: "q3", personId: "a", skill: "la", rating: "ME" },
    { cycleId: "q3", personId: "b", skill: "e2e", rating: "ME" },
    { cycleId: "q3", personId: "b", skill: "la", rating: "EE" },
    { cycleId: "q3", personId: "c", skill: "e2e", rating: "ME" },
    { cycleId: "q2", personId: "a", skill: "e2e", rating: "EE" },
  ],
  shared: [],
};

const now = new Map<string, Ratings>([
  ["a", { e2e: "ME", la: "ME" }],
  ["b", { e2e: "BE", la: "EE", bfa: "ME" }],
  ["d", { e2e: "BE" }],
]);

describe("Reporting between cycles", () => {
  it("names who went from Below to Meets and from Meets to Below", () => {
    const comparison = compareCycles(archivedRatings(history, "q3"), now, ["a", "b", "c", "d"]);
    expect(movementsFor(comparison.movements, { from: "BE", to: "ME" })).toEqual([
      { personId: "a", skill: "e2e", from: "BE", to: "ME" },
    ]);
    expect(movementsFor(comparison.movements, { from: "ME", to: "BE" })).toEqual([
      { personId: "b", skill: "e2e", from: "ME", to: "BE" },
    ]);
    expect(peopleMoving(comparison.movements, true)).toBe(1);
    expect(peopleMoving(comparison.movements, false)).toBe(1);
  });
  it("compares only skills rated in both cycles and keeps other cycles apart", () => {
    const comparison = compareCycles(archivedRatings(history, "q3"), now, ["a", "b", "c", "d"]);
    // a: la unchanged, b: la unchanged; b's new bfa, c (no longer rated) and d (new) do not count.
    expect(comparison.unchanged).toBe(2);
    expect(comparison.compared).toBe(2);
    expect(comparison.movements).toHaveLength(2);
  });
  it("counts the ratings of the chosen people, for all skills or one", () => {
    expect(ratingCount(now, ["a", "b"])).toEqual({ BE: 1, ME: 3, EE: 1, total: 5 });
    expect(ratingCount(now, ["a", "b", "d"], "e2e")).toEqual({ BE: 2, ME: 1, EE: 0, total: 3 });
  });
  it("reports each leader only with their direct reports", () => {
    const leader: Person = { ...base(), id: "l", name: "Líder", role: "lider", leader: "" };
    const people: Array<Person> = [
      leader,
      { ...base(), id: "a", name: "A", leader: "Líder" },
      { ...base(), id: "b", name: "B", leader: "Líder" },
      { ...base(), id: "d", name: "D", leader: "Otra" },
    ];
    expect(
      teamReport([leader], people, now, archivedRatings(history, "q3"), new Set(["a", "d"])),
    ).toEqual([
      { leader, size: 2, evaluated: 2, withFocus: 1, improved: 1, declined: 1, shared: 1 },
    ]);
  });
});

function bet(
  status: "propuesto" | "seguimiento" | "cerrado" | "descartado",
  outcome: "superado" | "no_superado" | "cancelado" | null,
  type: "underperformance" | "crecimiento" | "contratacion" = "underperformance",
): Parameters<typeof betReport>[0][number] {
  return { status, outcome, type, start: "2026-01-01", closed: outcome === null ? null : "2026-03-02", reason: outcome === null ? null : "Motivo" };
}

describe("Bet reporting", () => {
  it("measures success over Bets closed with a result, leaving cancelled ones out", () => {
    const report = betReport([
      bet("cerrado", "superado"),
      bet("cerrado", "superado", "crecimiento"),
      bet("cerrado", "superado"),
      bet("cerrado", "no_superado"),
      bet("cerrado", "cancelado"),
      bet("seguimiento", null),
      bet("propuesto", null),
      bet("descartado", null),
    ]);
    expect(report.successRate).toBe(75);
    expect(report).toMatchObject({
      succeeded: 3, failed: 1, cancelled: 1, active: 1, proposed: 1, discarded: 1, averageDays: 60,
    });
    expect(report.byType.find((row) => row.type === "underperformance")).toEqual({
      type: "underperformance", opened: 5, succeeded: 2, failed: 1, successRate: 67,
    });
    expect(report.byType.find((row) => row.type === "crecimiento")?.successRate).toBe(100);
  });
  it("shows no success rate until a Bet closes with a result", () => {
    const report = betReport([bet("seguimiento", null), bet("cerrado", "cancelado")]);
    expect(report.successRate).toBeNull();
    expect(report.averageDays).toBeNull();
  });
});
