import { describe, expect, it } from "vitest";
import {
  checkPostAt,
  checkIsPending,
  reminderRecipients,
  scheduleFits,
} from "@/features/skills/bet-reminders";
import { checkReminderMessage } from "@/features/skills/slack";
import type { BetCheck } from "@/features/skills/bets-model";

const now = Date.parse("2026-12-14T10:00:00Z");
const check: BetCheck = {
  key: "step",
  date: "2026-12-15",
  title: "Paso del plan",
  detail: "Revisar cierre",
  event: null,
};
describe("Dated Bet reminders", () => {
  it("schedules the check on its date at 9 in Argentina", () => {
    expect(checkPostAt("2026-12-15", now)).toBe(Date.parse("2026-12-15T12:00:00Z") / 1000);
  });
  it("does not send reminders for dates already passed", () => {
    expect(checkPostAt("2026-12-13", now)).toBeNull();
  });
  it("schedules today's late reminder for a few minutes ahead", () => {
    const late = Date.parse("2026-12-14T14:00:00Z");
    expect(checkPostAt("2026-12-14", late)).toBe((late + 180_000) / 1000);
  });
  it("honors Slack's 120-day scheduling boundary", () => {
    expect(scheduleFits(now / 1000 + 90 * 86_400, now)).toBe(true);
    expect(scheduleFits(now / 1000 + 121 * 86_400, now)).toBe(false);
  });
  it("reminds leader and People, deduplicates them, and excludes the evaluated person", () => {
    expect(reminderRecipients("collaborator", "leader", "people")).toEqual(["leader", "people"]);
    expect(reminderRecipients("collaborator", "leader", "leader")).toEqual(["leader"]);
    expect(reminderRecipients("collaborator", "leader", "collaborator")).toEqual(["leader"]);
  });
  it("reminds plan steps but not cancelled or completed check-ins", () => {
    expect(checkIsPending(check)).toBe(true);
    const event = {
      id: "event",
      betId: "bet",
      kind: "checkin",
      day: 14,
      date: check.date,
      cancelled: false,
      recorded: null,
      progress: {},
      ratings: {},
      comments: "",
      nextSteps: "",
      author: null,
    };
    const parsed: BetCheck = { ...check, event: { ...event, kind: "checkin" } };
    expect(checkIsPending(parsed)).toBe(true);
    expect(
      checkIsPending({ ...parsed, event: { ...event, kind: "checkin", cancelled: true } }),
    ).toBe(false);
    expect(
      checkIsPending({ ...parsed, event: { ...event, kind: "checkin", recorded: check.date } }),
    ).toBe(false);
  });
  it("renders a development check without Bet wording or rating labels", () => {
    const text = checkReminderMessage({
      name: "Prueba",
      date: check.date,
      title: check.title,
      detail: check.detail,
      url: "https://example.com/seguimiento",
    });
    expect(text).toContain("Revisar cierre");
    expect(text).not.toMatch(/\bBet\b|below|BE|ME/u);
  });
});
