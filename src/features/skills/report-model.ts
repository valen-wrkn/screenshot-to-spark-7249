import { directReports } from "./model";
import type { Person, Rating, Ratings, SkillKey } from "./model";
import { betTypeOptions, elapsedDays } from "./bets-model";
import type { Bet, BetType } from "./bets-model";

export interface HistoryRating {
  cycleId: string;
  personId: string;
  skill: SkillKey;
  rating: Rating;
}

export interface HistoryShare {
  cycleId: string;
  personId: string;
}

// What the archive adds to the live snapshot: ratings and shared feedback of closed cycles.
export interface ReportHistory {
  ratings: Array<HistoryRating>;
  shared: Array<HistoryShare>;
}

export type RatingsByPerson = ReadonlyMap<string, Ratings>;

const skillKeys: ReadonlyArray<SkillKey> = ["e2e", "la", "bfa", "clr", "d2d", "c2c", "cti"];
const rank: Readonly<Record<Rating, number>> = { BE: 0, ME: 1, EE: 2 };

export const ratingShort: Readonly<Record<Rating, string>> = {
  BE: "Below",
  ME: "Meets",
  EE: "Exceeds",
};

export function archivedRatings(history: ReportHistory, cycleId: string): Map<string, Ratings> {
  const result = new Map<string, Ratings>();
  for (const row of history.ratings) {
    if (row.cycleId === cycleId) {
      const ratings = result.get(row.personId) ?? {};
      ratings[row.skill] = row.rating;
      result.set(row.personId, ratings);
    }
  }
  return result;
}

export function liveRatings(people: ReadonlyArray<Person>): Map<string, Ratings> {
  return new Map(people.map((person) => [person.id, person.leaderRatings]));
}

export interface Movement {
  personId: string;
  skill: SkillKey;
  from: Rating;
  to: Rating;
}

export interface CycleComparison {
  // Skills whose rating changed between the two cycles.
  movements: Array<Movement>;
  // Skills rated in both cycles with the same rating.
  unchanged: number;
  // People with at least one skill rated in both cycles.
  compared: number;
}

// Only skills rated in both cycles count: a skill rated once has nothing to compare against.
export function compareCycles(
  previous: RatingsByPerson,
  current: RatingsByPerson,
  personIds: ReadonlyArray<string>,
): CycleComparison {
  const movements: Array<Movement> = [];
  let unchanged = 0;
  let compared = 0;
  for (const personId of personIds) {
    const before = previous.get(personId) ?? {};
    const after = current.get(personId) ?? {};
    let both = false;
    for (const skill of skillKeys) {
      const from = before[skill];
      const to = after[skill];
      if (from !== undefined && to !== undefined) {
        both = true;
        if (from === to) {
          unchanged += 1;
        } else {
          movements.push({ personId, skill, from, to });
        }
      }
    }
    if (both) {
      compared += 1;
    }
  }
  return { movements, unchanged, compared };
}

export function improved(movement: Pick<Movement, "from" | "to">): boolean {
  return rank[movement.to] > rank[movement.from];
}

export interface Transition {
  from: Rating;
  to: Rating;
}

// Improvements first, then drops: the order People reads them in.
export const transitions: ReadonlyArray<Transition> = [
  { from: "BE", to: "ME" },
  { from: "BE", to: "EE" },
  { from: "ME", to: "EE" },
  { from: "ME", to: "BE" },
  { from: "EE", to: "ME" },
  { from: "EE", to: "BE" },
];

export function movementsFor(
  movements: ReadonlyArray<Movement>,
  transition: Transition,
): Array<Movement> {
  return movements.filter(
    (movement) => movement.from === transition.from && movement.to === transition.to,
  );
}

// People, not skills: someone who improved in two skills counts once.
export function peopleMoving(movements: ReadonlyArray<Movement>, up: boolean): number {
  return new Set(
    movements.flatMap((movement) => (improved(movement) === up ? [movement.personId] : [])),
  ).size;
}

export interface RatingCount {
  BE: number;
  ME: number;
  EE: number;
  total: number;
}

