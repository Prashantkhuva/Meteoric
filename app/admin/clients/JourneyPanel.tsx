import Link from "next/link";
import { CheckCircle2, Circle, CircleDot } from "lucide-react";
import { rollupText, type ClientRollup, type ProjectJourney } from "@/lib/journey";

function nextHref(j: ProjectJourney, clientId: number) {
  const n = j.next!;
  if (n.action === "new_invoice") return `/admin/invoices?new=1&clientId=${clientId}&projectId=${j.project_id}`;
  if (n.action === "invoice" && n.invoice_id) return `/admin/invoices?id=${n.invoice_id}`;
  return `/admin/projects?id=${j.project_id}`;
}

/** What is done and what is left on each of a client's projects, with the next move highlighted. */
export default function JourneyPanel({ clientId, journeys, rollup }: { clientId: number; journeys: ProjectJourney[]; rollup: ClientRollup | undefined }) {
  if (journeys.length === 0) return null;
  const summary = rollupText(rollup);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Journey</span>
        {summary && <span className="text-[11px] text-a-text-muted">{summary}</span>}
      </div>
      {journeys.map((j) => {
        const mine = j.next?.turn === "you";
        return (
          <div key={j.project_id} className="border border-a-border bg-a-input-fill p-4 rounded-a-md">
            <div className="flex items-center justify-between gap-3">
              <span className="truncate text-sm font-medium text-a-text">{j.name}</span>
              <span className="text-[11px] tabular-nums text-a-text-muted">{j.done}/{j.total}</span>
            </div>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-a-overlay" role="progressbar" aria-valuenow={j.done} aria-valuemax={j.total} aria-label={`${j.name} progress`}>
              <div className="h-full" style={{ width: `${(j.done / j.total) * 100}%`, background: j.done === j.total ? "var(--a-emerald)" : "var(--a-accent)" }} />
            </div>
            <ul className="mt-3 space-y-1.5">
              {j.steps.map((s) => (
                <li key={s.key} className="flex items-center gap-2.5 text-[13px]">
                  {s.state === "done" ? (
                    <CheckCircle2 size={16} style={{ color: "var(--a-emerald)" }} aria-hidden />
                  ) : s.state === "current" ? (
                    <CircleDot size={16} className="text-a-accent" aria-hidden />
                  ) : (
                    <Circle size={16} className="text-a-text-muted opacity-50" aria-hidden />
                  )}
                  <span className={s.state === "done" ? "text-a-text-muted" : s.state === "current" ? "font-semibold text-a-text" : "text-a-text-muted opacity-70"}>
                    {s.label}{s.detail ? ` · ${s.detail}` : ""}
                  </span>
                  <span className="sr-only">{s.state === "done" ? "done" : s.state === "current" ? "current step" : "not started"}</span>
                </li>
              ))}
            </ul>
            {j.next && (
              <div className={`mt-3 flex items-center justify-between gap-3 rounded-a-md px-3 py-2 ${mine ? "bg-a-tint" : "bg-a-overlay"}`}>
                <p className="text-xs font-semibold text-a-text">
                  {mine ? "Your move" : "Waiting on client"}: {j.next.label}
                </p>
                <Link href={nextHref(j, clientId)} className="shrink-0 text-xs font-semibold text-a-accent hover:underline">
                  {j.next.action === "new_invoice" ? "Create invoice" : j.next.action === "invoice" ? "Open invoice" : "Open project"}
                </Link>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
