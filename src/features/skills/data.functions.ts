import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cycleInput, mutationInput, viewerInput } from "./contracts";
import type { SkillsSnapshot } from "./contracts";

export const getSkillsSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(viewerInput)
  .handler(async ({ data, context }): Promise<SkillsSnapshot> => {
    const { scopedClient, readSnapshot } = await import("./data.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    return readSnapshot(context.supabase, client, context.userId);
  });

export const saveSkillsAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(mutationInput)
  .handler(async ({ data, context }): Promise<string> => {
    const { scopedClient, persistAction } = await import("./data.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    return persistAction(client, data.personId, data.action);
  });

export const saveCycleAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(cycleInput)
  .handler(async ({ data, context }): Promise<null> => {
    const { scopedClient, persistCycle } = await import("./data.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    await persistCycle(client, data.action);
    return null;
  });
