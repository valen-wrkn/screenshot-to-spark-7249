import { describe, expect, it } from "vitest";
import { initialPeople, initialSkills } from "@/features/skills/seed";
import {
  betDays,
  betDecision,
  candidate,
  canReadLeader,
  focusSkillNames,
  ownCycleSteps,
  canReadSelf,
  canSeeTalent,
  canShareFeedback,
  currentCycle,
  cycleProgress,
  cycleStatus,
  leaderChoices,
  profileProblem,
  cycleStepNames,
  cycleSteps,
  selfEvaluationEnabled,
  ratingsComplete,
  skillsFor,
  teamFor,
  visibleTalent,
} from "@/features/skills/model";
import type { Person, ProfileUpdate } from "@/features/skills/model";

function person(name: string): Person {
  const found = initialPeople.find((item) => item.name === name);
  if (found === undefined) {
    throw new Error(`Missing fixture: ${name}`);
  }
  return found;
}

describe("Evaluation rules", () => {
  it("feedback can only be shared after saving the conversation", () => {
    const conversation = person("Joaquín Mena").conversation;
    expect(canShareFeedback({ ...conversation, saved: false }, false)).toBe(false);
    expect(canShareFeedback(conversation, false)).toBe(true);
    expect(canShareFeedback(conversation, true)).toBe(false);
  });
  it("inactive people are excluded from the active cycle", () => {
    const inactivePeople = initialPeople.map((member) =>
      member.name === "Lucía Paredes" ? { ...member, active: false } : member,
    );
    expect(teamFor(person("Bruno Acosta"), inactivePeople).map((member) => member.name)).toEqual([
      "Joaquín Mena",
      "Valeria Ortiz",
      "Sergio Ledesma",
    ]);
  });
  it("level 3 evaluates three skills", () => {
    expect(skillsFor({ level: 3 }, initialSkills)).toHaveLength(3);
  });
  it("level 2 inherits three and evaluates five skills", () => {
    expect(skillsFor({ level: 2 }, initialSkills)).toHaveLength(5);
  });
  it("level 1 inherits five and evaluates seven skills", () => {
    expect(skillsFor({ level: 1 }, initialSkills)).toHaveLength(7);
  });
  it("Mateo sees Bruno and all six sales descendants", () => {
    expect(teamFor(person("Mateo Salinas"), initialPeople).map((item) => item.name)).toEqual([
      "Bruno Acosta",
      "Lucía Paredes",
      "Joaquín Mena",
      "Valeria Ortiz",
      "Sergio Ledesma",
      "Rocío Funes",
      "Hernán Bravo",
    ]);
  });
  it("Bruno sees only his four reports", () => {
    expect(teamFor(person("Bruno Acosta"), initialPeople).map((item) => item.name)).toEqual([
      "Lucía Paredes",
      "Joaquín Mena",
      "Valeria Ortiz",
      "Sergio Ledesma",
    ]);
  });
  it("collaborators have no team scope", () => {
    expect(teamFor(person("Diego Fuentes"), initialPeople)).toEqual([]);
  });
  it("leaders need an explicit talent grant", () => {
    const mateo = person("Mateo Salinas");
    expect(canSeeTalent(mateo, [])).toBe(false);
    expect(canSeeTalent(mateo, [mateo.id])).toBe(true);
  });
  it("superadmin cannot see her own talent status", () => {
    const ana = person("Ana Duarte");
    expect(visibleTalent(ana, { ...ana, talent: "top" }, [])).toBe(false);
  });
  it("collaborators cannot see their own confirmed talent", () => {
    const diego = person("Diego Fuentes");
    expect(visibleTalent(diego, diego, [])).toBe(false);
  });
  it("leaders cannot read an unsubmitted self evaluation", () => {
    expect(canReadSelf(person("Bruno Acosta"), person("Sergio Ledesma"), initialPeople)).toBe(
      false,
    );
    expect(canReadSelf(person("Bruno Acosta"), person("Lucía Paredes"), initialPeople)).toBe(true);
  });
  it("Joaquín cannot read unshared leader ratings", () => {
    const joaquin = person("Joaquín Mena");
    expect(canReadLeader(joaquin, joaquin, initialPeople)).toBe(false);
  });
  it("Diego never reads his own ratings, even after the feedback is shared", () => {
    const diego = person("Diego Fuentes");
    expect(diego.conversation.shared).toBe(true);
    expect(canReadLeader(diego, diego, initialPeople)).toBe(false);
    expect(ownCycleSteps(diego)).toEqual([true, true, true]);
    expect(ownCycleSteps(person("Joaquín Mena"))).toEqual([false, false, false]);
  });
  it("skills rated below expectations are the person's focus skills", () => {
    const [first, second] = initialSkills;
    if (first === undefined || second === undefined) {
      throw new Error("Missing seed skills");
    }
    expect(focusSkillNames({ [first.key]: "BE", [second.key]: "ME" }, initialSkills)).toEqual([
      first.name,
    ]);
  });
  it("leaders cannot read another team's self evaluation", () => {
    expect(canReadSelf(person("Mateo Salinas"), person("Diego Fuentes"), initialPeople)).toBe(
      false,
    );
  });
  it("submission requires all applicable skills", () => {
    const sergio = person("Sergio Ledesma");
    expect(ratingsComplete(sergio, initialSkills, { e2e: "ME", la: "ME" })).toBe(false);
    expect(ratingsComplete(sergio, initialSkills, { e2e: "ME", la: "ME", bfa: "ME" })).toBe(true);
  });
  it("top candidates have EE in more than half and no BE", () => {
    expect(candidate(person("Lucía Paredes"), initialSkills)).toBe("top");
    expect(candidate(person("Mateo Salinas"), initialSkills)).toBe("");
  });
  it("two BE makes a bet candidate", () => {
    expect(candidate(person("Hernán Bravo"), initialSkills)).toBe("bet");
    expect(candidate(person("Bruno Acosta"), initialSkills)).toBe("");
  });
  it("a bet has a 90-day timeline", () => {
    expect(betDays("2026-11-02", "2026-12-01")).toBe(29);
    expect(betDecision("2026-11-02")).toBe("2027-01-31");
    expect(betDays("2026-11-02", "2027-03-01")).toBe(90);
  });
  it("the self evaluation is paused: the cycle is leader evaluation, conversation and sharing", () => {
    expect(selfEvaluationEnabled).toBe(false);
    expect(cycleStepNames).toEqual([
      "Evaluación del líder",
      "Conversación 1:1",
      "Devolución compartida",
    ]);
    expect(cycleSteps(person("Diego Fuentes"), initialSkills)).toEqual([true, true, true]);
    expect(cycleProgress(person("Joaquín Mena"), initialSkills)).toBe(2);
  });
});

