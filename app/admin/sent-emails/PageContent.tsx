"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { getSentEmails, deleteSentEmail } from "../actions";
import DOMPurify from "dompurify";
import { Pagination } from "../components/Pagination";
import { BulkActionBar } from "../components/BulkActionBar";
import { ConfirmDialog } from "../components/ConfirmDialog";
import Checkbox from "../components/Checkbox";
import { useToast } from "../components/ToastContext";
import { Mail, Paperclip, ChevronDown, ChevronUp } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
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

function formatDate(dateStr: string | undefined | null) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatTime(dateStr: string | undefined | null) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

export default function SentEmailsPageContent() {
  const addToast = useToast();
  const { filters, setFilters } = useFilters();
  const search = filters.search;
  const page = filters.page;
  const [emails, setEmails] = useState<SentEmail[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useShortcuts(
    useMemo(
      () => ({
        "/": () => searchRef.current?.focus(),
      }),
      []
    )
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getSentEmails(page, PAGE_SIZE, search || undefined).then((res) => {
      if (!cancelled) {
        if ('error' in res) {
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
    return () => { cancelled = true; };
  }, [page, search]);

  const toggleExpand = (id: number) => {
    setExpanded(expanded === id ? null : id);
  };

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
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
      const errorResult = results.find((r): r is { error: string; status?: number } | { error: string } => 'error' in r);
      if (errorResult) {
        addToast(errorResult.error, "error");
        return;
      }
      setEmails((prev) => prev.filter((e) => !ids.includes(e.id)));
      setTotal((prev) => Math.max(0, prev - ids.length));
      addToast(`${ids.length} email${ids.length > 1 ? "s" : ""} deleted`, "success");
      setSelected(new Set());
    } catch (err) {
      addToast((err as Error).message || "Failed to delete", "error");
    } finally {
      setBulkConfirm(null);
      setIsDeleting(false);
    }
  }

  const allSelected = emails.length > 0 && selected.size === emails.length;

  const sanitizedBodies = useMemo(() => {
    const map = new Map();
    for (const email of emails) {
      map.set(email.id, DOMPurify.sanitize(email.body || ""));
    }
    return map;
  }, [emails]);

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-a-accent-soft flex items-center justify-center">
            <Mail size={20} className="text-a-accent" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-a-text">Sent Emails</h1>
            <p className="text-xs text-a-text-faint">{total} email{total !== 1 ? "s" : ""} sent</p>
          </div>
        </div>
      </div>

      <Toolbar
        search={search}
        onSearchChange={(v) => setFilters({ search: v, page: 1 })}
        searchRef={searchRef}
      />

      {loading && emails.length === 0 ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-a-accent/30 border-t-transparent" />
        </div>
      ) : emails.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="h-12 w-12 rounded-full bg-a-pressed-fill flex items-center justify-center mb-3">
            <Mail size={20} className="text-a-text-faint" />
          </div>
          {search ? (
            <>
              <p className="text-sm text-a-text-faint">No results for &ldquo;{search}&rdquo;</p>
              <p className="text-xs text-a-text-faint mt-1">Try a different subject, sender, or recipient</p>
            </>
          ) : (
            <>
              <p className="text-sm text-a-text-faint">No emails sent yet</p>
              <p className="text-xs text-a-text-faint mt-1">Go to Compose to send your first email</p>
            </>
          )}
        </div>
      ) : (
        <div className="border border-a-border bg-a-card rounded-xl overflow-hidden">
          <div className={`transition-opacity duration-200 ${loading ? "opacity-40 pointer-events-none select-none" : ""}`}>
          {/* Table Header */}
          <div className="grid grid-cols-[36px_150px_150px_1fr_1fr_40px] gap-3 px-4 py-3 border-b border-a-border text-[10px] uppercase tracking-wider text-a-text-faint font-medium items-center">
            <Checkbox checked={allSelected} onChange={toggleSelectAll} label="Select all" />
            <span>Date</span>
            <span>From</span>
            <span>To</span>
            <span>Subject</span>
            <span></span>
          </div>

          {/* Rows */}
          {emails.map((email) => (
            <div key={email.id}>
              <div
                className="grid grid-cols-[36px_150px_150px_1fr_1fr_40px] gap-3 px-4 py-3 border-b border-a-border hover:bg-a-pressed-fill transition-colors cursor-pointer items-center"
                onClick={() => toggleExpand(email.id)}
              >
                <div onClick={(e) => e.stopPropagation()}>
                  <Checkbox checked={selected.has(email.id)} onChange={() => toggleSelect(email.id)} label={`Select email ${email.subject || ""}`} />
                </div>
                <div>
                  <p className="text-sm text-a-text-muted">{formatDate(email.created_at)}</p>
                  <p className="text-[10px] text-a-text-faint">{formatTime(email.created_at)}</p>
                </div>
                <p className="text-sm text-a-text-muted truncate">{email.from_address}</p>
                <p className="text-sm text-a-text-muted truncate">
                  {email.to_addresses?.join(", ") || "\u2014"}
                </p>
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-sm text-a-text truncate">{email.subject}</p>
                  {Array.isArray(email.attachments) && email.attachments.length > 0 && (
                    <Paperclip size={11} className="text-a-text-faint shrink-0" />
                  )}
                </div>
                <div className="flex items-center justify-center">
                  {expanded === email.id ? (
                    <ChevronUp size={14} className="text-a-text-faint" />
                  ) : (
                    <ChevronDown size={14} className="text-a-text-faint" />
                  )}
                </div>
              </div>

              <AnimatePresence>
                {expanded === email.id && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-b border-a-border overflow-hidden"
                  >
                    <div className="px-5 py-4 bg-a-pressed-fill">
                      <p className="text-[10px] uppercase tracking-wider text-a-text-faint mb-2">Body Preview</p>
                      <div
                        className="text-sm text-a-text-muted prose prose-invert max-w-none [&_a]:text-a-accent [&_a]:underline"
                        dangerouslySetInnerHTML={{ __html: sanitizedBodies.get(email.id) || "<em>No body</em>" }}
                      />
                      {Array.isArray(email.attachments) && email.attachments.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-a-border">
                          <p className="text-[10px] uppercase tracking-wider text-a-text-faint mb-2">Attachments</p>
                          <div className="flex flex-wrap gap-2">
                            {(email.attachments as Array<{ url: string; name: string }>).map((att, i) => (
                              <a
                                key={i}
                                href={att.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 bg-a-pressed-fill text-xs text-a-text-muted px-3 py-1.5 rounded-lg hover:bg-a-pressed-fill transition-colors"
                              >
                                <Paperclip size={11} />
                                {att.name}
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
          </div>

          <Pagination current={page} total={total} pageSize={PAGE_SIZE} loading={loading} onChange={(p) => setFilters({ page: p })} />
        </div>
      )}

      <BulkActionBar
        selectedCount={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={selected.size > 0 ? () => setBulkConfirm("delete") : undefined}
      />

      <ConfirmDialog
        open={bulkConfirm === "delete"}
        title="Delete emails"
        message={`Are you sure you want to delete ${selected.size} email${selected.size !== 1 ? "s" : ""}? This action cannot be undone.`}
        confirmLabel="Delete All"
        destructive
        loading={isDeleting}
        onConfirm={handleBulkDelete}
        onCancel={() => { if (!isDeleting) setBulkConfirm(null); }}
      />
    </div>
  );
}
