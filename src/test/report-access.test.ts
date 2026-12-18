import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { readReportHistory } from "@/features/skills/report.server";

describe("People reporting access", () => {
  it("rejects global read-only viewers before requesting any archived data", async () => {
    let requests = 0;
    const client = createClient<Database>("https://example.test", "publishable-test-key", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (): Promise<Response> => {
          requests += 1;
          return Promise.resolve(
            new Response("false", { headers: { "content-type": "application/json" } }),
          );
        },
      },
    });
    await expect(readReportHistory(client)).rejects.toThrow("solo para People");
    expect(requests).toBe(1);
  });
});
