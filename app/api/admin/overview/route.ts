import { authGuard, denyUnless, fail } from "../_lib/helpers";
import { createClient } from "@/lib/supabase/server";
import { backfillMissingRates, getExchangeRate } from "@/lib/exchange-rate";
import type { NextRequest } from "next/server";

interface InvoiceRevenueRow {
  total: number | string;
  currency: string | null;
  exchange_rate_to_usd: number | string | null;
  status: string;
  paid_at: string | null;
  created_at: string | null;
}

async function getStats() {
  const supabase = await createClient();
  if (!supabase) return null;

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

  const now = new Date();
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();

  const [
    totalLeadsResult,
    leadStatusCountsResult,
    clientsResult,
    recentClientsResult,
    recentLeadsResult,
    monthlyRawResult,
    invoiceTotalsResult,
    totalProjectsResult,
    projectStatusDataResult,
    clientsThisMonthResult,
    clientsLastMonthResult,
    overdueInvoicesResult,
    recentInvoicesResult,
  ] = await Promise.all([
    supabase.from("leads").select("*", { count: "exact", head: true }),
    supabase.from("leads").select("status"),
    supabase.from("clients").select("*", { count: "exact", head: true }),
    supabase.from("clients").select("*").order("created_at", { ascending: false }).limit(5),
    supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(5),
    supabase
      .from("leads")
      .select("created_at, status")
      .gte("created_at", sixMonthsAgo.toISOString())
      .order("created_at", { ascending: true }),
    supabase.from("invoices").select("id, status, total, currency, created_at, paid_at, exchange_rate_to_usd"),
    supabase.from("projects").select("*", { count: "exact", head: true }),
    supabase.from("projects").select("status"),
    supabase.from("clients").select("*", { count: "exact", head: true }).gte("created_at", thisMonthStart),
    supabase
      .from("clients")
      .select("*", { count: "exact", head: true })
      .gte("created_at", lastMonthStart)
      .lt("created_at", thisMonthStart),
    supabase
      .from("invoices")
      .select("*, client:clients(name, email)")
      .eq("status", "overdue")
      .order("due_date", { ascending: true })
      .limit(5),
    supabase
      .from("invoices")
      .select("*, client:clients(name, email)")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const leadStatusCounts = leadStatusCountsResult.data || [];
  const statusBuckets = { inquiry: 0, discovery: 0, proposal: 0, in_progress: 0, completed: 0, lost: 0 };
  leadStatusCounts.forEach((l) => {
    const key = l.status as keyof typeof statusBuckets;
    if (statusBuckets[key] !== undefined) statusBuckets[key]++;
  });

  const totalClients = clientsResult.count ?? 0;
  const recentClients = recentClientsResult?.data || [];

  const recentLeads = recentLeadsResult?.data || [];

  const monthBuckets: Record<string, { leads: number; won: number }> = {};
  (monthlyRawResult?.data || []).forEach((lead) => {
    const d = new Date(lead.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
    if (!monthBuckets[key]) {
      monthBuckets[key] = { leads: 0, won: 0 };
    }
    monthBuckets[key].leads++;
    if (lead.status === "completed") monthBuckets[key].won++;
  });

  const monthlyLeadData = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
    const b = monthBuckets[key];
    return {
      month: d.toLocaleDateString("en-US", { month: "short" }),
      leads: b?.leads || 0,
      won: b?.won || 0,
    };
  });

  const invoiceData = await backfillMissingRates(supabase, invoiceTotalsResult.data || []);

  const totalProjects = totalProjectsResult.count ?? 0;

  const projectBuckets = { planning: 0, in_progress: 0, review: 0, completed: 0, on_hold: 0, cancelled: 0 };
  (projectStatusDataResult?.data || []).forEach((p) => {
    const key = p.status as keyof typeof projectBuckets;
    if (projectBuckets[key] !== undefined) projectBuckets[key]++;
  });

  // INR view for the mobile dashboard: INR invoices count at face value, others
  // go through USD at today's rate. getExchangeRate returns 1 when the FX API fails.
  // shortcut: "INR:latest" stays in rateCache for the life of a warm instance; fine for a dashboard total, key by date if it must track daily moves.
  const usdPerInr = await getExchangeRate("INR", "latest");
  const inrPerUsd = usdPerInr !== 1 ? 1 / usdPerInr : null;
  let inrAvailable = true;

  let totalOutstanding = 0;
  let overdueCount = 0;
  let totalRevenue = 0;
  let totalOutstandingInr = 0;
  let totalRevenueInr = 0;
  let overdueTotalInr = 0;
  const revenueMonthBuckets: Record<
    string,
    { paid: number; outstanding: number; paidInr: number; outstandingInr: number }
  > = {};
  // Hero Week / Month / Year switch: paid totals for the current and previous period.
  // week = last 7 days, month and year = calendar periods so far.
  const DAY = 86_400_000;
  const periodStart = {
    week: now.getTime() - 7 * DAY,
    month: new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
    year: new Date(now.getFullYear(), 0, 1).getTime(),
  };
  const prevStart = {
    week: now.getTime() - 14 * DAY,
    month: new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(),
    year: new Date(now.getFullYear() - 1, 0, 1).getTime(),
  };
  type Period = keyof typeof periodStart;
  const periods = Object.keys(periodStart) as Period[];
  const periodTotals = Object.fromEntries(
    periods.map((p) => [p, { paid: 0, prev: 0, paidInr: 0, prevInr: 0 }]),
  ) as Record<Period, { paid: number; prev: number; paidInr: number; prevInr: number }>;
  (invoiceData || []).forEach((inv: InvoiceRevenueRow) => {
    const amt = (Number(inv.total) || 0) * (Number(inv.exchange_rate_to_usd) || 1);
    let amtInr = 0;
    if ((inv.currency || "USD").toUpperCase() === "INR") amtInr = Number(inv.total) || 0;
    else if (inrPerUsd !== null) amtInr = amt * inrPerUsd;
    else inrAvailable = false;
    const date = inv.status === "paid" ? (inv.paid_at || inv.created_at) : (inv.created_at || new Date().toISOString());
    const d = new Date(date as string);
    const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
    if (!revenueMonthBuckets[key]) {
      revenueMonthBuckets[key] = { paid: 0, outstanding: 0, paidInr: 0, outstandingInr: 0 };
    }
    if (inv.status === "sent" || inv.status === "overdue") {
      totalOutstanding += amt;
      totalOutstandingInr += amtInr;
      revenueMonthBuckets[key].outstanding += amt;
      revenueMonthBuckets[key].outstandingInr += amtInr;
    }
    if (inv.status === "paid") {
      totalRevenue += amt;
      totalRevenueInr += amtInr;
      revenueMonthBuckets[key].paid += amt;
      revenueMonthBuckets[key].paidInr += amtInr;
      const t = d.getTime();
      for (const p of periods) {
        if (t >= periodStart[p]) {
          periodTotals[p].paid += amt;
          periodTotals[p].paidInr += amtInr;
        } else if (t >= prevStart[p]) {
          periodTotals[p].prev += amt;
          periodTotals[p].prevInr += amtInr;
        }
      }
    }
    if (inv.status === "overdue") {
      overdueCount++;
      overdueTotalInr += amtInr;
    }
  });

  const monthlyRevenue = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
    const b = revenueMonthBuckets[key];
    return {
      month: d.toLocaleDateString("en-US", { month: "short" }),
      paid: b?.paid || 0,
      outstanding: b?.outstanding || 0,
      paidInr: inrAvailable ? b?.paidInr || 0 : null,
      outstandingInr: inrAvailable ? b?.outstandingInr || 0 : null,
    };
  });

  const leadsMomChange = (() => {
    const len = monthlyLeadData.length;
    if (len < 2 || monthlyLeadData[len - 2].leads === 0) return null;
    const prev = monthlyLeadData[len - 2].leads;
    return ((monthlyLeadData[len - 1].leads - prev) / prev) * 100;
  })();

  const revenueMomChange = (() => {
    const len = monthlyRevenue.length;
    if (len < 2 || monthlyRevenue[len - 2].paid === 0) return null;
    const prev = monthlyRevenue[len - 2].paid;
    return ((monthlyRevenue[len - 1].paid - prev) / prev) * 100;
  })();

  const clientsMom = (clientsThisMonthResult.count || 0) - (clientsLastMonthResult.count || 0);

  return {
    totalLeads: totalLeadsResult.count ?? 0,
    inquiryLeads: statusBuckets.inquiry,
    discoveryLeads: statusBuckets.discovery,
    proposalLeads: statusBuckets.proposal,
    inProgressLeads: statusBuckets.in_progress,
    completedLeads: statusBuckets.completed,
    lostLeads: statusBuckets.lost,
    totalClients,
    recentLeads,
    recentClients,
    monthlyLeadData,
    monthlyRevenue,
    leadsMomChange,
    revenueMomChange,
    clientsMom,
    totalOutstanding,
    totalRevenue,
    // null when a non-INR invoice exists and today's FX rate could not be fetched
    totalOutstandingInr: inrAvailable ? totalOutstandingInr : null,
    totalRevenueInr: inrAvailable ? totalRevenueInr : null,
    overdueTotalInr: inrAvailable ? overdueTotalInr : null,
    revenuePeriods: Object.fromEntries(
      periods.map((p) => [
        p,
        {
          paid: periodTotals[p].paid,
          prev: periodTotals[p].prev,
          paidInr: inrAvailable ? periodTotals[p].paidInr : null,
          prevInr: inrAvailable ? periodTotals[p].prevInr : null,
        },
      ]),
    ),
    overdueCount,
    overdueInvoices: overdueInvoicesResult?.data || [],
    recentInvoices: recentInvoicesResult?.data || [],
    invoiceCount: (invoiceData || []).length,
    totalProjects,
    planningProjects: projectBuckets.planning,
    activeProjects: projectBuckets.in_progress,
    reviewProjects: projectBuckets.review,
    completedProjects: projectBuckets.completed,
    onHoldProjects: projectBuckets.on_hold,
    cancelledProjects: projectBuckets.cancelled,
  };
}

export async function GET(request: NextRequest): Promise<Response> {
  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);
  const denied = await denyUnless(auth, "view");
  if (denied) return denied;

  const stats = await getStats();
  if (!stats) return fail("Supabase not configured", 500);

  const supabase = await createClient();
  let userName = "Admin";
  if (supabase) {
    try {
      const { data } = await supabase.auth.getUser();
      const user = data?.user;
      userName =
        user?.user_metadata?.full_name ||
        user?.user_metadata?.name ||
        user?.email?.split("@")[0] ||
        "Admin";
    } catch { /* ignore auth errors */ }
  }

  const conversionRate = stats.totalLeads > 0 ? ((stats.completedLeads / stats.totalLeads) * 100).toFixed(0) : "0";

  return Response.json({ stats, conversionRate, userName });
}