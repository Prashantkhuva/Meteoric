import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseAuthDeps } from "@/lib/mcp/auth";
import {
  consentDecision,
  isSafeClientRedirect,
  isValidAuthorizationId,
} from "@/lib/mcp/consent";
import { approveConsent, denyConsent } from "./actions";

export const metadata: Metadata = {
  title: "Connect MCP client",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#070707] px-4">
      <div className="w-full max-w-[420px] rounded-2xl border border-white/[0.06] bg-[#0a0a0a] p-7">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-white">{title}</h1>
        {children}
      </div>
    </main>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="mt-4 rounded-xl border border-red-500/10 bg-red-500/[0.04] px-4 py-3 text-[13px] text-red-400/80">
      {children}
    </p>
  );
}

const BUTTON =
  "w-full rounded-xl px-4 py-3 text-[14px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EAEFFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a]";

function Buttons({ id, canApprove }: { id: string; canApprove: boolean }) {
  return (
    <div className="mt-6 flex gap-3">
      <form action={denyConsent} className="flex-1">
        <input type="hidden" name="authorization_id" value={id} />
        <button type="submit" className={`${BUTTON} border border-white/[0.06] bg-white/[0.03] text-white/85 hover:bg-white/[0.06]`}>
          Deny
        </button>
      </form>
      {canApprove && (
        <form action={approveConsent} className="flex-1">
          <input type="hidden" name="authorization_id" value={id} />
          <button type="submit" className={`${BUTTON} bg-[#EAEFFF] text-[#121212] hover:bg-white`}>
            Approve
          </button>
        </form>
      )}
    </div>
  );
}

export default async function ConsentPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const id = params.authorization_id;
  if (!isValidAuthorizationId(id)) {
    return (
      <Shell title="Connect MCP client">
        <Notice>This authorization link is invalid. Start the connection again from your MCP client.</Notice>
      </Shell>
    );
  }
  const authorizationId = id as string;
  const failed = params.error === "1";

  const supabase = await createClient();
  if (!supabase) {
    return (
      <Shell title="Connect MCP client">
        <Notice>Sign-in is unavailable right now. Try again later.</Notice>
      </Shell>
    );
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData?.user;
  if (!user) {
    const back = `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`;
    redirect(`/login?redirect=${encodeURIComponent(back)}`);
  }

  let role = null;
  try {
    role = await createSupabaseAuthDeps(supabase).getRole(user.id);
  } catch {
    role = null;
  }

  if (consentDecision({ role }) !== "allow") {
    return (
      <Shell title="Connect MCP client">
        <Notice>Only the superadmin account can connect MCP clients.</Notice>
        {failed && <Notice>That did not work. Start the connection again from your MCP client.</Notice>}
        <Buttons id={authorizationId} canApprove={false} />
      </Shell>
    );
  }

  let details: { clientName: string; redirectUri: string; scope: string } | null = null;
  let already: string | null = null;
  try {
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (!error && data) {
      if ("authorization_id" in data) {
        details = { clientName: data.client?.name || "Unnamed client", redirectUri: data.redirect_uri, scope: data.scope };
      } else if (isSafeClientRedirect(data.redirect_url)) {
        already = data.redirect_url;
      }
    }
  } catch {
    details = null;
  }
  // Consent already given for this client: Supabase returns the final redirect instead of details.
  if (already) redirect(already);

  if (!details) {
    return (
      <Shell title="Connect MCP client">
        <Notice>Could not load this authorization request. It may have expired. Start the connection again from your MCP client.</Notice>
      </Shell>
    );
  }

  return (
    <Shell title="Connect MCP client">
      <p className="mt-2 text-[13px] text-white/50">
        An app is asking to use the Meteoric admin MCP server as you.
      </p>
      {failed && <Notice>That did not work. Try again, or start the connection again from your MCP client.</Notice>}
      <dl className="mt-5 space-y-4 text-[14px]">
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/30">Client</dt>
          <dd className="mt-1 break-words text-white/85">{details.clientName}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/30">Redirects to</dt>
          <dd className="mt-1 break-all font-mono text-[13px] text-white/85">{details.redirectUri}</dd>
        </div>
        {details.scope && (
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/30">Scopes</dt>
            <dd className="mt-1 break-words text-white/85">{details.scope}</dd>
          </div>
        )}
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/30">Signed in as</dt>
          <dd className="mt-1 break-words text-white/85">{user.email}</dd>
        </div>
      </dl>
      <p className="mt-5 text-[12px] text-white/40">
        Approve only if you started this connection and recognise the redirect address.
      </p>
      <Buttons id={authorizationId} canApprove />
    </Shell>
  );
}
