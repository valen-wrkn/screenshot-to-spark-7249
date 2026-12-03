import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { betMutation } from "./bets-model";

export const saveBetAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(betMutation)
  .handler(async ({ data, context }): Promise<string> => {
    const { scopedClient } = await import("./data.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    const { data: id, error } = await client.rpc("bet_action", { input: data.action });
    if (error !== null || id === null) {
      throw new Error(
        "No se pudo guardar el Bet. Revisá los campos y tus permisos e intentá nuevamente.",
      );
    }
    return id;
  });