// Counts ratings across the given people, for one skill or for all of them.
export function ratingCount(
  ratings: RatingsByPerson,
  personIds: ReadonlyArray<string>,
  skill?: SkillKey,
): RatingCount {
  const count: RatingCount = { BE: 0, ME: 0, EE: 0, total: 0 };
  for (const personId of personIds) {
    const own = ratings.get(personId) ?? {};
    for (const key of skillKeys) {
      const value = own[key];
      if (value !== undefined && (skill === undefined || skill === key)) {
        count[value] += 1;
        count.total += 1;
      }
    }
  }
  return count;
}

export function evaluatedIds(
  ratings: RatingsByPerson,
  personIds: ReadonlyArray<string>,
): Array<string> {
  return personIds.filter((personId) => ratingCount(ratings, [personId]).total > 0);
}

export function idsWithRating(
  ratings: RatingsByPerson,
  personIds: ReadonlyArray<string>,
  rating: Rating,
): Array<string> {
  return personIds.filter((personId) => ratingCount(ratings, [personId])[rating] > 0);
}

// Whole percentage, or null when there is nothing to divide by.
export function share(part: number, total: number): number | null {
  return total === 0 ? null : Math.round((part / total) * 100);
}

export function shareText(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}

export interface TeamRow {
  leader: Person;
  size: number;
  evaluated: number;
  withFocus: number;
  improved: number;
  declined: number;
  shared: number;
}

// One row per leader with only their direct reports, like the cycle review.
export function teamReport(
  leaders: ReadonlyArray<Person>,
  people: ReadonlyArray<Person>,
  current: RatingsByPerson,
  previous: RatingsByPerson | null,
  sharedIds: ReadonlySet<string>,
): Array<TeamRow> {
  return leaders.map((leader) => {
    const ids = directReports(leader, people).map((person) => person.id);
    const movements = previous === null ? [] : compareCycles(previous, current, ids).movements;
    return {
      leader,
      size: ids.length,
      evaluated: evaluatedIds(current, ids).length,
      withFocus: idsWithRating(current, ids, "BE").length,
      improved: peopleMoving(movements, true),
      declined: peopleMoving(movements, false),
      shared: ids.filter((id) => sharedIds.has(id)).length,
    };
  });
}

export interface BetTypeRow {
  type: BetType;
  opened: number;
  succeeded: number;
  failed: number;
  successRate: number | null;
}

export interface BetReport {
  proposed: number;
  active: number;
  extended: number;
  discarded: number;
  succeeded: number;
  failed: number;
  cancelled: number;
  successRate: number | null;
  averageDays: number | null;
  byType: Array<BetTypeRow>;
}

type ReportBet = Pick<Bet, "status" | "outcome" | "type" | "start" | "closed" | "reason">;

// Success rate = closed with success over closed with a result; cancelled Bets have no result.
export function betReport(bets: ReadonlyArray<ReportBet>): BetReport {
  const closed = bets.filter((bet) => bet.status === "cerrado");
  const succeeded = closed.filter((bet) => bet.outcome === "superado");
  const failed = closed.filter((bet) => bet.outcome === "no_superado");
  const decided = [...succeeded, ...failed];
  const days = decided.flatMap((bet) =>
    bet.closed === null ? [] : [elapsedDays(bet.start, bet.closed)],
  );
  const active = bets.filter((bet) => bet.status === "seguimiento");
  return {
    proposed: bets.filter((bet) => bet.status === "propuesto").length,
    active: active.length,
    // An extension keeps the Bet in follow-up and records why.
    extended: active.filter((bet) => bet.reason !== null).length,
    discarded: bets.filter((bet) => bet.status === "descartado").length,
    succeeded: succeeded.length,
    failed: failed.length,
    cancelled: closed.filter((bet) => bet.outcome === "cancelado").length,
    successRate: share(succeeded.length, decided.length),
    averageDays:
      days.length === 0
        ? null
        : Math.round(days.reduce((sum, value) => sum + value, 0) / days.length),
    byType: betTypeOptions.map((type) => {
      const won = succeeded.filter((bet) => bet.type === type).length;
      const lost = failed.filter((bet) => bet.type === type).length;
      return {
        type,
        opened: bets.filter(
          (bet) => bet.type === type && (bet.status === "seguimiento" || bet.status === "cerrado"),
        ).length,
        succeeded: won,
        failed: lost,
        successRate: share(won, won + lost),
      };
    }),
  };
}
