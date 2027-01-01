import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { redirect } from "next/navigation";
import { getCallerPermissions } from "@/lib/admin-permissions";
import { canRunSearch } from "@/lib/lead-hunter/search";
import { getMonthlyUsage, getRecentSearchJobs } from "./actions";
import SearchPageContent from "./PageContent";

export const dynamic = "force-dynamic";

// Only superadmin and admin get the search page. Not signed in: go to login. Signed in without the role: say so.
export default async function SearchPage() {
  const caller = await getCallerPermissions();
  if (!caller) redirect("/login");

  if (!canRunSearch(caller.role)) {
    return (
      <div className="p-5 lg:px-11 lg:py-8">
        <PageHeader title="Find leads" />
        <EmptyState
          title="You cannot open this page"
          hint="Only superadmin and admin accounts can."
        />
      </div>
    );
  }

  const [jobs, usage] = await Promise.all([
    getRecentSearchJobs(),
    getMonthlyUsage(),
  ]);
  return <SearchPageContent initialJobs={jobs} initialUsage={usage} />;
}
