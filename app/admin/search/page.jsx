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
      <div className="p-6 text-a-text">
        <h1 className="text-lg font-semibold tracking-tight text-a-text">Not allowed</h1>
        <p className="mt-2 text-sm text-a-text-faint">Lead search is for superadmin and admin accounts only.</p>
      </div>
    );
  }

  const [jobs, usage] = await Promise.all([getRecentSearchJobs(), getMonthlyUsage()]);
  return <SearchPageContent initialJobs={jobs} initialUsage={usage} />;
}
