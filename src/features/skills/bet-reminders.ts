import type { BetCheck } from "./bets-model";

// Slack schedules up to 120 days ahead. Daily reminders are at 09:00 Argentina (UTC-3).
export const slackScheduleDays = 120;
export function checkPostAt(date: string, now: number): number | null {
  const end = Date.parse(`${date}T23:59:59-03:00`);
  if (end <= now) {
    return null;
  }
  const at = Math.max(Date.parse(`${date}T09:00:00-03:00`), now + 180_000);
  return Math.floor(at / 1000);
}
export function checkIsPending(check: BetCheck): boolean {
  return check.event === null || (!check.event.cancelled && check.event.recorded === null);
}
export function reminderRecipients(
  evaluatedId: string,
  leaderId: string,
  peopleId: string,
): Array<string> {
  return [...new Set([leaderId, peopleId])].filter((id) => id !== evaluatedId);
}
export function scheduleFits(postAt: number, now: number): boolean {
  return postAt * 1000 < now + slackScheduleDays * 86_400_000;
}
