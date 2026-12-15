import { conversationSections } from "./feedback-ai";
import { focusTitle, formatDate } from "./model";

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

// The minute never carries ratings: skills rated below reach the person only as focus skills.
export function feedbackMessage(input: {
  name: string;
  date: string;
  leader: string;
  focus: ReadonlyArray<string>;
  notes: string;
  agreements: string;
  url: string;
}): string {
  const lines = [
    `*People Review · ${escapeSlack(input.name)}*`,
    input.leader === ""
      ? `Resumen de la conversación del ${formatDate(input.date)}`
      : `Resumen de la conversación del ${formatDate(input.date)} con ${escapeSlack(input.leader)}`,
  ];
  if (input.focus.length > 0) {
    lines.push("", `*${focusTitle(input.focus.length)}*`);
    for (const skill of input.focus) {
      lines.push(`• ${escapeSlack(skill)}`);
    }
  }
  for (const section of conversationSections(input.notes, input.agreements)) {
    lines.push("", `*${section.title}*`);
    for (const line of section.lines) {
      lines.push(section.lines.length === 1 ? escapeSlack(line) : `• ${escapeSlack(line)}`);
    }
  }
  lines.push("", `<${input.url}|Ver el resumen en Pirámide de Skills>`);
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

// Tells the leader People calibrated an evaluation; it never carries ratings.
export function calibrationMessage(input: { person: string; url: string }): string {
  return [
    `*Evaluación calibrada · ${escapeSlack(input.person)}*`,
    `Ya calibramos tu evaluación de ${escapeSlack(input.person)} en el people review.`,
    "• Hacé los ajustes que definimos.",
    "• Guardá la versión final.",
    "• Con eso ya podés tener la conversación 1:1 y compartir la devolución.",
    `<${input.url}|Abrir la evaluación en Pirámide de Skills>`,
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

// Internal check notices never name Bet or expose a rating, and never go to the collaborator.
export function checkReminderMessage(input: {
  name: string;
  date: string;
  title: string;
  detail: string;
  url: string;
}): string {
  return [
    `*Check de desarrollo · ${escapeSlack(input.name)}*`,
    `${formatDate(input.date)} · ${escapeSlack(input.title)}`,
    ...(input.detail === "" ? [] : [escapeSlack(input.detail)]),
    "Revisá el avance y registrá los acuerdos de este check.",
    `<${input.url}|Abrir seguimiento en Pirámide de Skills>`,
  ].join("\n");
}