function update(target: Person): ProfileUpdate {
  return {
    job: target.job,
    area: target.area,
    leaderId: initialPeople.find((item) => item.name === target.leader)?.id ?? "",
    level: target.level,
    role: target.role,
  };
}

describe("People administration rules", () => {
  const ana = person("Ana Duarte");
  const leader = initialPeople.find((item) => item.role === "lider" && item.active);
  if (leader === undefined) {
    throw new Error("Missing leader fixture");
  }
  const report = initialPeople.find((item) => item.active && item.leader === leader.name);
  if (report === undefined) {
    throw new Error("Missing report fixture");
  }
  it("lets a superadmin move a person to a new team", () => {
    expect(
      profileProblem(report, { ...update(report), area: "Equipo nuevo" }, initialPeople, ana.id),
    ).toBe("");
  });
  it("never lets someone change their own role", () => {
    expect(
      profileProblem(ana, { ...update(ana), role: "colaborador" }, initialPeople, ana.id),
    ).toBe("No podés cambiar tu propio rol.");
  });
  it("keeps a person with reports from becoming a collaborator", () => {
    expect(
      profileProblem(leader, { ...update(leader), role: "colaborador" }, initialPeople, ana.id),
    ).toContain("tiene gente a cargo");
  });
  it("offers only active leaders outside the person's own team as leader", () => {
    const choices = leaderChoices(leader, initialPeople);
    expect(choices.some((item) => item.id === leader.id)).toBe(false);
    expect(choices.some((item) => item.id === report.id)).toBe(false);
    expect(choices.every((item) => item.active && item.role !== "colaborador")).toBe(true);
    expect(
      profileProblem(leader, { ...update(leader), leaderId: report.id }, initialPeople, ana.id),
    ).not.toBe("");
  });
});

describe("Cycle rules", () => {
  it("shows the newest cycle and treats a missing one as closed", () => {
    const closed = {
      id: "a",
      name: "Q4 2026",
      open: false,
      opened: "2026-10-01",
      closed: "2026-12-20",
    };
    const open = { id: "b", name: "Q1 2027", open: true, opened: "2027-03-01", closed: "" };
    expect(currentCycle([open, closed]).name).toBe("Q1 2027");
    expect(cycleStatus(currentCycle([closed]))).toBe("Cerrado");
    expect(currentCycle([]).open).toBe(false);
  });
});
