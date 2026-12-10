import { formatDate, ratingNames } from "./model";
import type { Rating } from "./model";

export interface SlackRecipient {
  id: string;
  name: string;
  email: string;
}

export interface SlackDelivery {
  name: string;
  delivered: boolean;
}

function escapeSlack(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll(/\*\*(?<bold>[^*\n]+)\*\*/gu, "*$<bold>*");
}

export function feedbackMessage(input: {
  name: string;
  date: string;
  ratings: ReadonlyArray<{ skill: string; rating: Rating }>;
  notes: string;
  agreements: string;
  url: string;
}): string {
  const lines = [
    `*People Review · ${escapeSlack(input.name)}*`,
    `Conversación del ${formatDate(input.date)}`,
  ];
  if (input.ratings.length > 0) {
    lines.push("", "*Evaluación del líder*");
    for (const item of input.ratings) {
      lines.push(`• *${escapeSlack(item.skill)}:* ${ratingNames[item.rating]}`);
    }
  }
  lines.push("", "*Lo que conversamos*", escapeSlack(input.notes.trim()));
  if (input.agreements.trim() !== "") {
    lines.push("", "*Acuerdos y próximos pasos*", escapeSlack(input.agreements.trim()));
  }
  lines.push("", `<${input.url}|Ver la devolución completa en Pirámide de Skills>`);
  return lines.join("\n");
}

export function proposalMessage(input: {
  leader: string;
  person: string;
  type: string;
  url: string;
}): string {
  return [
    "*Nueva propuesta de Bet para revisar*",
    `${escapeSlack(input.leader)} propuso un Bet de ${escapeSlack(input.type.toLowerCase())} para ${escapeSlack(input.person)}.`,
    "Es confidencial: la persona no ve esta propuesta.",
    `<${input.url}|Revisar y confirmar en Pirámide de Skills>`,
  ].join("\n");
}

// The evaluated person must never learn about their Bet, even when they are People.
export function proposalRecipients(
  superadmins: ReadonlyArray<SlackRecipient>,
  evaluatedId: string,
  notificationEmail: string | undefined,
): Array<SlackRecipient> {
  return superadmins.filter(
    (person) => person.id !== evaluatedId && receivesBetNotices(person.email, notificationEmail),
  );
}

export function receivesBetNotices(email: string, notificationEmail: string | undefined): boolean {
  return (
    notificationEmail !== undefined &&
    notificationEmail.trim() !== "" &&
    email.trim().toLowerCase() === notificationEmail.trim().toLowerCase()
  );
}

export function feedbackRecipients(
  person: SlackRecipient,
  leader: SlackRecipient | null,
): Array<SlackRecipient> {
  return leader === null || leader.id === person.id ? [person] : [person, leader];
}

export function deliveryNote(results: ReadonlyArray<SlackDelivery>): string {
  const sent = results.flatMap((result) => (result.delivered ? [result.name] : []));
  const failed = results.flatMap((result) => (result.delivered ? [] : [result.name]));
  const parts: Array<string> = [];
  if (sent.length > 0) {
    parts.push(`Aviso por Slack enviado a ${sent.join(" y ")}.`);
  }
  if (failed.length > 0) {
    parts.push(`No se pudo avisar por Slack a ${failed.join(" y ")}: avisale por tu cuenta.`);
  }
  return parts.join(" ");
}

// Test people have no Slack account. Server-only configuration ("from=to,from=to") lets
// their notices reach a real one without two people sharing an email in the database.
export function slackAddress(email: string, aliases: string | undefined): string {
  const wanted = email.trim().toLowerCase();
  for (const pair of (aliases ?? "").split(",")) {
    const [from, to] = pair.split("=").map((part) => part.trim());
    if (from !== undefined && to !== undefined && to !== "" && from.toLowerCase() === wanted) {
      return to;
    }
  }
  return email;
}
