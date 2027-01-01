"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { getSentEmails, deleteSentEmail } from "../actions";
import DOMPurify from "dompurify";
import { Pagination } from "../components/Pagination";
import { BulkActionBar } from "../components/BulkActionBar";
import { ConfirmDialog } from "../components/ConfirmDialog";
import Checkbox from "../components/Checkbox";
import { useToast } from "../components/ToastContext";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { Sheet } from "../components/Sheet";
import { ListSkeleton } from "../components/Skeleton";
import { formatShort, formatTime } from "@/lib/supabase/admin";
import { Paperclip } from "lucide-react";
import type { Tables } from "@/lib/supabase/database.types";
import { useFilters } from "@/hooks/useFilters";
import { useShortcuts } from "@/hooks/useShortcuts";
import { Toolbar } from "../components/Toolbar";

type SentEmail = Tables<"sent_emails">;
type ActionResult<T> =
  | { data: T }
  | { error: string; status?: number }
  | { error: string; data?: never; total?: number };

const PAGE_SIZE = 15;

export default function SentEmailsPageContent() {
  const addToast = useToast();
  const { filters, setFilters } = useFilters();
  const search = filters.search;
  const page = filters.page;
  const [emails, setEmails] = useState<SentEmail[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [opened, setOpened] = useState<SentEmail | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useShortcuts(
    useMemo(
      () => ({
        "/": () => searchRef.current?.focus(),
      }),
      [],
    ),
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getSentEmails(page, PAGE_SIZE, search || undefined).then((res) => {
      if (!cancelled) {
        if ("error" in res) {
          addToast(res.error, "error");
          setEmails([]);
          setTotal(0);
        } else {
          setEmails(res.data);
          setTotal(res.total);
        }
        setLoading(false);
        setSelected(new Set());
      }
    });
    return () => {
      cancelled = true;
    };
  }, [page, search]);

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selected.size === emails.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(emails.map((e) => e.id)));
    }
  }

  async function handleBulkDelete() {
    const ids = [...selected];
    setIsDeleting(true);
    try {
      const results = await Promise.all(ids.map((id) => deleteSentEmail(id)));
      const errorResult = results.find(
        (r): r is { error: string; status?: number } | { error: string } =>
          "error" in r,
      );
      if (errorResult) {
        addToast(errorResult.error, "error");
        return;
      }
      setEmails((prev) => prev.filter((e) => !ids.includes(e.id)));
      setTotal((prev) => Math.max(0, prev - ids.length));
      addToast(
        `${ids.length} email${ids.length > 1 ? "s" : ""} deleted`,
        "success",
      );
      setSelected(new Set());
    } catch (err) {
      addToast((err as Error).message || "Failed to delete", "error");
    } finally {
      setBulkConfirm(null);
      setIsDeleting(false);
    }
  }

  const body = useMemo(
    () => DOMPurify.sanitize(opened?.body || "<em>No text</em>"),
    [opened],
  );
  const attachments = (
    Array.isArray(opened?.attachments) ? opened.attachments : []
  ) as { url: string; name: string }[];

  if (loading && !emails.length && !search) return <ListSkeleton />;

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader title="Sent emails" />
      <Toolbar
        search={search}
        onSearchChange={(v) => setFilters({ search: v, page: 1 })}
        searchRef={searchRef}
      />

      {emails.length === 0 && !loading ? (
        <EmptyState
          title={search ? "No emails match" : "No emails sent yet"}
          hint={
            search
              ? "Try another subject, sender or receiver."
              : "Emails you write here show up in this list."
          }
        />
      ) : (
        <div
          className={`mt-5 transition-opacity duration-200 ${loading ? "pointer-events-none opacity-40" : ""}`}
        >
          <div className="flex items-center gap-3.5 border-b border-a-border px-2 pb-3 text-sm text-a-text-faint">
            <Checkbox
              checked={emails.length > 0 && selected.size === emails.length}
              onChange={toggleSelectAll}
              label="Select all"
            />
            <span aria-hidden="true">Select all</span>
          </div>
          <ul>
            {emails.map((email) => (
              <li
                key={email.id}
                className="relative flex min-h-[68px] items-center gap-3.5 border-b border-a-border px-2 py-3 transition-colors last:border-0 hover:bg-a-card"
              >
                <span className="relative z-10">
                  <Checkbox
                    checked={selected.has(email.id)}
                    onChange={() => toggleSelect(email.id)}
                    label={`Select email ${email.subject || ""}`}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setOpened(email)}
                    className="block max-w-full truncate text-left font-medium before:absolute before:inset-0"
                  >
                    {email.subject || "No subject"}
                  </button>
                  <p className="truncate text-sm text-a-text-muted">
                    {email.to_addresses?.join(", ") || "No receiver"}
                  </p>
                </div>
                {Array.isArray(email.attachments) &&
                  email.attachments.length > 0 && (
                    <Paperclip
                      size={17}
                      aria-label="Has files"
                      className="shrink-0 text-a-text-muted"
                    />
                  )}
                <span className="shrink-0 text-sm text-a-text-muted">
                  {formatShort(email.created_at)}
                </span>
              </li>
            ))}
          </ul>
          <Pagination
            current={page}
            total={total}
            pageSize={PAGE_SIZE}
            loading={loading}
            onChange={(p) => setFilters({ page: p })}
          />
        </div>
      )}

      <Sheet
        open={!!opened}
        onClose={() => setOpened(null)}
        title={opened?.subject || "No subject"}
      >
        {opened && (
          <div className="space-y-5">
            <dl className="grid grid-cols-[60px_1fr] gap-y-1.5 break-words">
              <dt className="text-a-text-muted">To</dt>
              <dd>{opened.to_addresses?.join(", ")}</dd>
              <dt className="text-a-text-muted">From</dt>
              <dd>{opened.from_address}</dd>
              <dt className="text-a-text-muted">Sent</dt>
              <dd>
                {formatShort(opened.created_at)},{" "}
                {formatTime(opened.created_at)}
              </dd>
            </dl>
            <div
              className="ad-paper break-words p-6 leading-relaxed [&_a]:underline [&_p+p]:mt-3"
              dangerouslySetInnerHTML={{ __html: body }}
            />
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((a) => (
                  <a
                    key={a.url}
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 max-w-full items-center gap-2 rounded-full bg-a-overlay px-4 text-sm hover:bg-a-pressed-fill"
                  >
                    <Paperclip size={15} className="shrink-0" />
                    <span className="truncate">{a.name}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </Sheet>

      <BulkActionBar
        selectedCount={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={
          selected.size > 0 ? () => setBulkConfirm("delete") : undefined
        }
      />

      <ConfirmDialog
        open={bulkConfirm === "delete"}
        title="Delete emails"
        message={`Are you sure you want to delete ${selected.size} email${selected.size !== 1 ? "s" : ""}? This action cannot be undone.`}
        confirmLabel="Delete All"
        destructive
        loading={isDeleting}
        onConfirm={handleBulkDelete}
        onCancel={() => {
          if (!isDeleting) setBulkConfirm(null);
        }}
      />
    </div>
  );
}
