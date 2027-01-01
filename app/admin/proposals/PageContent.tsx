"use client";

import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  getLeads,
  createProposal,
  updateProposal,
  deleteProposal,
  sendProposal,
  updateProposalStatus,
  getProposalsPaginated,
  getProposalById,
} from "../actions";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Download } from "lucide-react";
import { formatDate, formatShort } from "@/lib/supabase/admin";
import { useToast } from "../components/ToastContext";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ListSkeleton } from "../components/Skeleton";
import { Pagination } from "../components/Pagination";
import {
  Toolbar,
  FilterChip,
  SortDropdown,
  ClearFiltersButton,
} from "../components/Toolbar";
import { BulkActionBar } from "../components/BulkActionBar";
import { useFilters } from "@/hooks/useFilters";
import { useShortcuts } from "@/hooks/useShortcuts";
import { downloadCSV } from "@/lib/csv-export";
import { sanitizeSearch } from "@/lib/search";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { RecordList } from "../components/RecordList";
import { Mark } from "../components/Row";
import { Sheet } from "../components/Sheet";
import { useOpenOnNew } from "@/hooks/useOpenOnNew";
import { useWide } from "@/hooks/useWide";
import { formatMoney } from "@/lib/utils";
import { initials } from "@/lib/client-color";
import { ProposalDetail, proposalTotal } from "./ProposalDetail";
import { ProposalForm } from "./ProposalForm";
import type { LeadRow, ProposalRow } from "./types";

const PAGE_SIZE = 15;

const statusList = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "viewed", label: "Viewed" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
];

const CSV_COLUMNS = [
  { label: "Title", accessor: (p: ProposalRow) => p.title || "" },
  { label: "Lead Name", accessor: (p: ProposalRow) => p.lead?.name || "" },
  {
    label: "Lead Company",
    accessor: (p: ProposalRow) => p.lead?.company || "",
  },
  { label: "Status", accessor: (p: ProposalRow) => p.status || "" },
  { label: "Created", accessor: (p: ProposalRow) => formatDate(p.created_at) },
];

