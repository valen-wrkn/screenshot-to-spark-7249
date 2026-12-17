import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { betDocumentInput, canImportBet } from "./bet-import";
import type { BetDocumentOutput } from "./bet-import";

const denied = "No tenés permiso para cargar el Bet de esta persona.";

export const readBetDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(betDocumentInput)
  .handler(async ({ data, context }): Promise<BetDocumentOutput> => {
    const { scopedClient } = await import("./data.server");
    const client = await scopedClient(context.supabase, context.userId, data.viewerId);
    const [talent, role, effective, person, skills] = await Promise.all([
      client.rpc("talent_allowed", { target: data.personId }),
      client.rpc("viewer_role"),
      client.rpc("effective_persona"),
      client.from("personas").select("id,activa,nombre,rol").eq("id", data.personId).maybeSingle(),
      client.from("skills").select("clave,nombre"),
    ]);
    if (
      talent.error !== null ||
      role.error !== null ||
      effective.error !== null ||
      person.error !== null ||
      skills.error !== null ||
      person.data === null
    ) {
      throw new Error(denied);
    }
    if (
      !canImportBet({
        talent: talent.data,
        role: role.data,
        effectiveId: effective.data,
        targetId: data.personId,
        active: person.data.activa,
      })
    ) {
      throw new Error(denied);
    }
    if (role.data === "superadmin") {
      const admin = await client.rpc("people_admin");
      if (admin.error !== null || !admin.data) {
        throw new Error(denied);
      }
    }
    const { extractBetDocument } = await import("./bet-import.server");
    return extractBetDocument(data.document, {
      name: person.data.nombre,
      position: person.data.rol,
      skills: skills.data.map((skill) => ({ key: skill.clave, name: skill.nombre })),
    });
  });
