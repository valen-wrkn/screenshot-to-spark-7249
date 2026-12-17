import { describe, expect, it } from "vitest";
import { bulkFileLimit, bulkRowProblem, matchBetPerson } from "@/features/skills/bet-bulk";
import {
  betAction,
  canDecideProposal,
  canReadBet,
  canWithdrawProposal,
  hasOpenBet,
  upcomingChecks,
} from "@/features/skills/bets-model";
import { canEditPerson } from "@/features/skills/model";
import { initialPeople } from "@/features/skills/seed";
import { reviewInbox } from "@/features/skills/inbox-model";
import type { Bet } from "@/features/skills/bets-model";
import type { Person } from "@/features/skills/model";

function admin(): Person {
  const result = initialPeople.find((person) => person.admin);
  if (result === undefined) {
    throw new Error("Missing admin fixture");
  }
  return result;
}
function draft(personId = "member"): Bet {
  return {
    id: "a6000000-0000-4000-8000-000000000006",
    personId,
    contacts: { leader: admin(), people: admin() },
    type: "underperformance",
    hardGoals: [],
    start: "2026-12-15",
    duration: 90,
    decision: "2027-03-15",
    leaderId: "leader",
    peopleId: "people",
    goals: [],
    initial: {},
    plan: "",
    steps: [{ fecha: "2027-01-15", accion: "Check" }],
    checkins: [],
    agreements: "",
    status: "borrador",
    rationale: "",
    proposedBy: "people",
    outcome: null,
    reason: null,
    closed: null,
    version: 1,
    updated: "",
    events: [],
    audit: [],
  };
}

describe("Bulk Bet document drafts", () => {
  it("matches the person in the document heading ahead of its leader", () => {
    expect(
      matchBetPerson("BET · Álex Medina, Finanzas\nLíder: Ana Duarte", "bet.docx", [
        { id: "leader", name: "Ana Duarte" },
        { id: "member", name: "Alex Medina" },
      ]),
    ).toBe("member");
  });
  it("does not guess when the name is missing or ambiguous", () => {
    const people = [
      { id: "a", name: "Alex Medina" },
      { id: "b", name: "Alex Pablo Medina" },
    ];
    expect(matchBetPerson("Objetivos sin nombre", "bet.docx", people)).toBe("");
    expect(matchBetPerson("Alex por completar Medina", "bet.docx", people)).toBe("");
  });
  it("requires a person and avoids repeated assignments and existing Bets", () => {
    expect(bulkRowProblem("", [], [])).not.toBe("");
    expect(bulkRowProblem("member", ["member"], [])).not.toBe("");
    expect(bulkRowProblem("member", [], [draft()])).not.toBe("");
    expect(bulkRowProblem("member", [], [{ ...draft(), status: "propuesto" }])).not.toBe("");
    expect(bulkRowProblem("member", [], [{ ...draft(), status: "seguimiento" }])).not.toBe("");
    expect(bulkRowProblem("member", [], [{ ...draft(), status: "cerrado" }])).toBe("");
    expect(bulkFileLimit).toBeGreaterThanOrEqual(15);
  });
  it("saves incomplete drafts but requires complete plans and dated steps to start", () => {
    const value = {
      kind: "draft",
      personId: "member",
      type: "crecimiento",
      duration: 90,
      start: "2026-12-15",
      goals: [],
      hardGoals: [],
      steps: [{ fecha: "", accion: "Por completar" }],
      checkins: ["2027-01-15", "2027-02-15"],
      agreements: "",
      plan: "",
      rationale: "",
    };
    expect(betAction.safeParse(value).success).toBe(true);
    expect(
      betAction.safeParse({
        ...value,
        kind: "confirm",
        betId: draft().id,
        leaderId: "leader",
        peopleId: "people",
      }).success,
    ).toBe(false);
    expect(betAction.safeParse({ ...value, betId: draft().id }).success).toBe(false);
    expect(betAction.safeParse({ ...value, personId: undefined, betId: draft().id }).success).toBe(
      true,
    );
  });
  it("does not start check-ins or allow a second Bet while a draft exists", () => {
    expect(upcomingChecks(draft(), "2026-12-15")).toEqual([]);
    expect(hasOpenBet("member", [draft()])).toBe(true);
  });
});

describe("People admin and global read-only viewers", () => {
  it("keeps global Bet reads but prevents global viewers from deciding or editing", () => {
    const viewer = { ...admin(), admin: false };
    const member = { ...viewer, id: "member" };
    expect(canReadBet(viewer, viewer.id, member, [], [])).toBe(true);
    expect(canDecideProposal(viewer, draft())).toBe(false);
    expect(canDecideProposal(viewer, { ...draft(), status: "propuesto" })).toBe(false);
    expect(canWithdrawProposal(viewer, draft())).toBe(false);
    expect(canEditPerson(viewer)).toBe(false);
    expect(reviewInbox(viewer, [member], [{ status: "propuesto" }], true)).toEqual({
      proposals: 0,
      calibrations: 0,
      total: 0,
    });
  });
  it("lets only People start and discard a draft while leaders retain evaluation editing", () => {
    expect(canDecideProposal(admin(), draft())).toBe(true);
    expect(canWithdrawProposal(admin(), draft())).toBe(true);
    expect(canEditPerson(admin())).toBe(true);
    const leader: Person = { ...admin(), admin: false, role: "lider" };
    expect(canDecideProposal(leader, draft())).toBe(false);
    expect(canWithdrawProposal(leader, draft())).toBe(false);
    expect(canEditPerson(leader)).toBe(true);
  });
});