export default function ProposalsPage() {
  const [proposals, setProposals] = useState<ProposalRow[]>([]);
  const [total, setTotal] = useState(0);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { filters, setFilters, toggleColSort } = useFilters();
  const { search, status: statusFilter, sort, page, col, dir } = filters;
  const [viewProposal, setViewProposal] = useState<ProposalRow | null>(null);
  const searchParams = useSearchParams();
  const deepLinkRef = useRef<string | null>(null);

  // Deep-link (?id=123): open the record's drawer directly — used by the
  // global search palette and shared URLs.
  useEffect(() => {
    const id = searchParams.get("id");
    if (!id || deepLinkRef.current === id) return;
    let cancelled = false;
    getProposalById(id).then((row) => {
      if (!cancelled && row) {
        deepLinkRef.current = id;
        setViewProposal(row as unknown as ProposalRow);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);
  const [editingProposal, setEditingProposal] = useState<ProposalRow | null>(
    null,
  );
  const [showNewProposal, setShowNewProposal] = useState(false);
  const [newLeadId, setNewLeadId] = useState("");
  // From a client page: ?new=1&leadId= opens the form with the client's lead chosen.
  useOpenOnNew(() => {
    setNewLeadId(searchParams.get("leadId") || "");
    setFormResetKey((k) => k + 1);
    setEditingProposal(null);
    setShowNewProposal(true);
  });
  const wide = useWide();
  const [formResetKey, setFormResetKey] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState<string | null>(null);
  const [sending, setSending] = useState<number | null>(null);
  const [editingStatus, setEditingStatus] = useState<number | null>(null);
  const [selected, setSelected] = useState(new Set<number>());
  const [exporting, setExporting] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const router = useRouter();
  const addToast = useToast();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const fetchIdRef = useRef(0);

  const handleCreateInvoice = useCallback(
    (proposal: ProposalRow) => {
      const params = new URLSearchParams();
      if (proposal.id) params.set("proposalId", String(proposal.id));
      if (proposal.lead?.name) params.set("clientName", proposal.lead.name);
      if (proposal.lead?.email) params.set("clientEmail", proposal.lead.email);
      if (proposal.title) params.set("description", proposal.title);
      router.push(
        `/admin/invoices${params.toString() ? `?${params.toString()}` : ""}`,
      );
    },
    [router],
  );

  useEffect(() => {
    fetchData();
  }, [search, statusFilter, sort, page, col, dir]); // eslint-disable-line react-hooks/exhaustive-deps

  // What the form offers. Loaded after the list, which people come here for.
  useEffect(() => {
    getLeads().then(
      (r) => Array.isArray(r) && setLeads(r as unknown as LeadRow[]),
      () => addToast("The lead list could not load.", "error"),
    );
  }, [addToast]);

  useShortcuts(
    useMemo(
      () => ({
        n: () => setShowNewProposal(true),
        "/": () => searchRef.current?.focus(),
      }),
      [],
    ),
  );

  async function fetchData() {
    const fetchId = ++fetchIdRef.current;
    setSelected(new Set());
    setLoading(true);
    const result = (await getProposalsPaginated({
      page,
      pageSize: PAGE_SIZE,
      search,
      status: statusFilter,
      col,
      dir,
      sort,
    })) as unknown as { error?: string; data: ProposalRow[]; total: number };
    if (fetchId !== fetchIdRef.current) return;
    if (result.error) {
      setError(result.error);
    } else {
      setProposals(result.data);
      setTotal(result.total);
    }
    setHasLoaded(true);
    setLoading(false);
  }

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selected.size === proposals.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(proposals.map((p) => p.id)));
    }
  }

  async function handleBulkDelete() {
    const ids = [...selected];
    setIsDeleting(true);
    const results = await Promise.all(ids.map((id) => deleteProposal(id)));
    const firstError = results.find((r) => r?.error);
    if (firstError) {
      addToast(firstError.error || "Failed to delete", "error");
      setBulkConfirm(null);
      setIsDeleting(false);
      return;
    }
    setProposals((prev) => prev.filter((p) => !ids.includes(p.id)));
    setTotal((prev) => Math.max(0, prev - ids.length));
    if (viewProposal && ids.includes(viewProposal.id)) setViewProposal(null);
    addToast(
      `${ids.length} proposal${ids.length > 1 ? "s" : ""} deleted`,
      "success",
    );
    setSelected(new Set());
    setBulkConfirm(null);
    setIsDeleting(false);
  }

  async function handleBulkStatusChange(newStatus: string) {
    const ids = [...selected];
    setBulkLoading(true);
    const results = await Promise.all(
      ids.map((id) => updateProposalStatus(id, newStatus)),
    );
    const firstError = results.find((r) => r?.error);
    if (firstError) {
      addToast(firstError.error || "Failed to update", "error");
      setBulkLoading(false);
      return;
    }
    setProposals((prev) =>
      prev.map((p) => (ids.includes(p.id) ? { ...p, status: newStatus } : p)),
    );
    addToast(
      `${ids.length} proposal${ids.length > 1 ? "s" : ""} updated`,
      "success",
    );
    setSelected(new Set());
    setBulkLoading(false);
  }

  async function handleExportCSV() {
    setExporting(true);
    try {
      const supabase = createClient();
      if (!supabase) return;
      let query = supabase
        .from("proposals")
        .select("*, lead:leads(name, email, phone, company)");
      if (search) {
        query = query.or(
          `title.ilike.%${sanitizeSearch(search)}%,lead.name.ilike.%${sanitizeSearch(search)}%`,
        );
      }
      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }
      const { data } = await query;
      downloadCSV(
        data || [],
        CSV_COLUMNS,
        `proposals-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      addToast("CSV exported", "success");
    } finally {
      setExporting(false);
    }
  }

  function closeForm() {
    setShowNewProposal(false);
    setNewLeadId("");
    setFormResetKey((k) => k + 1);
    window.history.replaceState(null, "", "/admin/proposals");
  }

  async function reopen(id: number) {
    const row = await getProposalById(id);
    if (row) setViewProposal(row as unknown as ProposalRow);
  }

  async function handleCreate(formData: FormData) {
    const result = (await createProposal(formData)) as {
      error?: string;
      id?: number;
    };
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    closeForm();
    addToast("Draft saved", "success");
    fetchData();
    if (result.id) await reopen(result.id);
  }

  async function handleUpdate(formData: FormData) {
    const result = await updateProposal(formData);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    const id = editingProposal?.id;
    setEditingProposal(null);
    addToast("Proposal updated", "success");
    fetchData();
    if (id) await reopen(id);
  }

  async function handleDelete(id: number) {
    setIsDeleting(true);
    const result = await deleteProposal(id);
    if (result?.error) {
      addToast(result.error, "error");
      setDeleteTarget(null);
      setIsDeleting(false);
      return;
    }
    setProposals((prev) => prev.filter((p) => p.id !== id));
    setTotal((prev) => Math.max(0, prev - 1));
    if (viewProposal?.id === id) setViewProposal(null);
    addToast("Proposal deleted", "success");
    setDeleteTarget(null);
    setIsDeleting(false);
  }

  async function handleSend(id: number) {
    setSending(id);
    const result = await sendProposal(id);
    if (result?.error) {
      addToast(result.error, "error");
    } else {
      setProposals((prev) =>
        prev.map((p) =>
          p.id === id
            ? { ...p, status: "sent", sent_at: new Date().toISOString() }
            : p,
        ),
      );
      if (viewProposal?.id === id) {
        setViewProposal((prev) =>
          prev
            ? { ...prev, status: "sent", sent_at: new Date().toISOString() }
            : null,
        );
      }
      addToast("Proposal sent to lead", "success");
    }
    setSending(null);
  }

  async function handleStatusChange(id: number, newStatus: string) {
    setEditingStatus(id);
    const result = await updateProposalStatus(id, newStatus);
    if (result?.error) {
      addToast(result.error, "error");
      setEditingStatus(null);
      return;
    }
    setProposals((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p)),
    );
    if (viewProposal?.id === id) {
      setViewProposal((prev) => (prev ? { ...prev, status: newStatus } : null));
    }
    addToast("Status updated", "success");
    setEditingStatus(null);
  }

  if (loading && !hasLoaded) {
    return <ListSkeleton />;
  }

  if (error) {
    return (
      <div className="p-5 lg:px-11 lg:py-8">
        <div className="border border-a-red/30 bg-a-error-tint p-6 text-center">
          <p className="text-sm text-a-red-text">{error}</p>
        </div>
      </div>
    );
  }

  const hasFilters = search || statusFilter !== "all";

  if (showNewProposal || editingProposal) {
    return (
      <ProposalForm
        key={editingProposal ? `edit-${editingProposal.id}` : formResetKey}
        onClose={() =>
          editingProposal ? setEditingProposal(null) : closeForm()
        }
        onSubmit={editingProposal ? handleUpdate : handleCreate}
        leads={leads}
        proposal={editingProposal}
        initialLeadId={newLeadId}
      />
    );
  }

  const shown = viewProposal ?? (wide ? (proposals[0] ?? null) : null);
  const detail = shown && (
    <ProposalDetail
      key={shown.id}
      proposal={shown}
      onEdit={setEditingProposal}
      onSend={handleSend}
      onDelete={setDeleteTarget}
      onCreateInvoice={handleCreateInvoice}
      onStatusChange={handleStatusChange}
      sending={sending}
      busy={editingStatus === shown.id}
    />
  );

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title="Proposals"
        actions={
          <Button icon={Plus} onClick={() => setShowNewProposal(true)}>
            New proposal
          </Button>
        }
      />
      <div className="grid items-start gap-11 xl:grid-cols-[minmax(0,1fr)_480px]">
        <div className="min-w-0 space-y-5">
          <Toolbar
            search={search}
            onSearchChange={(v) => setFilters({ search: v, page: 1 })}
            searchRef={searchRef}
          >
            <FilterChip
              active={statusFilter === "all"}
              onClick={() => setFilters({ status: "all", page: 1 })}
            >
              All
            </FilterChip>
            {statusList.map((s) => (
              <FilterChip
                key={s.value}
                active={statusFilter === s.value}
                onClick={() => setFilters({ status: s.value, page: 1 })}
              >
                {s.label}
              </FilterChip>
            ))}
            <SortDropdown
              value={sort}
              onChange={(v) => setFilters({ sort: v, page: 1 })}
              label="Sort proposals"
              options={[
                { value: "newest", label: "Newest" },
                { value: "oldest", label: "Oldest" },
                { value: "title", label: "Title" },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              icon={Download}
              loading={exporting}
              onClick={handleExportCSV}
            >
              Export
            </Button>
            <ClearFiltersButton
              onClick={() => setFilters({ search: "", status: "all", page: 1 })}
              visible={!!hasFilters}
            />
          </Toolbar>

          {proposals.length === 0 && !loading ? (
            <EmptyState
              title={hasFilters ? "No proposals match" : "No proposals yet"}
              hint={
                hasFilters
                  ? "Try another search, or clear the filters."
                  : "Write one for a lead, or let the AI make a first draft."
              }
              action={
                !hasFilters && (
                  <Button icon={Plus} onClick={() => setShowNewProposal(true)}>
                    New proposal
                  </Button>
                )
              }
            />
          ) : (
            <div
              className={`transition-opacity duration-200 ${loading ? "pointer-events-none opacity-40" : ""}`}
            >
              <RecordList
                records={proposals.map((p) => {
                  const total = proposalTotal(p);
                  return {
                    id: p.id,
                    mark: <Mark>{initials(p.lead?.name)}</Mark>,
                    title: p.title || "Untitled proposal",
                    note: [
                      p.lead?.name || "No lead",
                      p.sent_at
                        ? `sent ${formatShort(p.sent_at)}`
                        : `written ${formatShort(p.created_at)}`,
                    ].join(", "),
                    status: p.status,
                    end: total ? formatMoney(total, p.currency) : undefined,
                  };
                })}
                currentId={wide ? (shown?.id ?? null) : null}
                onView={(id) =>
                  setViewProposal(proposals.find((p) => p.id === id) ?? null)
                }
                onStatusChange={handleStatusChange}
                editingStatus={editingStatus}
                statusOptions={statusList}
                selected={selected}
                onToggleSelect={toggleSelect}
                onToggleSelectAll={toggleSelectAll}
              />
              <Pagination
                current={page}
                total={total}
                pageSize={PAGE_SIZE}
                loading={loading}
                onChange={(p) => setFilters({ page: p })}
              />
            </div>
          )}
        </div>

        {wide && (
          <section aria-label="Chosen proposal" className="sticky top-8">
            {detail}
          </section>
        )}
      </div>

      {!wide && (
        <Sheet
          open={!!shown}
          onClose={() => setViewProposal(null)}
          title={shown?.title || "Proposal"}
        >
          {detail}
        </Sheet>
      )}

      <BulkActionBar
        selectedCount={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={() => setBulkConfirm("delete")}
        onStatusChange={handleBulkStatusChange}
        statusOptions={statusList}
        loading={bulkLoading}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete proposal"
        message="Are you sure you want to delete this proposal? This action cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={isDeleting}
        onConfirm={() => handleDelete(deleteTarget!)}
        onCancel={() => {
          if (!isDeleting) setDeleteTarget(null);
        }}
      />
      <ConfirmDialog
        open={bulkConfirm === "delete"}
        title="Delete proposals"
        message={`Are you sure you want to delete ${selected.size} proposal${selected.size !== 1 ? "s" : ""}? This action cannot be undone.`}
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
