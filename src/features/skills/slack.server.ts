import type { SupabaseClient } from "@supabase/supabase-js";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { betType, betTypeNames } from "./bets-model";
import {
  calibrationMessage,
  deliveryNote,
  feedbackMessage,
  feedbackRecipients,
  proposalMessage,
  proposalRecipients,
  slackAddress,
} from "./slack";
import type { SlackDelivery, SlackRecipient } from "./slack";

type Client = SupabaseClient<Database>;

const gateway = "https://connector-gateway.lovable.dev/slack/api";
const publishedUrl = "https://screenshot-to-spark-7249.lovable.app";
// Shown as the sender so notices read as coming from the platform, not from a person.
const botName = "Pyra · Pirámide de Skills";
const lookupReply = z.object({ ok: z.boolean(), user: z.object({ id: z.string() }).optional() });
const openReply = z.object({ ok: z.boolean(), channel: z.object({ id: z.string() }).optional() });
const postReply = z.object({ ok: z.boolean() });

function appUrl(path: string): string {
  const origin = getRequestHeader("origin");
  return `${origin === undefined || origin === "" ? publishedUrl : origin}${path}`;
}

export async function callSlack<Reply>(
  schema: z.ZodType<Reply>,
  method: string,
  init: RequestInit,
  query = "",
): Promise<Reply | null> {
  const gatewayKey = process.env["LOVABLE_API_KEY"];
  const slackKey = process.env["SLACK_API_KEY"];
  if (gatewayKey === undefined || slackKey === undefined) {
    return null;
  }
  const response = await fetch(`${gateway}/${method}${query}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${gatewayKey}`,
      "X-Connection-Api-Key": slackKey,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
  if (!response.ok) {
    return null;
  }
  const parsed = schema.safeParse(await response.json());
  return parsed.success ? parsed.data : null;
}

export async function directChannel(email: string): Promise<string | null> {
  const lookup = await callSlack(
    lookupReply,
    "users.lookupByEmail",
    { method: "GET" },
    `?email=${encodeURIComponent(slackAddress(email, process.env["SLACK_TEST_ALIASES"]))}`,
  );
  if (lookup?.ok !== true || lookup.user === undefined) {
    return null;
  }
  const opened = await callSlack(openReply, "conversations.open", {
    method: "POST",
    body: JSON.stringify({ users: lookup.user.id }),
  });
  return opened?.ok === true ? (opened.channel?.id ?? null) : null;
}
async function sendDirect(email: string, text: string): Promise<boolean> {
  try {
    const channel = await directChannel(email);
    if (channel === null) {
      return false;
    }
    const posted = await callSlack(postReply, "chat.postMessage", {
      method: "POST",
      body: JSON.stringify({ channel, text, unfurl_links: false, username: botName }),
    });
    return posted?.ok === true;
  } catch {
    return false;
  }
}

async function deliver(recipients: ReadonlyArray<SlackRecipient>, text: string): Promise<string> {
  const results: Array<SlackDelivery> = await Promise.all(
    recipients.map(async (recipient) => ({
      name: recipient.name,
      delivered: await sendDirect(recipient.email, text),
    })),
  );
  return deliveryNote(results);
}

// Runs with the sharer's own client: they can only send what they are allowed to read.
export async function notifyFeedbackShared(client: Client, personId: string): Promise<string> {
  const [person, conversation, ratings, skills] = await Promise.all([
    client.from("personas").select("id, nombre, email, lider").eq("id", personId).maybeSingle(),
    client.from("conversaciones").select("*").eq("persona_id", personId).maybeSingle(),
    client.from("evaluaciones").select("skill, calificacion").eq("persona_id", personId),
    client.from("skills").select("*"),
  ]);
  if (
    person.data === null ||
    conversation.data === null ||
    ratings.error !== null ||
    skills.error !== null
  ) {
    return "No se pudo armar el aviso por Slack: avisale por tu cuenta.";
  }
  const leaderId = person.data.lider;
  const leader =
    leaderId === null
      ? null
      : (await client.from("personas").select("id, nombre, email").eq("id", leaderId).maybeSingle())
          .data;
  const names = new Map(skills.data.map((skill) => [skill.clave, skill.nombre]));
  const text = feedbackMessage({
    name: person.data.nombre,
    date: conversation.data.fecha,
    leader: leader?.nombre ?? "",
    focus: ratings.data.flatMap((row) =>
      row.calificacion === "BE" ? [names.get(row.skill) ?? row.skill] : [],
    ),
    notes: conversation.data.notas,
    agreements: conversation.data.acuerdos,
    url: appUrl("/mi-evaluacion"),
  });
  return deliver(
    feedbackRecipients(
      { id: person.data.id, name: person.data.nombre, email: person.data.email },
      leader === null ? null : { id: leader.id, name: leader.nombre, email: leader.email },
    ),
    text,
  );
}

// Runs with People's own client after the calibration is stored; only the leader is told.
export async function notifyCalibrated(client: Client, personId: string): Promise<string> {
  const person = await client
    .from("personas")
    .select("id, nombre, lider")
    .eq("id", personId)
    .maybeSingle();
  const leaderId = person.data?.lider ?? null;
  if (person.data === null || leaderId === null) {
    return "";
  }
  const leader = await client
    .from("personas")
    .select("id, nombre, email")
    .eq("id", leaderId)
    .maybeSingle();
  if (leader.data === null) {
    return "No se pudo avisar por Slack al líder: avisale por tu cuenta.";
  }
  return deliver(
    [{ id: leader.data.id, name: leader.data.nombre, email: leader.data.email }],
    calibrationMessage({ person: person.data.nombre, url: appUrl(`/personas/${personId}`) }),
  );
}

// The proposal is already stored by an authorized leader; People's addresses are read with
// the admin client only to address this notice and are never returned to the browser.
export async function notifyBetProposed(betId: string): Promise<string> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: bet } = await supabaseAdmin
    .from("bets")
    .select("persona_id, propuesto_por, tipo, estado")
    .eq("id", betId)
    .maybeSingle();
  if (bet === null || bet.estado !== "propuesto") {
    return "";
  }
  const roles = await supabaseAdmin
    .from("user_roles")
    .select("persona_id")
    .eq("role", "superadmin");
  const ids = [
    ...(roles.data ?? []).map((row) => row.persona_id),
    bet.persona_id,
    ...(bet.propuesto_por === null ? [] : [bet.propuesto_por]),
  ];
  const people = await supabaseAdmin
    .from("personas")
    .select("id, nombre, email, activa")
    .in("id", ids);
  const rows = people.data ?? [];
  const superadminIds = new Set((roles.data ?? []).map((row) => row.persona_id));
  const superadmins = rows.flatMap((row) =>
    row.activa && superadminIds.has(row.id)
      ? [{ id: row.id, name: row.nombre, email: row.email }]
      : [],
  );
  const kind = betType.safeParse(bet.tipo);
  const text = proposalMessage({
    leader: rows.find((row) => row.id === bet.propuesto_por)?.nombre ?? "Un líder",
    person: rows.find((row) => row.id === bet.persona_id)?.nombre ?? "una persona",
    type: betTypeNames[kind.success ? kind.data : "underperformance"],
    url: appUrl(`/bets/${betId}`),
  });
  const recipients = proposalRecipients(
    superadmins,
    bet.persona_id,
    process.env["BET_NOTIFICATION_EMAIL"],
  );
  if (recipients.length === 0) {
    return "No se pudo avisar por Slack a la responsable de People: avisale por tu cuenta.";
  }
  return deliver(recipients, text);
}
