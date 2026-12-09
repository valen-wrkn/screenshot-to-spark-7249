import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canAnalyzeFeedback, transcriptInput } from "./feedback-ai";
import type { FeedbackSummary } from "./feedback-ai";

export const analyzeFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(transcriptInput)
  .handler(async ({ data, context }): Promise<FeedbackSummary> => {
    const { scopedClient } = await import("./data.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    const [permission, role, effective, person] = await Promise.all([
      client.rpc("can_manage", { target: data.personId }),
      client.rpc("viewer_role"),
      client.rpc("effective_persona"),
      client.from("personas").select("id,activa,nombre,rol").eq("id", data.personId).maybeSingle(),
    ]);
    if (
      permission.error !== null ||
      role.error !== null ||
      effective.error !== null ||
      person.error !== null ||
      person.data === null
    ) {
      throw new Error("No tenés permiso para analizar la conversación de esta persona.");
    }
    if (
      !canAnalyzeFeedback({
        permission: permission.data,
        role: role.data,
        effectiveId: effective.data,
        targetId: data.personId,
        active: person.data.activa,
      })
    ) {
      throw new Error("No tenés permiso para analizar la conversación de esta persona.");
    }
    const { generateFeedbackSummary } = await import("./feedback-ai.server");
    return generateFeedbackSummary(data.transcript, {
      name: person.data.nombre,
      position: person.data.rol,
    });
  });
