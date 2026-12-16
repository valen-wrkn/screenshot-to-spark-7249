import { describe, expect, it } from "vitest";
import {
  addDays,
  betAction,
  betDurationProblem,
  betTypeDuration,
  betSchedule,
  calendarForBet,
  canDecideProposal,
  canProposeBet,
  canReadBet,
  canWithdrawProposal,
  checkinsProblem,
  currentBetRatings,
  isDueDecision,
  isOverdue,
  pendingEvents,
  planProblem,
  upcomingChecks,
  betSkillLabel,
  suggestOutcome,
} from "@/features/skills/bets-model";
import type { Bet, BetEvent, BetGoal } from "@/features/skills/bets-model";
import { betPending } from "@/features/skills/model";
import type { Person } from "@/features/skills/model";
import { initialPeople } from "@/features/skills/seed";

function person(id: string): Person {
  const result = initialPeople.find((member) => member.id === id);
  if (result === undefined) {
    throw new Error("Missing fixture");
  }
  return result;
}
function fixture(): Bet {
  return {
    id: "a6000000-0000-4000-8000-000000000006",
    personId: "6",
    type: "underperformance",
    hardGoals: [],
    start: "2026-11-02",
    duration: 90,
    decision: "2027-01-31",
    leaderId: "4",
    peopleId: "1",
    contacts: { leader: person("4"), people: person("1") },
    goals: [
      { skill: "e2e", objetivo: "Entregar a tiempo" },
      { skill: "la", objetivo: "Aplicar feedback" },
    ],
    initial: { e2e: "BE", la: "BE", bfa: "ME" },
    steps: [{ fecha: "2026-11-16", accion: "Revisar entregas" }],
    checkins: [],
    plan: "Plan",
    agreements: "Acuerdos",
    status: "seguimiento",
    rationale: "",
    proposedBy: null,
    outcome: null,
    reason: null,
    closed: null,
    version: 0,
    updated: "2026-12-03T13:00:00+00:00",
    events: betSchedule("2026-11-02").map((item, index): BetEvent => ({
      id: `event-${index}`,
      betId: "a6000000-0000-4000-8000-000000000006",
      kind: item.kind,
      day: item.day,
      date: item.date,
      cancelled: false,
      recorded: null,
      progress: {},
      ratings: {},
      comments: "",
      nextSteps: "",
      author: null,
    })),
    audit: [],
  };
}
describe("Bet lifecycle rules", () => {
  it("limits underperformance to a maximum of 90 days", () => {
    expect(betDurationProblem("underperformance", 90)).toBe("");
    expect(betDurationProblem("underperformance", 30)).toBe("");
    expect(betDurationProblem("underperformance", 91)).not.toBe("");
  });
  it("sets growth to exactly 90 days for quarterly review", () => {
    expect(betTypeDuration.crecimiento).toBe(90);
    expect(betDurationProblem("crecimiento", 90)).toBe("");
    expect(betDurationProblem("crecimiento", 89)).not.toBe("");
    expect(betDurationProblem("crecimiento", 180)).not.toBe("");
  });
  it("schedules check-ins at days 14,28,42,56,70,84, review 45 and decision 90", () => {
    const schedule = betSchedule("2026-11-02");
    expect(schedule.filter((item) => item.kind === "checkin").map((item) => item.day)).toEqual([
      14, 28, 42, 56, 70, 84,
    ]);
    expect(schedule.find((item) => item.kind === "revision")).toEqual({
      day: 45,
      date: "2026-12-17",
      kind: "revision",
    });
    expect(schedule.find((item) => item.kind === "decision")).toEqual({
      day: 90,
      date: "2027-01-31",
      kind: "decision",
    });
  });
  it("marks pending events late only after their date", () => {
    const event = fixture().events[0];
    if (event === undefined) {
      throw new Error("Missing event");
    }
    expect(isOverdue(event, "2026-11-16")).toBe(false);
    expect(isOverdue(event, "2026-11-17")).toBe(true);
    expect(isOverdue({ ...event, recorded: "2026-11-16" }, "2026-11-17")).toBe(false);
  });
  it("moves an active Bet to decision from day 80", () => {
    expect(isDueDecision(fixture(), "2027-01-20")).toBe(false);
    expect(isDueDecision(fixture(), "2027-01-21")).toBe(true);
    expect(isDueDecision({ ...fixture(), status: "cerrado" }, "2027-01-31")).toBe(false);
  });
  it("recalification changes current ratings without changing the baseline", () => {
    const bet = fixture();
    const event = bet.events.find((item) => item.kind === "revision");
    if (event === undefined) {
      throw new Error("Missing revision");
    }
    event.recorded = "2026-12-17";
    event.ratings = { e2e: "ME", la: "EE" };
    expect(currentBetRatings(bet)).toEqual({ e2e: "ME", la: "EE", bfa: "ME" });
    expect(bet.initial.e2e).toBe("BE");
  });
  it("suggests success only with all plan ratings ME or EE and no new BE", () => {
    const bet = fixture();
    bet.initial = { e2e: "ME", la: "EE", bfa: "ME" };
    expect(suggestOutcome(bet, { bfa: "ME" }, "2026-12-03").outcome).toBe("superado");
    expect(suggestOutcome(bet, { bfa: "BE" }, "2026-12-03").outcome).toBe("extender");
  });
  it("suggests no success at day 90 if a plan skill remains BE", () => {
    expect(suggestOutcome(fixture(), {}, "2027-01-31").outcome).toBe("no_superado");
  });
  it("suggests extension before day 90 while improvement is incomplete", () => {
    expect(suggestOutcome(fixture(), {}, "2026-12-17").outcome).toBe("extender");
  });
  it("accepts role-only underperformance plans and never requires weights", () => {
    const steps = [{ fecha: "2026-11-16", accion: "Check de resultados" }];
    expect(planProblem([], [{ objetivo: "Cerrar forecast" }], steps)).toBe("");
    expect(planProblem([], [{ objetivo: "Margen", peso: 70 }], steps)).toBe("");
    expect(planProblem([], [], steps)).not.toBe("");
  });
  it("requires a dated action plan", () => {
    const goals: Array<BetGoal> = [{ skill: "e2e", objetivo: "Entregar" }];
    expect(planProblem(goals, [], [])).not.toBe("");
    expect(planProblem(goals, [], [{ fecha: "", accion: "Check" }])).not.toBe("");
    expect(planProblem(goals, [], [{ fecha: "2026-11-16", accion: "" }])).not.toBe("");
    expect(planProblem(goals, [], [{ fecha: "2026-11-16", accion: "Check" }])).toBe("");
  });
  it("shows the next action-plan check before a later fixed check", () => {
    const bet = { ...fixture(), steps: [{ fecha: "2026-11-12", accion: "Check cierre" }] };
    expect(upcomingChecks(bet, "2026-11-10")[0]?.detail).toBe("Check cierre");
    expect(upcomingChecks({ ...bet, status: "propuesto" }, "2026-11-10")).toEqual([]);
  });
  it("translates below expectations into focus skills", () => {
    expect(betSkillLabel("BE")).toBe("Skill foco a trabajar");
    expect(betSkillLabel("ME")).toBe("Cumple lo esperado");
  });
  it("adds a check-in every four weeks after day 84 on longer Bets", () => {
    expect(betSchedule("2026-11-02", 180).map((item) => item.day)).toEqual([
      14, 28, 42, 45, 56, 70, 84, 112, 140, 168, 180,
    ]);
  });
  it("requires a reason for closing", () => {
    expect(
      betAction.safeParse({
        kind: "close",
        betId: fixture().id,
        date: "2026-12-03",
        reason: " ",
        outcome: "cancelado",
        extension: 30,
      }).success,
    ).toBe(false);
  });
  it("allows closing before day 90", () => {
    expect(
      betAction.safeParse({
        kind: "close",
        betId: fixture().id,
        date: "2026-12-03",
        reason: "Mejora sostenida",
        outcome: "superado",
        extension: 30,
      }).success,
    ).toBe(true);
  });
  it.each([30, 60, 90])("allows an extension of %i days", (extension) => {
    expect(
      betAction.safeParse({
        kind: "close",
        betId: fixture().id,
        date: "2026-12-03",
        reason: "Consolidar",
        outcome: "extender",
        extension,
      }).success,
    ).toBe(true);
  });
  it("rejects any other extension duration", () => {
    expect(
      betAction.safeParse({
        kind: "close",
        betId: fixture().id,
        date: "2026-12-03",
        reason: "Consolidar",
        outcome: "extender",
        extension: 45,
      }).success,
    ).toBe(false);
  });
  it("removes reminders when closed or cancelled", () => {
    expect(pendingEvents({ ...fixture(), status: "cerrado" })).toEqual([]);
    const bet = fixture();
    bet.events = bet.events.map((event) => ({ ...event, cancelled: true }));
    expect(pendingEvents(bet)).toEqual([]);
  });
  it("has reminders exactly two days before an event", () => {
    expect(addDays("2026-12-15", 2)).toBe("2026-12-17");
  });
});
describe("Bet permissions", () => {
  it("excludes the evaluated collaborator", () => {
    expect(canReadBet(person("6"), "6", person("6"), ["4"], ["6"])).toBe(false);
  });
  it("excludes the actual person even under superadmin simulation", () => {
    expect(canReadBet(person("1"), "6", person("6"), [], ["6"])).toBe(false);
  });
  it("permits enabled leaders only within their team", () => {
    expect(canReadBet(person("4"), "4", person("6"), ["4"], ["6"])).toBe(true);
    expect(canReadBet(person("4"), "4", person("10"), ["4"], ["6"])).toBe(false);
  });
  it("excludes leaders without talent access", () => {
    expect(canReadBet(person("4"), "4", person("6"), [], ["6"])).toBe(false);
  });
  it("allows superadmin to view others but never themselves", () => {
    expect(canReadBet(person("1"), "1", person("6"), [], [])).toBe(true);
    expect(canReadBet(person("1"), "1", person("1"), [], [])).toBe(false);
  });
});
describe("Private calendar invitations", () => {
  it("creates eight 30-minute events with one-day alarms and only leader/People invited", () => {
    const ics = calendarForBet(fixture(), person("6"), person("4"), person("1"));
    expect(ics.match(/BEGIN:VEVENT/gu)?.length).toBe(8);
    expect(ics).toContain("DTSTART:20261217T130000Z\r\nDTEND:20261217T133000Z");
    expect(ics.match(/TRIGGER:-P1D/gu)?.length).toBe(8);
    expect(ics).toContain(`ATTENDEE;RSVP=TRUE:mailto:${person("4").email}`);
    expect(ics).toContain(`ATTENDEE;RSVP=TRUE:mailto:${person("1").email}`);
    expect(ics).not.toContain(person("6").email);
    expect(ics).not.toContain("Bet");
    expect(ics).not.toContain("e2e");
    expect(ics).toContain("DTSTAMP:20261203T130000Z");
  });
  it("rejects inviting the evaluated person", () => {
    expect(() => calendarForBet(fixture(), person("6"), person("6"), person("1"))).toThrow();
  });
  it("preserves event IDs and increments sequence in updated invitations", () => {
    const bet = fixture();
    const original = calendarForBet(bet, person("6"), person("4"), person("1"));
    bet.version = 1;
    const updated = calendarForBet(bet, person("6"), person("4"), person("1"));
    expect(original).toContain("UID:event-0@piramide-skills");
    expect(updated).toContain("UID:event-0@piramide-skills");
    expect(updated).toContain("SEQUENCE:1");
  });
  it("cancels every invitation after closure", () => {
    const ics = calendarForBet(
      { ...fixture(), status: "cerrado", version: 2 },
      person("6"),
      person("4"),
      person("1"),
    );
    expect(ics).toContain("METHOD:CANCEL");
    expect(ics.match(/STATUS:CANCELLED/gu)?.length).toBe(8);
    expect(ics).not.toContain("BEGIN:VALARM");
  });
});

