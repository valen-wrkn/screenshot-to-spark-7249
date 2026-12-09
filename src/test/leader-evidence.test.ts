import { describe, expect, it } from "vitest";
import { missingLeaderEvidence } from "@/features/skills/model";

describe("Leader evaluation evidence", () => {
  it("requires evidence for every skill the leader rated, whatever the rating", () => {
    expect(
      missingLeaderEvidence(
        { e2e: "BE", la: "ME", bfa: "EE" },
        { e2e: "Entregó tarde dos lanzamientos.", la: "   " },
      ),
    ).toEqual(["la", "bfa"]);
  });
  it("does not ask for evidence on skills that are not rated yet", () => {
    expect(missingLeaderEvidence({ e2e: "ME" }, { e2e: "Cerró el proyecto sola." })).toEqual([]);
  });
});
