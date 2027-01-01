"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Receipt,
  Layers,
  Sparkles,
  Trash2,
} from "lucide-react";
import { clientColor } from "@/lib/client-color";
import { HEALTH_BAND_LABEL, type ClientHealth } from "@/lib/clients/health";
import type { ClientRollup, ProjectJourney } from "@/lib/journey";
import { formatDate, formatShort } from "@/lib/supabase/admin";
import { cn, formatMoney } from "@/lib/utils";
import {
  draftClientUpdateMessage,
  getClientChecklist,
  getClientHealth,
  getClientSummary,
  toggleChecklistItem,
} from "../actions";
import { Button } from "../components/Button";
import { Mark, RowLink } from "../components/Row";
import { Skeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { useToast } from "../components/ToastContext";

export interface ClientRow {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  status: string;
  created_at: string;
}

interface Summary {
  error?: string;
  invoices: {
    id: number;
    invoice_number: string;
    status: string;
    total: number | string;
    currency: string | null;
    due_date: string | null;
    paid_at: string | null;
  }[];
  projects: {
    id: number;
    name: string;
    status: string;
    deadline: string | null;
  }[];
  journeys: ProjectJourney[];
  rollup: ClientRollup;
  lead_id: number | null;
}

interface ChecklistItem {
  id: number;
  title: string;
  done: boolean;
}

interface Draft {
  whatsapp: string;
  email: string;
  subject: string;
}

function nextHref(j: ProjectJourney, clientId: number) {
  const n = j.next;
  if (n?.action === "new_invoice")
    return `/admin/invoices?new=1&clientId=${clientId}&projectId=${j.project_id}`;
  if (n?.action === "invoice" && n.invoice_id)
    return `/admin/invoices?id=${n.invoice_id}`;
  return `/admin/projects?id=${j.project_id}`;
}

const NEXT_LABEL = {
  new_invoice: "Create invoice",
  invoice: "Open invoice",
  project: "Open project",
};

const HEALTH_COLOR: Record<string, string> = {
  healthy: "text-a-emerald-text",
  watch: "text-a-amber-text",
  at_risk: "text-a-red-text",
};

const ON_COVER =
  "grid h-11 w-11 place-items-center rounded-full bg-[color-mix(in_srgb,var(--ct)_12%,transparent)] transition-colors hover:bg-[color-mix(in_srgb,var(--ct)_22%,transparent)]";

/** One client as a page of its own: who they are, what happens next, and everything filed under them. */
export function ClientView({
  client,
  onBack,
  onEdit,
  onDelete,
}: {
  client: ClientRow;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [failed, setFailed] = useState(false);
  const [health, setHealth] = useState<ClientHealth | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const addToast = useToast();

  useEffect(() => {
    let stale = false;
    document.querySelector("main")?.scrollTo(0, 0);
    setSummary(null);
    setFailed(false);
    setHealth(null);
    setChecklist([]);
    getClientSummary(client.id)
      .catch(() => ({ error: "offline" }))
      .then((r) => {
        if (stale) return;
        if ("error" in r && r.error) setFailed(true);
        else setSummary(r as unknown as Summary);
      });
    getClientHealth(client.id).then(
      (r) => {
        const data = (r as { data?: ClientHealth }).data;
        if (!stale && data) setHealth(data);
      },
      () => {}, // extra context; the page stands without it
    );
    getClientChecklist(client.id).then(
      (r) => {
        const data = (r as { data?: ChecklistItem[] }).data;
        if (!stale && data) setChecklist(data);
      },
      () => {},
    );
    return () => {
      stale = true;
    };
  }, [client.id]);

  async function toggle(item: ChecklistItem) {
    const set = (done: boolean) =>
      setChecklist((all) =>
        all.map((c) => (c.id === item.id ? { ...c, done } : c)),
      );
    set(!item.done);
    const result = await toggleChecklistItem(item.id, !item.done).catch(() => ({
      error: "Not saved. Check your connection.",
    }));
    if (result?.error) {
      set(item.done);
      addToast(result.error, "error");
    }
  }

  const title = client.company || client.name || "Unnamed client";
  const digits = client.phone?.replace(/[^0-9]/g, "");
  const pending = summary?.journeys.filter((j) => j.next) ?? [];
  const next = pending.find((j) => j.next!.turn === "you") ?? pending[0];

  return (
    <div className="ad-page">
      <header
        style={clientColor(client.id)}
        className="ad-cover px-5 pb-14 pt-6 max-xl:mt-4 lg:px-11 lg:pb-[72px]"
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to all clients"
            className={cn(ON_COVER, "mr-auto")}
          >
            <ArrowLeft size={19} />
          </button>
          {client.phone && (
            <>
              <a
                href={`tel:${client.phone}`}
                aria-label="Call"
                className={ON_COVER}
              >
                <Phone size={18} />
              </a>
              <a
                href={`https://wa.me/${digits}`}
                target="_blank"
                rel="noreferrer"
                aria-label="WhatsApp"
                className={ON_COVER}
              >
                <MessageCircle size={18} />
              </a>
            </>
          )}
          {client.email && (
            <a
              href={`mailto:${client.email}`}
              aria-label="Email"
              className={ON_COVER}
            >
              <Mail size={18} />
            </a>
          )}
          <button
            type="button"
            onClick={onEdit}
            aria-label="Edit client"
            className={ON_COVER}
          >
            <Pencil size={17} />
          </button>
        </div>
        <div className="mt-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-7">
          <div className="min-w-0">
            <p className="text-[17px]">
              {client.company && client.name
                ? client.name
                : `Client since ${formatShort(client.created_at)}`}
            </p>
            <h1 className="mt-2 text-balance break-words text-[clamp(38px,6.4vw,74px)]">
              {title}
            </h1>
          </div>
          {next && (
            <div>
              <p className="font-medium">
                {next.next!.turn === "you" ? "Your move" : "Waiting on them"}
              </p>
              <p className="mb-3">{next.next!.label}</p>
              <Link
                href={nextHref(next, client.id)}
                className="inline-flex h-11 items-center rounded-full bg-[var(--ct)] px-5 font-medium text-[var(--c)]"
              >
                {NEXT_LABEL[next.next!.action]}
              </Link>
            </div>
          )}
        </div>
      </header>

      <div className="space-y-11 p-5 pt-9 lg:px-11">
        {failed && (
          <p role="alert" className="text-a-red-text">
            This client&apos;s projects and invoices could not load. Reload the
            page to try again.
          </p>
        )}
        {!summary && !failed && (
          <div className="grid gap-4" role="status" aria-label="Loading">
            <Skeleton className="h-16" />
            <Skeleton className="h-32" />
          </div>
        )}

        {summary?.journeys.map((j) => (
          <section key={j.project_id} aria-label={`${j.name} progress`}>
            <div className="mb-5 flex items-baseline justify-between gap-3">
              <h2 className="min-w-0 truncate text-lg font-medium">{j.name}</h2>
              <Link
                href={nextHref(j, client.id)}
                className="shrink-0 text-sm text-a-text-muted hover:text-a-text"
              >
                {j.next ? j.next.label : "Finished"}
              </Link>
            </div>
            <ol className="ad-path">
              {j.steps.map((s) => (
                <li
                  key={s.key}
                  data-state={s.state}
                  aria-current={s.state === "current" ? "step" : undefined}
                >
                  {s.label}
                  {s.detail && (
                    <span className="block text-sm font-normal">
                      {s.detail}
                    </span>
                  )}
                  <span className="sr-only">
                    {s.state === "done"
                      ? ", done"
                      : s.state === "todo"
                        ? ", not started"
                        : ""}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ))}

        <div className="grid gap-x-14 gap-y-11 lg:grid-cols-2">
          {summary && (
            <>
              <section>
                <Head
                  title="Projects"
                  href={`/admin/projects?new=1&clientId=${client.id}`}
                  action="New project"
                />
                {summary.projects.length === 0 && (
                  <p className="py-4 text-a-text-muted">No projects yet.</p>
                )}
                <ul>
                  {summary.projects.map((p) => (
                    <RowLink
                      key={p.id}
                      href={`/admin/projects?id=${p.id}`}
                      mark={
                        <Mark>
                          <Layers size={17} />
                        </Mark>
                      }
                      title={p.name}
                      note={
                        p.deadline
                          ? `Due ${formatShort(p.deadline)}`
                          : "No deadline"
                      }
                      end={<StatusBadge status={p.status} />}
                    />
                  ))}
                </ul>
              </section>
              <section>
                <Head
                  title="Invoices"
                  href={`/admin/invoices?new=1&clientId=${client.id}`}
                  action="New invoice"
                />
                {summary.invoices.length === 0 && (
                  <p className="py-4 text-a-text-muted">No invoices yet.</p>
                )}
                <ul>
                  {summary.invoices.map((i) => (
                    <RowLink
                      key={i.id}
                      href={`/admin/invoices?id=${i.id}`}
                      mark={
                        <Mark>
                          <Receipt size={17} />
                        </Mark>
                      }
                      title={formatMoney(i.total, i.currency)}
                      note={`${i.invoice_number}${
                        i.paid_at
                          ? `, paid ${formatShort(i.paid_at)}`
                          : i.due_date
                            ? `, due ${formatShort(i.due_date)}`
                            : ""
                      }`}
                      end={<StatusBadge status={i.status} />}
                    />
                  ))}
                </ul>
              </section>
            </>
          )}

          {checklist.length > 0 && (
            <section>
              <div className="mb-1 flex items-baseline justify-between">
                <h2 className="text-lg font-medium">Getting started</h2>
                <p className="text-sm text-a-text-muted">
                  {checklist.filter((c) => c.done).length} of {checklist.length}{" "}
                  done
                </p>
              </div>
              <ul>
                {checklist.map((item) => (
                  <li
                    key={item.id}
                    className="border-b border-a-border last:border-0"
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.done}
                      onClick={() => toggle(item)}
                      className="flex min-h-12 w-full items-center gap-3.5 py-2 text-left"
                    >
                      <span
                        className={cn(
                          "grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors",
                          item.done
                            ? "bg-a-accent text-a-on-accent"
                            : "ring-[1.5px] ring-a-text-faint ring-inset",
                        )}
                      >
                        {item.done && <Check size={14} strokeWidth={3} />}
                      </span>
                      <span className={item.done ? "text-a-text-faint" : ""}>
                        {item.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-lg font-medium">Details</h2>
            <dl className="space-y-2.5">
              <Detail label="Status">
                <StatusBadge status={client.status} />
              </Detail>
              {client.email && <Detail label="Email">{client.email}</Detail>}
              {client.phone && <Detail label="Phone">{client.phone}</Detail>}
              <Detail label="Added">{formatDate(client.created_at)}</Detail>
              {health && (
                <Detail label="Health">
                  <span className={HEALTH_COLOR[health.band]}>
                    {HEALTH_BAND_LABEL[health.band]}, {health.score} of 100
                  </span>
                  {health.reasons.map((r) => (
                    <span key={r} className="block text-sm text-a-text-muted">
                      {r}
                    </span>
                  ))}
                </Detail>
              )}
            </dl>
          </section>

          <DraftMessage key={client.id} clientId={client.id} />
        </div>

        <div className="flex flex-wrap gap-2.5 border-t border-a-border pt-6">
          <Link
            href={`/admin/proposals?new=1${summary?.lead_id ? `&leadId=${summary.lead_id}` : ""}`}
            className="inline-flex h-11 items-center rounded-full bg-a-overlay px-5 font-medium"
          >
            New proposal
          </Link>
          <Button
            variant="secondary"
            icon={Trash2}
            onClick={onDelete}
            className="text-a-red-text"
          >
            Delete client
          </Button>
        </div>
      </div>
    </div>
  );
}

function Head({
  title,
  href,
  action,
}: {
  title: string;
  href: string;
  action: string;
}) {
  return (
    <div className="mb-1 flex items-baseline justify-between">
      <h2 className="text-lg font-medium">{title}</h2>
      <Link href={href} className="text-sm text-a-text-muted hover:text-a-text">
        {action}
      </Link>
    </div>
  );
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-4">
      <dt className="w-20 shrink-0 text-a-text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function DraftMessage({ clientId }: { clientId: number }) {
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const addToast = useToast();

  async function load() {
    setBusy(true);
    const r = (await draftClientUpdateMessage(clientId).catch(() => null)) as {
      data?: Draft;
      error?: string;
    } | null;
    setBusy(false);
    if (r?.data) setDraft(r.data);
    else addToast(r?.error || "The draft could not be written.", "error");
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      addToast("Copied", "success");
    } catch {
      addToast("The browser blocked copying.", "error");
    }
  }

  return (
    <section>
      <h2 className="mb-3 text-lg font-medium">Update for the client</h2>
      {!draft ? (
        <>
          <p className="mb-4 text-a-text-muted">
            Write a short progress message from what is on file. Nothing is
            sent.
          </p>
          <Button
            variant="secondary"
            icon={Sparkles}
            loading={busy}
            onClick={load}
          >
            {busy ? "Writing" : "Write a draft"}
          </Button>
        </>
      ) : (
        <div className="space-y-3">
          {[
            { label: "WhatsApp", text: draft.whatsapp },
            { label: `Email, ${draft.subject}`, text: draft.email },
          ].map((d) => (
            <div key={d.label} className="rounded-[22px] bg-a-card p-5">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="min-w-0 truncate font-medium">{d.label}</h3>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={Copy}
                  onClick={() => copy(d.text)}
                >
                  Copy
                </Button>
              </div>
              <p className="whitespace-pre-wrap text-sm text-a-text-muted">
                {d.text}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
