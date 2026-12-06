import { authGuard, denyUnless, fail } from "../_lib/helpers";
import { createClient } from "@/lib/supabase/server";
import { getStats } from "@/lib/dashboard-stats";
import { getInrRevenue } from "@/lib/dashboard-inr";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest): Promise<Response> {
  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);
  const denied = await denyUnless(auth, "view");
  if (denied) return denied;

  const supabase = await createClient();
  const stats = supabase ? await getStats(supabase) : null;
  if (!supabase || !stats) return fail("Supabase not configured", 500);
  const { monthlyRevenueInr, ...inrFields } = await getInrRevenue(supabase);
  stats.monthlyRevenue = stats.monthlyRevenue.map((m, i) => ({
    ...m,
    ...monthlyRevenueInr[i],
  }));
  Object.assign(stats, inrFields);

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
    } catch {
      /* ignore auth errors */
    }
  }

  const conversionRate =
    stats.totalLeads > 0
      ? ((stats.completedLeads / stats.totalLeads) * 100).toFixed(0)
      : "0";

  return Response.json({ stats, conversionRate, userName });
}
