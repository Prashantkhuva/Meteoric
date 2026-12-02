import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCallerPermissions } from "@/lib/admin-permissions";
import { canUseFunnel } from "@/lib/lead-hunter/funnel";
import FunnelPageContent from "./PageContent";

export const dynamic = "force-dynamic";

// Only superadmin and admin get the funnel. Not signed in: go to login. Signed in without the role: say so.
export default async function FunnelPage() {
  const caller = await getCallerPermissions();
  if (!caller) redirect("/login");

  if (!canUseFunnel(caller.role)) {
    return (
      <div className="p-6 text-white/80">
        <h1 className="text-lg font-semibold tracking-tight text-white/90">Not allowed</h1>
        <p className="mt-2 text-sm text-white/40">
          The Lead Hunter funnel is for superadmin and admin accounts only.
        </p>
      </div>
    );
  }

  const supabase = await createClient();
  let rows = [];
  if (supabase) {
    const { data } = await supabase
      .from("prospects")
      .select("id, business_name, city, status, phone, email")
      .order("updated_at", { ascending: false })
      .limit(500);
    rows = data ?? [];
  }
  return <FunnelPageContent initialRows={rows} />;
}
