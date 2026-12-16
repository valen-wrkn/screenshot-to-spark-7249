import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { viewerInput } from "./contracts";
import type { ReportHistory } from "./report-model";

export const getReportHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(viewerInput)
  .handler(async ({ data, context }): Promise<ReportHistory> => {
    const { scopedClient } = await import("./data.server");
    const { readReportHistory } = await import("./report.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    return readReportHistory(client);
  });