describe("Bets pending opening", () => {
  it("lists a person flagged for a Bet until their Bet is open", () => {
    const flagged: Person = { ...person("6"), talent: "bet", betStart: "", active: true };
    expect(betPending(flagged, [])).toBe(true);
    expect(betPending(flagged, ["6"])).toBe(false);
    expect(betPending({ ...flagged, talent: "" }, [])).toBe(false);
  });
});

describe("leader proposes, People confirms", () => {
  const leader = person("4");
  const member = person("6");
  it("lets an enabled leader propose for a team member without a Bet under way", () => {
    expect(canProposeBet(leader, "4", member, ["4"], ["6"], [])).toBe(true);
  });
  it("blocks a leader without talent permission, outside the team or for themself", () => {
    expect(canProposeBet(leader, "4", member, [], ["6"], [])).toBe(false);
    expect(canProposeBet(leader, "4", member, ["4"], [], [])).toBe(false);
    expect(canProposeBet(leader, "4", leader, ["4"], ["4"], [])).toBe(false);
  });
  it("blocks a second proposal while a Bet is proposed or in follow-up", () => {
    expect(canProposeBet(leader, "4", member, ["4"], ["6"], [fixture()])).toBe(false);
    expect(
      canProposeBet(leader, "4", member, ["4"], ["6"], [{ ...fixture(), status: "propuesto" }]),
    ).toBe(false);
    expect(
      canProposeBet(leader, "4", member, ["4"], ["6"], [{ ...fixture(), status: "descartado" }]),
    ).toBe(true);
  });
  it("leaves opening to People: a superadmin never proposes", () => {
    expect(canProposeBet(person("1"), "1", member, [], ["6"], [])).toBe(false);
  });
  it("lets only People confirm, and the proposer or People withdraw", () => {
    const proposal: Bet = { ...fixture(), status: "propuesto", proposedBy: "4" };
    expect(canDecideProposal(person("1"), proposal)).toBe(true);
    expect(canDecideProposal(leader, proposal)).toBe(false);
    expect(canWithdrawProposal(leader, proposal)).toBe(true);
    expect(canWithdrawProposal(person("8"), proposal)).toBe(false);
    expect(canDecideProposal(person("1"), fixture())).toBe(false);
  });
  it("follows a Bet on its own check-in dates when it has them", () => {
    const own = ["2027-02-15", "2026-12-15", "2027-01-15"];
    expect(betSchedule("2026-12-15", 90, own)).toEqual([
      { day: 0, date: "2026-12-15", kind: "checkin" },
      { day: 31, date: "2027-01-15", kind: "checkin" },
      { day: 62, date: "2027-02-15", kind: "checkin" },
      { day: 90, date: "2027-03-15", kind: "decision" },
    ]);
    expect(checkinsProblem(own, "2026-12-15", 90)).toBe("");
    expect(checkinsProblem(["2027-03-15"], "2026-12-15", 90)).not.toBe("");
    expect(checkinsProblem(["2026-12-14"], "2026-12-15", 90)).not.toBe("");
    expect(checkinsProblem(["2027-01-15", "2027-01-15"], "2026-12-15", 90)).not.toBe("");
    expect(checkinsProblem([""], "2026-12-15", 90)).not.toBe("");
  });
  it("requires the reason for a proposal and for discarding it", () => {
    const proposal = {
      kind: "propose",
      personId: "6",
      rationale: " ",
      type: "crecimiento",
      hardGoals: [{ objetivo: "Liderar el cierre mensual", peso: 100 }],
      start: "2027-01-04",
      duration: 90,
      goals: [],
      steps: [{ fecha: "2026-11-16", accion: "Revisar entregas" }],
      checkins: [],
      plan: "Plan",
      agreements: "",
    };
    expect(betAction.safeParse(proposal).success).toBe(false);
    expect(betAction.safeParse({ ...proposal, rationale: "Asume más alcance" }).success).toBe(true);
    expect(
      betAction.safeParse({
        kind: "discard",
        betId: "a6000000-0000-4000-8000-000000000006",
        reason: "",
      }).success,
    ).toBe(false);
  });
});
