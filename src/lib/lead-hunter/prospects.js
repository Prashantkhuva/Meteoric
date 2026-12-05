// Prospect list query shared by the funnel page and the MCP prospects_list tool. Caller supplies the data client.
export const PROSPECT_LIST_LIMIT = 500;

export async function listProspects(supabase, limit = PROSPECT_LIST_LIMIT) {
  const { data } = await supabase
    .from("prospects")
    .select("id, business_name, city, status, phone, email")
    .order("updated_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}
