import { hasOpenBet } from "./bets-model";
import type { Bet } from "./bets-model";

export const bulkFileLimit = 20;

function plain(value: string): string {
  return value
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .trim();
}

interface NamedPerson {
  id: string;
  name: string;
}

// Bet documents open with «BET · Nombre, área» and name the leader further down, so the
// person named first, in the file name or the opening lines, is the one the Bet is about.
// Without a full name, a single first-and-last-name match is accepted; otherwise People picks.
export function matchBetPerson(
  text: string,
  filename: string,
  people: ReadonlyArray<NamedPerson>,
): string {
  const head = ` ${plain(`${filename.replace(/\.[a-z]+$/iu, "")} ${text.slice(0, 800)}`)} `;
  const full = people
    .flatMap((person) => {
      const at = head.indexOf(` ${plain(person.name)} `);
      return at < 0 ? [] : [{ id: person.id, at }];
    })
    .toSorted((a, b) => a.at - b.at);
  const first = full[0];
  if (first !== undefined) {
    return first.id;
  }
  const partial = people.filter((person) => {
    const parts = plain(person.name).split(" ");
    const given = parts[0];
    const family = parts.at(-1);
    return (
      parts.length > 1 &&
      given !== undefined &&
      family !== undefined &&
      head.includes(` ${given} `) &&
      head.includes(` ${family} `)
    );
  });
  const only = partial[0];
  return partial.length === 1 && only !== undefined ? only.id : "";
}

// Why a document cannot become a draft yet; empty when it can.
export function bulkRowProblem(
  personId: string,
  otherPersonIds: ReadonlyArray<string>,
  bets: ReadonlyArray<Bet>,
): string {
  if (personId === "") {
    return "Elegí a quién corresponde este documento.";
  }
  if (otherPersonIds.includes(personId)) {
    return "Hay otro documento para la misma persona: dejá uno solo.";
  }
  if (hasOpenBet(personId, bets)) {
    return "Ya tiene un Bet en borrador, propuesto o en seguimiento: no se duplica.";
  }
  return "";
}
