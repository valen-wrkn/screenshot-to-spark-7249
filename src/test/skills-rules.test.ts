import { describe, expect, it } from "vitest";
import { initialPeople, initialSkills } from "@/features/skills/seed";
import {
  betDays,
  betDecision,
  candidate,
  canReadLeader,
  focusSkillNames,
  ownCycleSteps,
  canConverse,
  stageProblem,
  evaluationComplete,
  calibrationPending,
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
  cycleLeaders,
  directReports,
  stepBreakdown,
  nextStepName,
  selfEvaluationEnabled,
  ratingsComplete,
  skillsFor,
  teamFor,
  visibleTalent,
} from "@/features/skills/model";
import type { Person, ProfileUpdate } from "@/features/skills/model";

function staged(id: string, stage: Person["stage"]): Array<Person> {
  const people: Array<Person> = [];
  for (const item of initialPeople) {
    people.push(Object.assign({}, item, { stage: item.id === id ? stage : "borrador" }));
  }
  return people;
}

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
    expect(ownCycleSteps(diego)).toEqual([true, true, true, true, true]);
    expect(ownCycleSteps(person("Joaquín Mena"))).toEqual([false, false, false, false, false]);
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
  it("the cycle goes draft, calibration, final version, 1:1 and shared feedback", () => {
    expect(selfEvaluationEnabled).toBe(false);
    expect(cycleStepNames).toEqual([
      "Borrador del líder",
      "Calibración en people review",
      "Versión final",
      "Conversación 1:1",
      "Devolución compartida",
    ]);
    const draft: Person = { ...person("Sergio Ledesma"), stage: "borrador" };
    expect(cycleSteps(draft).slice(0, 3)).toEqual([false, false, false]);
    expect(cycleSteps({ ...draft, stage: "listo" }).slice(0, 3)).toEqual([true, false, false]);
    expect(cycleSteps({ ...draft, stage: "calibrado" }).slice(0, 3)).toEqual([true, true, false]);
    expect(cycleSteps(person("Diego Fuentes"))).toEqual([true, true, true, true, true]);
    expect(cycleProgress(person("Joaquín Mena"))).toBe(4);
  });
  it("the 1:1 conversation opens only on a calibrated final version", () => {
    expect(canConverse({ stage: "borrador" })).toBe(false);
    expect(canConverse({ stage: "listo" })).toBe(false);
    expect(canConverse({ stage: "calibrado" })).toBe(false);
    expect(canConverse({ stage: "final" })).toBe(true);
  });
  it("each stage change needs the stage before it", () => {
    expect(stageProblem("borrador", "ready")).toBe("");
    expect(stageProblem("borrador", "calibrate")).not.toBe("");
    expect(stageProblem("listo", "calibrate")).toBe("");
    expect(stageProblem("listo", "final")).not.toBe("");
    expect(stageProblem("calibrado", "final")).toBe("");
    expect(stageProblem("final", "reopen")).toBe("");
  });
  it("a draft is ready to calibrate once every skill has rating and evidence", () => {
    const sergio = person("Sergio Ledesma");
    const full: Person = {
      ...sergio,
      leaderRatings: { e2e: "ME", la: "ME", bfa: "BE" },
      leaderEvidence: { e2e: "Cerró el proyecto.", la: "Aplicó IA.", bfa: "Esperó aprobación." },
    };
    expect(evaluationComplete(full, initialSkills)).toBe(true);
    expect(evaluationComplete({ ...full, leaderEvidence: { e2e: "x" } }, initialSkills)).toBe(
      false,
    );
    expect(evaluationComplete({ ...full, leaderRatings: { e2e: "ME" } }, initialSkills)).toBe(
      false,
    );
  });
  it("People sees evaluations ready to calibrate and leaders the calibrated ones", () => {
    const bruno = person("Bruno Acosta");
    const team = teamFor(bruno, initialPeople);
    const first = team[0];
    if (first === undefined) {
      throw new Error("Missing team");
    }
    const admin = initialPeople.find((item) => item.role === "superadmin");
    if (admin === undefined) {
      throw new Error("Missing superadmin");
    }
    const ready = staged(first.id, "listo");
    expect(calibrationPending(admin, ready).map((item) => item.id)).toEqual([first.id]);
    expect(calibrationPending(bruno, ready)).toEqual([]);
    const calibrated = staged(first.id, "calibrado");
    expect(calibrationPending(bruno, calibrated).map((item) => item.id)).toEqual([first.id]);
    expect(calibrationPending(admin, calibrated)).toEqual([]);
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

describe("Cycle review by leader", () => {
  const base = initialPeople[0];
  if (base === undefined) {
    throw new Error("seed is empty");
  }
  const make = (id: string, name: string, leader: string, role: Person["role"]): Person => ({
    ...base,
    id,
    name,
    leader,
    role,
    active: true,
    stage: "borrador",
    conversation: { ...base.conversation, saved: false, shared: false },
  });
  const admin = make("a", "Admin Uno", "", "superadmin");
  const lead = make("b", "Líder Dos", "Admin Uno", "lider");
  const one = make("c", "Persona Tres", "Líder Dos", "colaborador");
  const two: Person = {
    ...make("d", "Persona Cuatro", "Líder Dos", "colaborador"),
    stage: "final",
  };
  const all = [admin, lead, one, two];

  it("counts only direct reports, also for superadmins", () => {
    expect(directReports(admin, all).map((member) => member.id)).toEqual(["b"]);
    expect(directReports(lead, all).map((member) => member.id)).toEqual(["c", "d"]);
  });
  it("lists only leaders with people in charge", () => {
    const idle = make("e", "Líder Sin Equipo", "Admin Uno", "lider");
    expect(cycleLeaders(admin, [...all, idle]).map((member) => member.id)).toEqual(["a", "b"]);
    expect(cycleLeaders(lead, all).map((member) => member.id)).toEqual(["b"]);
    expect(cycleLeaders(one, all)).toEqual([]);
  });
  it("splits a team into who completed a step and who has it pending", () => {
    const split = stepBreakdown(directReports(lead, all), 2);
    expect(split.done.map((member) => member.id)).toEqual(["d"]);
    expect(split.pending.map((member) => member.id)).toEqual(["c"]);
  });
  it("names the first pending step of a person", () => {
    expect(nextStepName(one)).toBe(`Pendiente: ${cycleStepNames[0] ?? ""}`);
    expect(
      nextStepName({ ...two, conversation: { ...two.conversation, saved: true, shared: true } }),
    ).toBe("Ciclo completo");
  });
});
