import type { Bet } from "./bets-model";
import type { Person } from "./model";
import { calibrationPending } from "./model";

interface InboxCounts {
  proposals: number;
  calibrations: number;
  total: number;
}

export function reviewInbox(
  viewer: Person,
  people: ReadonlyArray<Person>,
  bets: ReadonlyArray<Pick<Bet, "status">>,
  betNoticesEnabled: boolean,
): InboxCounts {
  if (!viewer.admin || viewer.role !== "superadmin") {
    return { proposals: 0, calibrations: 0, total: 0 };
  }
  const proposals = betNoticesEnabled
    ? bets.filter((bet) => bet.status === "propuesto").length
    : 0;
  const calibrations = calibrationPending(viewer, people).length;
  return { proposals, calibrations, total: proposals + calibrations };
}