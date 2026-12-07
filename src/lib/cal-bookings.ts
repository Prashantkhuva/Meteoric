// Cal.com bookings fetch shared by the admin routes and the MCP tools. Callers check auth and the key first.
const CAL_API = "https://api.cal.com/v2";

export async function fetchCalBookings(
  key: string,
): Promise<{ ok: true; bookings: any[] } | { ok: false; status: number }> {
  const res = await fetch(`${CAL_API}/bookings`, {
    headers: {
      Authorization: `Bearer ${key}`,
      "cal-api-version": "2024-08-13",
    },
    next: { revalidate: 60 },
  });
  if (!res.ok) return { ok: false, status: res.status };
  const json = await res.json();
  return { ok: true, bookings: json.data || [] };
}
