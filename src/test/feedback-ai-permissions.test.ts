import { describe, expect, it } from "vitest";
import { canAnalyzeFeedback } from "@/features/skills/feedback-ai";

describe("Feedback analysis permissions", () => {
  it("allows a leader only with database-granted edit permission for an active team member", () => {
    expect(
      canAnalyzeFeedback({
        permission: true,
        role: "lider",
        effectiveId: "2",
        targetId: "11",
        active: true,
      }),
    ).toBe(true);
    expect(
      canAnalyzeFeedback({
        permission: false,
        role: "lider",
        effectiveId: "2",
        targetId: "11",
        active: true,
      }),
    ).toBe(false);
  });
  it("does not allow collaborators to analyze feedback even if a permission is mistakenly granted", () => {
    expect(
      canAnalyzeFeedback({
        permission: true,
        role: "colaborador",
        effectiveId: "11",
        targetId: "12",
        active: true,
      }),
    ).toBe(false);
  });
  it("does not let superadmins analyze their own feedback", () => {
    expect(
      canAnalyzeFeedback({
        permission: true,
        role: "superadmin",
        effectiveId: "1",
        targetId: "1",
        active: true,
      }),
    ).toBe(false);
    expect(
      canAnalyzeFeedback({
        permission: true,
        role: "superadmin",
        effectiveId: "1",
        targetId: "11",
        active: true,
      }),
    ).toBe(true);
  });
  it("rejects inactive people and unlinked effective identities", () => {
    expect(
      canAnalyzeFeedback({
        permission: true,
        role: "lider",
        effectiveId: "2",
        targetId: "11",
        active: false,
      }),
    ).toBe(false);
    expect(
      canAnalyzeFeedback({
        permission: true,
        role: "superadmin",
        effectiveId: null,
        targetId: "11",
        active: true,
      }),
    ).toBe(false);
  });
});
