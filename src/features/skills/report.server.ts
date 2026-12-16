import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { HistoryRating, HistoryShare, ReportHistory } from "./report-model";

type Client = SupabaseClient<Database>;

// The API returns at most this many rows per request, and the archive grows with every cycle.
const pageSize = 1000;

async function ratingPage(client: Client, from: number): Promise<Array<HistoryRating>> {
  const { data, error } = await client
    .from("evaluaciones_historial")
    .select("ciclo_id, persona_id, skill, calificacion")
    .order("ciclo_id")
    .order("persona_id")
    .order("skill")
    .range(from, from + pageSize - 1);
  if (error !== null) {
    throw new Error("No se pudo cargar el historial de evaluaciones.");
  }
  return data.map((row) => ({
    cycleId: row.ciclo_id,
    personId: row.persona_id,
    skill: row.skill,
    rating: row.calificacion,
  }));
}

async function sharePage(client: Client, from: number): Promise<Array<HistoryShare>> {
  const { data, error } = await client
    .from("conversaciones_historial")
    .select("ciclo_id, persona_id")
    .eq("compartida", true)
    .order("ciclo_id")
    .order("persona_id")
    .range(from, from + pageSize - 1);
  if (error !== null) {
    throw new Error("No se pudo cargar el historial de conversaciones.");
  }
  return data.map((row) => ({ cycleId: row.ciclo_id, personId: row.persona_id }));
}

// Recursive so each page is requested only when the previous one came back full.
async function everyPage<Row>(
  read: (from: number) => Promise<Array<Row>>,
  rows: ReadonlyArray<Row> = [],
): Promise<Array<Row>> {
  const page = await read(rows.length);
  const all = [...rows, ...page];
  return page.length === pageSize ? everyPage(read, all) : all;
}

// Reporting is People-only: the effective role is checked here and RLS still scopes every row.
export async function readReportHistory(client: Client): Promise<ReportHistory> {
  const role = await client.rpc("viewer_role");
  if (role.error !== null || role.data !== "superadmin") {
    throw new Error("El reporting está disponible solo para People.");
  }
  const [ratings, shared] = await Promise.all([
    everyPage((from) => ratingPage(client, from)),
    everyPage((from) => sharePage(client, from)),
  ]);
  return { ratings, shared };
}
