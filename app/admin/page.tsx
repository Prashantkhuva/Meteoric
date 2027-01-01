import { createClient } from "@/lib/supabase/server";
import { getInrRevenue } from "@/lib/dashboard-inr";
import { istDate, istTime } from "@/lib/ist";
import { getNeedsMove, getTodayLeads } from "./actions";
import { Home, type HomeData } from "./components/Home";

const STAGES = ["inquiry", "discovery", "proposal", "in_progress"];

async function getHomeData(): Promise<HomeData | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const [leads, recentLeads, paid, overdue, money, moves, follow] =
    await Promise.all([
      supabase.from("leads").select("status"),
      supabase
        .from("leads")
        .select("id, name, email, created_at")
        .order("created_at", { ascending: false })
        .limit(4),
      supabase
        .from("invoices")
        .select(
          "id, invoice_number, total, currency, paid_at, client_id, client:clients(name)",
        )
        .eq("status", "paid")
        .not("paid_at", "is", null)
        .order("paid_at", { ascending: false })
        .limit(4),
      supabase
        .from("invoices")
        .select(
          "id, invoice_number, total, currency, due_date, client:clients(name)",
        )
        .eq("status", "overdue")
        .order("due_date", { ascending: true })
        .limit(3),
      getInrRevenue(supabase),
      getNeedsMove(),
      getTodayLeads(),
    ]);

  const now = new Date();
  const rupees = money.totalOutstandingInr !== null;
  const late = (rupees ? money.overdueTotalInr : money.overdueTotalUsd) ?? 0;
  const open =
    (rupees ? money.totalOutstandingInr : money.totalOutstandingUsd) ?? 0;
  const clientName = (c: unknown) =>
    (c as { name?: string } | null)?.name || "A client";

  return {
    today: istDate(now),
    hour: Number(istTime(now).slice(0, 2)),
    currency: rupees ? "INR" : "USD",
    late,
    due: open - late,
    payments: money.payments.map((p) => ({
      day: istDate(new Date(p.at)),
      amount: (rupees ? p.paidInr : p.paid) ?? 0,
    })),
    stages: STAGES.map(
      (s) => (leads.data ?? []).filter((l) => l.status === s).length,
    ),
    moves: "items" in moves ? moves : null,
    followUps: ("leads" in follow && follow.leads ? follow.leads : []).slice(
      0,
      3,
    ),
    overdue: (overdue.data ?? []).map((i) => ({
      ...i,
      client: clientName(i.client),
    })),
    latest: [
      ...(recentLeads.data ?? []).map((l) => ({
        kind: "lead" as const,
        id: l.id,
        name: l.name || l.email || "A new lead",
        at: l.created_at,
      })),
      ...(paid.data ?? []).map((i) => ({
        kind: "paid" as const,
        id: i.id,
        clientId: i.client_id,
        name: clientName(i.client),
        number: i.invoice_number,
        total: Number(i.total) || 0,
        currency: i.currency,
        at: i.paid_at,
      })),
    ]
      .sort((a, b) => +new Date(b.at) - +new Date(a.at))
      .slice(0, 4),
  };
}

export default async function AdminHome() {
  const data = await getHomeData();
  if (!data)
    return (
      <p className="p-5 text-a-text-muted lg:px-11 lg:py-8">
        Supabase is not configured.
      </p>
    );
  return <Home data={data} />;
}
