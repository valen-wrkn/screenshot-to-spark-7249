import { describe, expect, it } from "vitest";
import { mutationInput } from "@/features/skills/contracts";

describe("Persisted evaluation inputs", () => {
  it("accepts only BE, ME and EE ratings", () => {
    expect(
      mutationInput.safeParse({
        viewerId: null,
        personId: "11",
        action: { kind: "leader", ratings: { e2e: "EE" }, evidence: { e2e: "Cerró el proyecto." } },
      }).success,
    ).toBe(true);
    expect(
      mutationInput.safeParse({
        viewerId: null,
        personId: "11",
        action: { kind: "leader", ratings: { e2e: "TOP" } },
      }).success,
    ).toBe(false);
  });
  it("rejects invalid conversation dates before sharing feedback", () => {
    expect(
      mutationInput.safeParse({
        viewerId: null,
        personId: "11",
        action: {
          kind: "conversation",
          date: "2026-02-30",
          notes: "Conversación",
          agreements: "Acuerdo",
        },
      }).success,
    ).toBe(false);
  });
  it("does not accept client-provided role assignment as a mutation", () => {
    expect(
      mutationInput.safeParse({
        viewerId: null,
        personId: "11",
        action: { kind: "role", role: "superadmin" },
      }).success,
    ).toBe(false);
  });
});
