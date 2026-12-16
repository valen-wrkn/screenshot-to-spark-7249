import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { betMutation } from "./bets-model";

export const saveBetAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(betMutation)
  .handler(async ({ data, context }): Promise<{ id: string; note: string }> => {
    const { scopedClient } = await import("./data.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    const { data: id, error } = await client.rpc("bet_action", { input: data.action });
    if (error !== null || id === null) {
      throw new Error(
        "No se pudo guardar el Bet. Revisá los campos y tus permisos e intentá nuevamente.",
      );
    }
    if (data.action.kind === "draft") {
      return { id, note: "" };
    }
    if (data.action.kind !== "propose") {
      const { syncBetReminders } = await import("./bet-reminders.server");
      return { id, note: await syncBetReminders(client, id) };
    }
    const { notifyBetProposed } = await import("./slack.server");
    return { id, note: await notifyBetProposed(id) };
  });
