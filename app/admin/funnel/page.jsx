import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCallerPermissions } from "@/lib/admin-permissions";
import { canUseFunnel } from "@/lib/lead-hunter/funnel";
import { listProspects } from "@/lib/lead-hunter/prospects";
import FunnelPageContent from "./PageContent";

export const dynamic = "force-dynamic";

// Only superadmin and admin get the funnel. Not signed in: go to login. Signed in without the role: say so.
export default async function FunnelPage() {
  const caller = await getCallerPermissions();
  if (!caller) redirect("/login");

  if (!canUseFunnel(caller.role)) {
    return (
      <div className="p-5 lg:px-11 lg:py-8">
        <PageHeader title="Found leads" />
        <EmptyState
          title="You cannot open this page"
          hint="Only superadmin and admin accounts can."
        />
      </div>
    );
  }

  const supabase = await createClient();
  const rows = supabase ? await listProspects(supabase) : [];
  return <FunnelPageContent initialRows={rows} />;
}
