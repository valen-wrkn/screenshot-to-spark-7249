import { describe, expect, it } from "vitest";
import { reviewInbox } from "@/features/skills/inbox-model";
import { initialPeople } from "@/features/skills/seed";
import type { Person } from "@/features/skills/model";

function admin(): Person {
  const viewer = initialPeople.find((person) => person.role === "superadmin");
  if (viewer === undefined) {
    throw new Error("Missing superadmin fixture");
  }
  return viewer;
}

function people(viewer: Person): Array<Person> {
  return [
    viewer,
    { ...viewer, id: "ready", name: "Persona lista", stage: "listo" },
    { ...viewer, id: "draft", name: "Persona borrador", stage: "borrador" },
    { ...viewer, id: "calibrated", name: "Persona calibrada", stage: "calibrado" },
    { ...viewer, id: "final", name: "Persona final", stage: "final" },
    { ...viewer, id: "inactive", active: false, stage: "listo" },
  ];
}

describe("People review inbox", () => {
  it("combines only proposals awaiting review and active evaluations ready to calibrate", () => {
    const viewer = admin();
    expect(reviewInbox(viewer, people(viewer), [
      { status: "propuesto" }, { status: "seguimiento" },
      { status: "cerrado" }, { status: "descartado" },
    ], true)).toEqual({ proposals: 1, calibrations: 1, total: 2 });
  });
  it("preserves the exclusive Bet notification recipient without hiding calibrations", () => {
    const viewer = admin();
    expect(reviewInbox(viewer, people(viewer), [{ status: "propuesto" }], false))
      .toEqual({ proposals: 0, calibrations: 1, total: 1 });
  });
  it("removes resolved reviews from the pending count", () => {
    const viewer = admin();
    const resolved = people(viewer).map((person) => Object.assign({}, person, { stage: viewer.stage }));
    expect(reviewInbox(viewer, resolved, [{ status: "seguimiento" }], true))
      .toEqual({ proposals: 0, calibrations: 0, total: 0 });
  });
  it("does not give leaders or collaborators a People inbox", () => {
    const viewer = admin();
    const roles: Array<Person["role"]> = ["lider", "colaborador"];
    for (const role of roles) {
      expect(reviewInbox({ ...viewer, role }, people(viewer), [{ status: "propuesto" }], true))
        .toEqual({ proposals: 0, calibrations: 0, total: 0 });
    }
  });
});