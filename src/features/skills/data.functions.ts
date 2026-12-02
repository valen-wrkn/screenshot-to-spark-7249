import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { mutationInput, viewerInput } from "./contracts";
import type { SkillsSnapshot } from "./contracts";

export const getSkillsSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(viewerInput)
  .handler(async ({ data, context }): Promise<SkillsSnapshot> => {
    const { scopedClient, readSnapshot } = await import("./data.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    return readSnapshot(context.supabase, client, context.userId);
  });

export const saveSkillsAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(mutationInput)
  .handler(async ({ data, context }): Promise<void> => {
    const { scopedClient, persistAction } = await import("./data.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    await persistAction(client, data.personId, data.action);
  });
