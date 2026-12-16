import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { betSteps, eventTitle } from "./bets-model";
import type { BetCheck } from "./bets-model";
import { checkIsPending, checkPostAt, reminderRecipients, scheduleFits } from "./bet-reminders";
import { checkReminderMessage } from "./slack";
import { callSlack, directChannel } from "./slack.server";

const scheduleReply = z.object({
  ok: z.boolean(),
  scheduled_message_id: z.string().optional(),
});
const deleteReply = z.object({ ok: z.boolean(), error: z.string().optional() });

// The user-scoped read verifies Bet access first. Elevated reads only address and track
// the reminders. Slack itself delivers them, even if nobody has the platform open.
export async function syncBetReminders(
  client: SupabaseClient<Database>,
  betId: string,
): Promise<string> {
  try {
    return await sync(client, betId);
  } catch {
    return "El Bet se guardó, pero no pudimos programar los recordatorios de Slack. Volvé a guardar el plan para reintentarlo.";
  }
}
async function sync(client: SupabaseClient<Database>, betId: string): Promise<string> {
  const { data: bet, error } = await client.from("bets").select("*").eq("id", betId).single();
  if (error !== null || bet === null) {
    return "No pudimos programar los recordatorios de Slack.";
  }
  if (bet.estado === "borrador" || bet.estado === "propuesto" || bet.estado === "descartado") {
    return "";
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [events, existing, people] = await Promise.all([
    client.from("bet_eventos").select("*").eq("bet_id", bet.id),
    supabaseAdmin.from("bet_recordatorios").select("*").eq("bet_id", bet.id),
    supabaseAdmin
      .from("personas")
      .select("id,nombre,email,activa")
      .in("id", [bet.persona_id, bet.lider_id, bet.people_id]),
  ]);
  if (events.error !== null || existing.error !== null || people.error !== null) {
    return "No pudimos leer la agenda para programar los recordatorios de Slack.";
  }
  const now = Date.now();
  const checks: Array<BetCheck> = [
    ...events.data.flatMap((event): Array<BetCheck> => {
      if (event.tipo !== "checkin" && event.tipo !== "revision" && event.tipo !== "decision") {
        return [];
      }
      return [
        {
          key: event.id,
          date: event.fecha,
          title: eventTitle({ kind: event.tipo, day: event.dia }),
          detail: "",
          event: {
            id: event.id,
            betId: event.bet_id,
            kind: event.tipo,
            day: event.dia,
            date: event.fecha,
            cancelled: event.cancelado,
            recorded: event.registro_fecha,
            progress: {},
            ratings: {},
            comments: "",
            nextSteps: "",
            author: null,
          },
        },
      ];
    }),
    ...betSteps.parse(bet.acciones).map((step, index): BetCheck => ({
      key: `paso-${index}`,
      date: step.fecha,
      title: "Paso del plan",
      detail: step.accion,
      event: null,
    })),
  ];
  const recipients = reminderRecipients(bet.persona_id, bet.lider_id, bet.people_id);
  const name = people.data.find((person) => person.id === bet.persona_id)?.nombre ?? "Persona";
  const candidateChecks = bet.estado === "seguimiento" ? checks.filter((check) => checkIsPending(check)) : [];
  const beyond = candidateChecks.some((check) => {
    const at = checkPostAt(check.date, now);
    return at !== null && !scheduleFits(at, now);
  });
  const wanted = await Promise.all(
    candidateChecks.flatMap((check) => {
      const at = checkPostAt(check.date, now);
      if (at === null || !scheduleFits(at, now)) {
        return [];
      }
      const text = checkReminderMessage({
        name,
        date: check.date,
        title: check.title,
        detail: check.detail,
        url: `https://screenshot-to-spark-7249.lovable.app/bets/${bet.id}`,
      });
      return recipients.map(async (recipientId) => {
        const digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(`${check.key}|${check.date}|${text}|${recipientId}`),
        );
        const key = Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("");
        return { key, date: check.date, text, recipientId, at };
      });
    }),
  );
  const cancelled = await Promise.all(
    existing.data.map(async (row): Promise<number> => {
      if (wanted.some((item) => item.key === row.clave) || checkPostAt(row.fecha, now) === null) {
        return 0;
      }
      if (row.mensaje_id === "") {
        return 1;
      }
      const reply = await callSlack(deleteReply, "chat.deleteScheduledMessage", {
        method: "POST",
        body: JSON.stringify({ channel: row.canal, scheduled_message_id: row.mensaje_id }),
      });
      if (reply?.ok !== true && reply?.error !== "invalid_scheduled_message_id") {
        return 1;
      }
      const removed = await supabaseAdmin.from("bet_recordatorios").delete().eq("id", row.id);
      return removed.error === null ? 0 : 1;
    }),
  );
  // Do not create replacement messages until all obsolete schedules are safely removed.
  if (cancelled.some((count) => count > 0)) {
    return "El Bet se guardó, pero no pudimos cancelar todos los avisos anteriores de Slack. No programamos reemplazos para evitar duplicados.";
  }
  const sent = await Promise.all(
    recipients.map(async (recipientId): Promise<number> => {
      const pending = wanted.filter(
        (item) =>
          item.recipientId === recipientId && !existing.data.some((row) => row.clave === item.key),
      );
      if (pending.length === 0) {
        return 0;
      }
      const person = people.data.find((row) => row.id === recipientId && row.activa);
      const channel = person === undefined ? null : await directChannel(person.email);
      if (channel === null) {
        return pending.length;
      }
      const results = await Promise.all(
        pending.map(async (item): Promise<number> => {
          const claim = await supabaseAdmin
            .from("bet_recordatorios")
            .insert({
              bet_id: bet.id,
              clave: item.key,
              fecha: item.date,
              canal: channel,
              mensaje_id: "",
            })
            .select("id")
            .single();
          if (claim.error !== null || claim.data === null) {
            return 1;
          }
          const scheduled = await callSlack(scheduleReply, "chat.scheduleMessage", {
            method: "POST",
            body: JSON.stringify({
              channel,
              text: item.text,
              post_at: item.at,
              unfurl_links: false,
            }),
          });
          if (scheduled?.ok === false) {
            await supabaseAdmin.from("bet_recordatorios").delete().eq("id", claim.data.id);
            return 1;
          }
          // Keep reservations on unknown outcomes: automatic retry would duplicate sends.
          if (scheduled?.scheduled_message_id === undefined) {
            return 1;
          }
          const saved = await supabaseAdmin
            .from("bet_recordatorios")
            .update({ mensaje_id: scheduled.scheduled_message_id })
            .eq("id", claim.data.id);
          return saved.error === null ? 0 : 1;
        }),
      );
      return results.reduce((sum, count) => sum + count, 0);
    }),
  );
  const failed = sent.reduce((sum, count) => sum + count, 0);
  const warnings = beyond
    ? " Slack permite programar hasta 120 días: las fechas posteriores todavía no se programaron; volvé a guardar el plan cuando entren en ese plazo."
    : "";
  if (failed > 0 || existing.data.some((row) => row.mensaje_id === "")) {
    return `El Bet se guardó, pero quedaron avisos de Slack sin confirmar. Revisá la agenda con People antes de volver a enviarlos.${warnings}`;
  }
  return `${bet.estado === "cerrado" ? "Recordatorios pendientes cancelados." : "Recordatorios de Slack programados para el líder y People a las 9:00 (Argentina)."}${warnings}`;
}
