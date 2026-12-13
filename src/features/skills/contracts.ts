import { z } from "zod";
import type { Cycle, Person, Skill } from "./model";
import type { Bet } from "./bets-model";

export const skillKey = z.enum(["e2e", "la", "bfa", "clr", "d2d", "c2c", "cti"]);
const ratings = z.partialRecord(skillKey, z.enum(["BE", "ME", "EE"]));
const evidence = z.partialRecord(skillKey, z.string().max(10_000));
export const viewerInput = z.object({ viewerId: z.string().nullable() });
export const mutationInput = z.object({
  viewerId: z.string().nullable(),
  personId: z.string(),
  action: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("leader"),
      ratings,
      evidence,
      next: z.enum(["none", "ready", "final"]).default("none"),
    }),
    z.object({ kind: z.literal("stage"), step: z.enum(["calibrate", "reopen"]) }),
    z.object({ kind: z.literal("self"), ratings, evidence, submit: z.boolean() }),
    z.object({
      kind: z.literal("conversation"),
      date: z.iso.date(),
      notes: z.string().min(1).max(10_000),
      agreements: z.string().max(10_000),
    }),
    z.object({ kind: z.literal("share") }),
    z.object({ kind: z.literal("active"), active: z.boolean() }),
    z.object({ kind: z.literal("permission"), enabled: z.boolean() }),
    z.object({
      kind: z.literal("profile"),
      job: z.string().trim().min(1).max(120),
      area: z.string().trim().min(1).max(80),
      leaderId: z.string().max(60),
      level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      role: z.enum(["superadmin", "lider", "colaborador"]),
    }),
  ]),
});
export const cycleInput = z.object({
  viewerId: z.string().nullable(),
  action: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("close") }),
    z.object({ kind: z.literal("reopen") }),
    z.object({ kind: z.literal("open"), name: z.string().trim().min(1).max(60) }),
  ]),
});
export type CycleAction = z.infer<typeof cycleInput>["action"];

export type SaveAction = z.infer<typeof mutationInput>["action"];
export interface SkillsSnapshot {
  betNoticesEnabled: boolean;
  bets: Array<Bet>;
  cycles: Array<Cycle>;
  focusSkills: Array<Skill["key"]>;
  people: Array<Person>;
  skills: Array<Skill>;
  actor: Person;
  viewerId: string;
  choices: Array<{ id: string; name: string; role: Person["role"]; active: boolean }>;
  talentEnabled: Array<string>;
}
