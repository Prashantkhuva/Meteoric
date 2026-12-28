"use client";

import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  getLeads, createProposal, updateProposal, deleteProposal, sendProposal, updateProposalStatus, getProposalsPaginated, ensureShareToken, getProposalById,
} from "../actions";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import {
  X, Plus, Eye, Trash2, Send, FileText, Calendar, Pencil,
  MessageCircle, Download, ChevronUp, ChevronDown, Printer,
  CheckCircle2, XCircle,
} from "lucide-react";
import { formatDate } from "@/lib/supabase/admin";
import { useToast } from "../components/ToastContext";
import { StatusSelect } from "../components/StatusSelect";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Pagination } from "../components/Pagination";
import { Toolbar, FilterChip, SortDropdown, ClearFiltersButton } from "../components/Toolbar";
import { BulkActionBar } from "../components/BulkActionBar";
import { IconButton } from "../components/IconButton";
import { FormField } from "../components/FormField";
import { useFilters } from "@/hooks/useFilters";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useShortcuts } from "@/hooks/useShortcuts";
import { downloadCSV } from "@/lib/csv-export";
import { sanitizeSearch } from "@/lib/search";
import { getSiteUrl } from "@/config/site-url";
import Checkbox from "../components/Checkbox";
import { RichEditor } from "../components/RichEditor";

const PAGE_SIZE = 15;

const statusList = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "viewed", label: "Viewed" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
];

interface ProposalLeadRef {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
}

interface TipTapNode {
  type?: string;
  text?: string;
  attrs?: { level?: number; href?: string };
  marks?: { type?: string; attrs?: { href?: string } }[];
  content?: TipTapNode[];
}

interface PricingLine {
  description?: string;
  quantity?: number;
  rate?: number;
  amount?: number;
}

interface LineItem {
  description: string;
  quantity: number;
  rate: number;
}

interface ProposalRow {
  id: number;
  title: string | null;
  status: string | null;
  lead_id: number | null;
  content: string | TipTapNode | null;
  pricing: string | PricingLine[] | null;
  timeline: string | null;
  terms: string | null;
  currency: string | null;
  created_at: string | null;
  sent_at: string | null;
  share_token: string | null;
  lead?: ProposalLeadRef | null;
}

interface LeadRow {
  id: number;
  name?: string | null;
  email?: string | null;
  company?: string | null;
  follow_up_at?: string | null;
  notes?: string | null;
}

interface SortIconProps {
  column: string;
  col?: string;
  dir?: string;
}

interface DesktopTableProps {
  items: ProposalRow[];
  onView: (p: ProposalRow) => void;
  onEdit: (p: ProposalRow) => void;
  onSend: (id: number) => void;
  onDelete: (id: number) => void;
  onStatusChange: (id: number, status: string) => void;
  editingStatus?: number | null;
  sending?: number | null;
  selected: Set<number>;
  onToggleSelect: (id: number) => void;
  onToggleSelectAll: () => void;
  col?: string;
  dir?: string;
  onColSort: (col: string) => void;
}

interface MobileCardsProps {
  items: ProposalRow[];
  onView: (p: ProposalRow) => void;
  onEdit: (p: ProposalRow) => void;
  onSend: (id: number) => void;
  onDelete: (id: number) => void;
  onStatusChange: (id: number, status: string) => void;
  editingStatus?: number | null;
  sending?: number | null;
  selected: Set<number>;
  onToggleSelect: (id: number) => void;
}

interface ProposalFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (formData: FormData) => void | Promise<void>;
  leads: LeadRow[];
  proposal?: ProposalRow | null;
  title: string;
  initialLeadId?: string;
}

interface ProposalDetailDrawerProps {
  proposal?: ProposalRow | null;
  onClose: () => void;
  onEdit: (p: ProposalRow) => void;
  onSend: (id: number) => void;
  onDelete: (id: number) => void;
  onCreateInvoice?: (p: ProposalRow) => void;
  onStatusChange: (id: number, status: string) => Promise<void> | void;
  sending?: number | null;
}

function statusColor(status: string | null | undefined) {
  const map: Record<string, string> = {
    draft: "text-a-text-faint bg-a-pressed-fill border-a-border",
    sent: "text-a-sky-text bg-a-sky-tint border-a-sky/30",
    viewed: "text-a-amber-text bg-a-amber-tint border-a-amber/30",
    accepted: "text-a-emerald-text bg-a-success-tint border-a-emerald/30",
    rejected: "text-a-red-text bg-a-error-tint border-a-red/30",
  };
  return map[status || ""] || "text-a-text-faint bg-a-pressed-fill border-a-border";
}

const CSV_COLUMNS = [
  { label: "Title", accessor: (p: ProposalRow) => p.title || "" },
  { label: "Lead Name", accessor: (p: ProposalRow) => p.lead?.name || "" },
  { label: "Lead Company", accessor: (p: ProposalRow) => p.lead?.company || "" },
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
    return () => { cancelled = true; };
  }, [searchParams]);
  const [editingProposal, setEditingProposal] = useState<ProposalRow | null>(null);
  // From a client page: ?new=1&leadId= opens the form with the client's lead chosen.
  const [showNewProposal, setShowNewProposal] = useState(() => searchParams.get("new") === "1");
  const [newLeadId] = useState(() => searchParams.get("leadId") || "");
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

  const handleCreateInvoice = useCallback((proposal: ProposalRow) => {
    const params = new URLSearchParams();
    if (proposal.id) params.set("proposalId", String(proposal.id));
    if (proposal.lead?.name) params.set("clientName", proposal.lead.name);
    if (proposal.lead?.email) params.set("clientEmail", proposal.lead.email);
    if (proposal.title) params.set("description", proposal.title);
    router.push(`/admin/invoices${params.toString() ? `?${params.toString()}` : ""}`);
  }, [router]);

  useEffect(() => {
    fetchData();
  }, [search, statusFilter, sort, page, col, dir]); // eslint-disable-line react-hooks/exhaustive-deps

  useShortcuts(
    useMemo(() => ({
      "n": () => setShowNewProposal(true),
      "/": () => searchRef.current?.focus(),
      "Escape": () => { if (viewProposal) setViewProposal(null); if (showNewProposal) setShowNewProposal(false); },
    }), [viewProposal, showNewProposal])
  );

  async function fetchData() {
    const fetchId = ++fetchIdRef.current;
    setSelected(new Set());
    setLoading(true);
    const [result, leadsRes] = (await Promise.all([
      getProposalsPaginated({ page, pageSize: PAGE_SIZE, search, status: statusFilter, col, dir, sort }),
      getLeads().catch(() => []),
    ])) as unknown as [{ error?: string; data: ProposalRow[]; total: number }, LeadRow[]];
    if (fetchId !== fetchIdRef.current) return;
    if (result.error) { setError(result.error); }
    else { setProposals(result.data); setTotal(result.total); }
    setLeads(leadsRes);
    setHasLoaded(true);
    setLoading(false);
  }

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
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
    addToast(`${ids.length} proposal${ids.length > 1 ? "s" : ""} deleted`, "success");
    setSelected(new Set());
    setBulkConfirm(null);
    setIsDeleting(false);
  }

  async function handleBulkStatusChange(newStatus: string) {
    const ids = [...selected];
    setBulkLoading(true);
    const results = await Promise.all(ids.map((id) => updateProposalStatus(id, newStatus)));
    const firstError = results.find((r) => r?.error);
    if (firstError) {
      addToast(firstError.error || "Failed to update", "error");
      setBulkLoading(false);
      return;
    }
    setProposals((prev) => prev.map((p) => ids.includes(p.id) ? { ...p, status: newStatus } : p));
    addToast(`${ids.length} proposal${ids.length > 1 ? "s" : ""} updated`, "success");
    setSelected(new Set());
    setBulkLoading(false);
  }

  async function handleExportCSV() {
    setExporting(true);
    try {
      const supabase = createClient();
      if (!supabase) return;
      let query = supabase.from("proposals").select("*, lead:leads(name, email, phone, company)");
      if (search) { query = query.or(`title.ilike.%${sanitizeSearch(search)}%,lead.name.ilike.%${sanitizeSearch(search)}%`); }
      if (statusFilter !== "all") { query = query.eq("status", statusFilter); }
      const { data } = await query;
      downloadCSV(data || [], CSV_COLUMNS, `proposals-${new Date().toISOString().slice(0, 10)}.csv`);
      addToast("CSV exported", "success");
    } finally {
      setExporting(false);
    }
  }

  async function handleCreate(formData: FormData) {
    const result = await createProposal(formData);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    setShowNewProposal(false);
    addToast("Proposal created", "success");
    fetchData();
  }

  async function handleUpdate(formData: FormData) {
    const result = await updateProposal(formData);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    setEditingProposal(null);
    addToast("Proposal updated", "success");
    fetchData();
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

  function handleEdit(proposal: ProposalRow) {
    setEditingProposal(proposal);
    setViewProposal(null);
  }

  async function handleSend(id: number) {
    setSending(id);
    const result = await sendProposal(id);
    if (result?.error) {
      addToast(result.error, "error");
    } else {
      setProposals((prev) => prev.map((p) => (p.id === id ? { ...p, status: "sent", sent_at: new Date().toISOString() } : p)));
      if (viewProposal?.id === id) {
        setViewProposal((prev) => prev ? { ...prev, status: "sent", sent_at: new Date().toISOString() } : null);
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
    setProposals((prev) => prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p)));
    if (viewProposal?.id === id) {
      setViewProposal((prev) => prev ? { ...prev, status: newStatus } : null);
    }
    addToast("Status updated", "success");
    setEditingStatus(null);
  }

  if (loading && !hasLoaded) {
    return (
      <div className="flex items-center justify-center h-64 p-6 lg:p-8">
        <div className="flex items-center gap-3 text-a-text-muted">
          <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
          <span className="text-sm">Loading proposals...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 lg:p-8">
        <div className="border border-a-red/30 bg-a-error-tint p-6 text-center">
          <p className="text-sm text-a-red-text">{error}</p>
        </div>
      </div>
    );
  }

  const hasFilters = search || statusFilter !== "all";

  return (
    <div className="p-5 lg:p-8 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[30px] font-semibold tracking-tight text-a-text leading-tight">Proposals</h1>
          <p className="mt-1 text-sm text-a-text-muted tabular-nums">{total} proposal{total !== 1 ? "s" : ""}</p>
        </div>
        <button
          onClick={() => setShowNewProposal(true)}
          className="inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
        >
          <Plus size={15} />
          New Proposal
        </button>
      </div>

      <Toolbar search={search} onSearchChange={(v) => setFilters({ search: v, page: 1 })} resultCount={total} searchRef={searchRef}>
        <button
          onClick={handleExportCSV}
          disabled={exporting}
          className="rounded-full border border-a-border bg-transparent px-3 py-1 text-xs text-a-text-faint hover:text-a-text-muted transition-colors disabled:opacity-40 disabled:pointer-events-none"
          aria-label="Export CSV"
        >
          {exporting ? (
            <div className="h-3 w-3 animate-spin rounded-full border border-a-border border-t-a-accent inline mr-1" />
          ) : (
            <Download size={12} className="inline mr-1" />
          )}
          CSV
        </button>
        <ClearFiltersButton onClick={() => setFilters({ search: "", status: "all", page: 1 })} visible={hasFilters} />
        <FilterChip active={statusFilter === "all"} onClick={() => setFilters({ status: "all", page: 1 })}>All</FilterChip>
        {statusList.map((s) => (
          <FilterChip key={s.value} active={statusFilter === s.value} onClick={() => setFilters({ status: s.value, page: 1 })}>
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
      </Toolbar>

      {proposals.length === 0 && !loading ? (
        <div className="border border-a-border bg-a-card p-12 text-center rounded-a-md">
          <p className="text-sm text-a-text-muted">
            {hasFilters ? "No proposals match your filters" : "No proposals yet \u2014 create your first proposal to get started"}
          </p>
          {!hasFilters && (
            <button
              onClick={() => setShowNewProposal(true)}
              className="mt-4 inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
            >
              <Plus size={15} />
              New Proposal
            </button>
          )}
        </div>
      ) : (
        <>
          {proposals.length > 0 && (
            <div className={`relative transition-opacity duration-200 ${loading ? "opacity-40 pointer-events-none select-none" : ""}`}>
              <DesktopTable
                items={proposals}
                onView={setViewProposal}
                onEdit={setEditingProposal}
                onSend={handleSend}
                onDelete={setDeleteTarget}
                onStatusChange={handleStatusChange}
                editingStatus={editingStatus}
                sending={sending}
                selected={selected}
                onToggleSelect={toggleSelect}
                onToggleSelectAll={toggleSelectAll}
                col={col}
                dir={dir}
                onColSort={toggleColSort}
              />
              <MobileCards
                items={proposals}
                onView={setViewProposal}
                onEdit={setEditingProposal}
                onSend={handleSend}
                onDelete={setDeleteTarget}
                onStatusChange={handleStatusChange}
                editingStatus={editingStatus}
                sending={sending}
                selected={selected}
                onToggleSelect={toggleSelect}
              />
            </div>
          )}
          <Pagination current={page} total={total} pageSize={PAGE_SIZE} loading={loading} onChange={(p) => setFilters({ page: p })} />
        </>
      )}

      <BulkActionBar
        selectedCount={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={selected.size > 0 ? () => setBulkConfirm("delete") : undefined}
        onStatusChange={handleBulkStatusChange}
        statusOptions={statusList}
        loading={bulkLoading}
      />

      <ProposalFormModal
        key={formResetKey}
        open={showNewProposal}
        onClose={() => { setShowNewProposal(false); setFormResetKey(k => k + 1); }}
        onSubmit={handleCreate}
        leads={leads}
        initialLeadId={newLeadId}
        title="New Proposal"
      />

      {editingProposal && (
        <ProposalFormModal
          open={!!editingProposal}
          onClose={() => setEditingProposal(null)}
          onSubmit={handleUpdate}
          leads={leads}
          proposal={editingProposal}
          title="Edit Proposal"
        />
      )}

      <ProposalDetailDrawer
        proposal={viewProposal}
        onClose={() => setViewProposal(null)}
        onEdit={handleEdit}
        onSend={handleSend}
        onDelete={(id) => { setDeleteTarget(id); setViewProposal(null); }}
        onCreateInvoice={handleCreateInvoice}
        onStatusChange={handleStatusChange}
        sending={sending}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete proposal"
        message="Are you sure you want to delete this proposal? This action cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={isDeleting}
        onConfirm={() => handleDelete(deleteTarget!)}
        onCancel={() => { if (!isDeleting) setDeleteTarget(null) }}
      />
      <ConfirmDialog
        open={bulkConfirm === "delete"}
        title="Delete proposals"
        message={`Are you sure you want to delete ${selected.size} proposal${selected.size !== 1 ? "s" : ""}? This action cannot be undone.`}
        confirmLabel="Delete All"
        destructive
        loading={isDeleting}
        onConfirm={handleBulkDelete}
        onCancel={() => { if (!isDeleting) setBulkConfirm(null) }}
      />
    </div>
  );
}

function SortIcon({ column, col, dir }: SortIconProps) {
  if (col !== column) return null;
  return dir === "asc" ? (
    <ChevronUp size={11} className="inline ml-0.5 text-a-accent" />
  ) : (
    <ChevronDown size={11} className="inline ml-0.5 text-a-accent" />
  );
}

function DesktopTable({ items, onView, onEdit, onSend, onDelete, onStatusChange, editingStatus, sending, selected, onToggleSelect, onToggleSelectAll, col, dir, onColSort }: DesktopTableProps) {
  const allSelected = items.length > 0 && selected.size === items.length;

  return (
    <div className="hidden sm:block border border-a-border bg-a-card overflow-x-auto rounded-a-md">
      <table className="w-full text-left text-sm min-w-max">
        <thead>
          <tr className="border-b border-a-border">
            <th className="px-5 py-3.5 w-10">
              <Checkbox
                checked={allSelected}
                onChange={onToggleSelectAll}
                label="Select all"
              />
            </th>
            <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("title")}>
              Title<SortIcon column="title" col={col} dir={dir} />
            </th>
            <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Lead</th>
            <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("status")}>
              Status<SortIcon column="status" col={col} dir={dir} />
            </th>
            <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("created_at")}>
              Created<SortIcon column="created_at" col={col} dir={dir} />
            </th>
            <th className="px-5 py-3.5 text-right text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id} className="border-b border-a-border transition-colors hover:bg-a-pressed-fill last:border-0">
              <td className="px-5 py-3.5">
                <Checkbox
                  checked={selected.has(p.id)}
                  onChange={() => onToggleSelect(p.id)}
                  label={`Select ${p.title || "proposal"}`}
                />
              </td>
              <td className="px-5 py-3.5">
                <button
                  onClick={() => onView(p)}
                  className="text-left text-sm text-a-text font-medium transition-colors hover:text-a-accent"
                >
                  {p.title}
                </button>
              </td>
              <td className="px-5 py-3.5">
                {p.lead ? (
                  <div>
                    <span className="text-sm text-a-text-muted">{p.lead.name}</span>
                    {p.lead.company && (
                      <span className="block text-xs text-a-text-muted">{p.lead.company}</span>
                    )}
                  </div>
                ) : (
                  <span className="text-sm text-a-text-muted">—</span>
                )}
              </td>
              <td className="px-5 py-3.5">
                <StatusSelect
                  value={p.status}
                  onChange={(val) => onStatusChange(p.id, val)}
                  disabled={editingStatus === p.id}
                  options={statusList}
                />
              </td>
              <td className="px-5 py-3.5 text-xs text-a-text-muted tabular-nums">
                <span className="flex items-center gap-1.5">
                  <Calendar size={11} className="text-a-text-muted" />
                  {formatDate(p.created_at)}
                </span>
              </td>
              <td className="px-5 py-3.5 text-right">
                <div className="flex items-center justify-end gap-0.5">
                  <IconButton onClick={() => onView(p)} icon={Eye} label="View details" />
                  {p.lead?.phone && (
                    <IconButton
onClick={async () => {
                const t = p.share_token || (await ensureShareToken("proposal", p.id) as unknown as { token?: string | null }).token;
                const pdfUrl = t ? `${getSiteUrl()}/api/pdf/proposal/${p.id}?token=${t}` : "";
                window.open(`https://wa.me/${p.lead!.phone!.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Hi ${p.lead!.name}!\n\nI've sent you a proposal: ${p.title}\n\nView proposal:\n${pdfUrl || "Check your email for the PDF."}\n\nLet me know if you have any questions!`)}`, "_blank")}
              }
                      icon={MessageCircle}
                      label="Share via WhatsApp"
                      className="text-a-emerald-text hover:text-a-emerald-text hover:bg-a-success-tint"
                    />
                  )}
                  <IconButton onClick={() => window.open(`/preview/proposal/${p.id}`, "_blank")} icon={Printer} label="Print / PDF" className="text-a-text-faint hover:text-a-text-muted" />
                  <IconButton
                    onClick={() => onEdit(p)}
                    icon={Pencil}
                    label="Edit proposal"
                    className="text-a-text-faint hover:text-a-text-muted"
                  />
                  {p.status === "draft" && (
                    <IconButton
                      onClick={() => onSend(p.id)}
                      disabled={sending === p.id}
                      icon={Send}
                      label="Send proposal"
                      className="text-a-accent hover:text-a-accent hover:bg-a-accent/[0.04]"
                    />
                  )}
                  <IconButton
                    onClick={() => onDelete(p.id)}
                    icon={Trash2}
                    label="Delete proposal"
                    className="text-a-red-text hover:text-a-red-text hover:bg-a-error-tint"
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MobileCards({ items, onView, onEdit, onSend, onDelete, onStatusChange, editingStatus, sending, selected, onToggleSelect }: MobileCardsProps) {
  return (
    <div className="sm:hidden space-y-3">
      {items.map((p) => (
        <div key={p.id} className="border border-a-border bg-a-card p-4 rounded-a-md">
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <Checkbox
                checked={selected.has(p.id)}
                onChange={() => onToggleSelect(p.id)}
                label={`Select ${p.title || "proposal"}`}
              />
              <div className="min-w-0">
                <button
                  onClick={() => onView(p)}
                  className="text-sm font-medium text-a-text hover:text-a-accent transition-colors text-left"
                >
                  {p.title}
                </button>
                {p.lead && (
                  <p className="text-xs text-a-text-muted mt-0.5">{p.lead.name}{p.lead.company ? ` \u2022 ${p.lead.company}` : ""}</p>
                )}
              </div>
            </div>
            <StatusSelect
              value={p.status}
              onChange={(val) => onStatusChange(p.id, val)}
              disabled={editingStatus === p.id}
              options={statusList}
            />
          </div>
          <div className="flex items-center justify-between mt-3">
            <span className="text-[10px] text-a-text-muted tabular-nums">{formatDate(p.created_at)}</span>
            <div className="flex items-center gap-1">
              <IconButton onClick={() => onView(p)} icon={Eye} label="View details" />
              {p.lead?.phone && (
                <IconButton
                  onClick={async () => {
                    const t = p.share_token || (await ensureShareToken("proposal", p.id) as unknown as { token?: string | null }).token;
                    const pdfUrl = t ? `${getSiteUrl()}/api/pdf/proposal/${p.id}?token=${t}` : "";
                    window.open(`https://wa.me/${p.lead!.phone!.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Hi ${p.lead!.name}!\n\nI've sent you a proposal: ${p.title}\n\nView proposal:\n${pdfUrl || "Check your email for the PDF."}\n\nLet me know if you have any questions!`)}`, "_blank")}
                  }
                  icon={MessageCircle}
                  label="Share via WhatsApp"
                  className="text-a-emerald-text hover:text-a-emerald-text hover:bg-a-success-tint"
                />
              )}
              <IconButton onClick={() => window.open(`/preview/proposal/${p.id}`, "_blank")} icon={Printer} label="Print / PDF" />
              <IconButton onClick={() => onEdit(p)} icon={Pencil} label="Edit proposal" />
              {p.status === "draft" && (
                <IconButton
                  onClick={() => onSend(p.id)}
                  disabled={sending === p.id}
                  icon={Send}
                  label="Send proposal"
                  className="text-a-accent hover:text-a-accent hover:bg-a-accent/[0.04]"
                />
              )}
              <IconButton
                onClick={() => onDelete(p.id)}
                icon={Trash2}
                label="Delete proposal"
                className="text-a-red-text hover:text-a-red-text hover:bg-a-error-tint"
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ProposalFormModal({ open, onClose, onSubmit, leads, proposal, title, initialLeadId }: ProposalFormModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [content, setContent] = useState(proposal?.content ?? null);
  const [titleVal, setTitleVal] = useState(proposal?.title || "");
  const [timelineVal, setTimelineVal] = useState(proposal?.timeline || "");
  const [termsVal, setTermsVal] = useState(proposal?.terms || "");
  const [leadId, setLeadId] = useState<string | number>(proposal?.lead_id || initialLeadId || "");
  const [items, setItems] = useState<LineItem[]>(
    proposal?.pricing
      ? ((typeof proposal.pricing === "string" ? JSON.parse(proposal.pricing) : proposal.pricing) as PricingLine[]).map((p) => ({
          description: p.description || "",
          quantity: p.quantity || 1,
          rate: p.rate || p.amount || 0,
        }))
      : []
  );
  const [currency, setCurrency] = useState(proposal?.currency || "USD");
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const addToast = useToast();
  const trapRef = useFocusTrap(open);

  const CURRENCIES = [
    { code: "USD", symbol: "$" },
    { code: "EUR", symbol: "\u20AC" },
    { code: "GBP", symbol: "\u00A3" },
    { code: "INR", symbol: "\u20B9" },
    { code: "AED", symbol: "AED" },
  ];
  const currencySymbol = CURRENCIES.find((c) => c.code === currency)?.symbol || "$";
  const subtotal = items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0), 0);

  useEffect(() => {
    if (open) {
      const handleEscape = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [open, onClose]);

  async function handleGenerate() {
    if (!leadId) return;
    setGenerating(true);
    try {
      const { generateProposalDraft } = await import("../actions");
      const draft = (await generateProposalDraft(leadId)) as unknown as { title?: string | null; timeline?: string | null; terms?: string | null; content?: string | null; pricing?: PricingLine[] | null };
      setTitleVal(draft.title || "");
      setTimelineVal(draft.timeline || "");
      setTermsVal(draft.terms || "");
      if (draft.content) setContent(draft.content);
      if (draft.pricing) {
        setItems(draft.pricing.map((p) => ({
          description: p.description || "",
          quantity: p.quantity || 1,
          rate: p.rate || p.amount || 0,
        })));
      }
    } catch (err) {
      addToast((err as Error)?.message || "AI proposal generation failed", "error");
    }
    setGenerating(false);
  }

  function addItem() {
    setItems((prev) => [...prev, { description: "", quantity: 1, rate: 0 }]);
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function updateItem(index: number, field: string, value: string | number) {
    setItems((prev) => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    const fd = new FormData(e.target as HTMLFormElement);
    fd.set("content", JSON.stringify(content));
    const validItems = items.filter((i) => i.description.trim() || (Number(i.rate) || 0) > 0);
    if (validItems.length > 0) fd.set("pricing", JSON.stringify(validItems));
    fd.set("currency", currency);
    if (proposal) fd.set("id", String(proposal.id));
    await onSubmit(fd);
    setSubmitting(false);
  }

  const scrollRef = useRef<HTMLDivElement | null>(null);

  function handleWheel(e: React.WheelEvent) {
    const el = scrollRef.current;
    if (!el) return;
    const atTop = el.scrollTop === 0;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    if ((atTop && e.deltaY < 0) || (atBottom && e.deltaY > 0)) return;
    el.scrollTop += e.deltaY;
    e.preventDefault();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="proposal-form-title">
      <div className="absolute inset-0 bg-a-overlay-scrim" onClick={onClose} />
      <div ref={(el) => { (trapRef as { current: HTMLDivElement | null }).current = el; scrollRef.current = el }} onWheel={handleWheel} className="relative w-full max-w-2xl max-h-full overflow-y-auto border border-a-border bg-a-card shadow-a-float rounded-a-md">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-a-border bg-a-card px-6 py-4">
          <h2 id="proposal-form-title" className="text-lg font-semibold tracking-tight text-a-text">{title}</h2>
          <button
            onClick={onClose}
            className="p-1.5 text-a-text-faint hover:text-a-text-muted transition-colors hover:bg-a-pressed-fill"
            aria-label="Close dialog"
          >
            <X size={16} />
          </button>
        </div>
        <div className="px-6 py-5">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Title" name="title" placeholder="Web Development Proposal" value={titleVal} onChange={(e) => setTitleVal(e.target.value)} required />
              <div>
                <label htmlFor="field-lead_id" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Lead
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="field-lead_id"
                    name="lead_id"
                    value={leadId}
                    onChange={(e) => setLeadId(e.target.value)}
                    className="flex-1 border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                    style={{ colorScheme: "dark" }}
                  >
                    <option value="">No lead linked</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>{l.name}{l.company ? ` (${l.company})` : ""}</option>
                    ))}
                  </select>
                  {!proposal && (
                    <button
                      type="button"
                      onClick={handleGenerate}
                      disabled={generating || !leadId}
                      className="shrink-0 border border-a-accent/30 bg-a-accent-soft px-3 py-2.5 text-xs font-medium text-a-accent transition-all hover:bg-a-accent-soft hover:text-a-accent disabled:opacity-30"
                    >
                      {generating ? "Generating..." : "AI Generate"}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                Proposal Content
              </label>
              <RichEditor
                content={proposal?.content || null}
                onChange={setContent}
                placeholder="Start writing your proposal..."
              />
            </div>

            <div>
              <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                Line Items
              </label>
              <div className="border border-a-border bg-a-input-fill p-3 space-y-2 rounded-a-md">
                {items.length === 0 && (
                  <p className="text-xs text-a-text-muted py-2">No line items yet.</p>
                )}
                {items.map((item, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <input
                      type="text"
                      placeholder="Description"
                      value={item.description}
                      onChange={(e) => updateItem(i, "description", e.target.value)}
                      className="flex-1 border border-a-border bg-a-input-fill px-3 py-2 text-xs text-a-text outline-none focus:border-a-accent/30 rounded-a-md"
                    />
                    <input
                      type="number"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => updateItem(i, "quantity", Number(e.target.value))}
                      className="w-16 border border-a-border bg-a-input-fill px-3 py-2 text-xs text-a-text outline-none focus:border-a-accent/30 rounded-a-md"
                    />
                    <input
                      type="number"
                      placeholder="Rate"
                      value={item.rate}
                      onChange={(e) => updateItem(i, "rate", Number(e.target.value))}
                      className="w-20 border border-a-border bg-a-input-fill px-3 py-2 text-xs text-a-text outline-none focus:border-a-accent/30 rounded-a-md"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(i)}
                      className="shrink-0 p-2 text-a-text-muted hover:text-a-red-text transition-colors"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addItem}
                  className="border border-a-accent/30 bg-a-accent-soft px-3 py-2 text-xs font-medium text-a-accent transition-all hover:bg-a-accent-soft hover:text-a-accent"
                >
                  + Add Line Item
                </button>
                {items.length > 0 && (
                  <div className="flex justify-end pt-2 border-t border-a-border mt-2">
                    <span className="text-xs text-a-text-muted">
                      Subtotal: <span className="text-a-text font-medium">{currencySymbol}{subtotal.toLocaleString()}</span>
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="field-currency" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Currency
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setCurrencyOpen(!currencyOpen)}
                    className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text text-left flex items-center justify-between transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                    style={{ colorScheme: "dark" }}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-a-text-muted">{currencySymbol}</span>
                      <span>{currency}</span>
                    </span>
                    <span className="text-a-text-muted text-xs">▾</span>
                  </button>
                  {currencyOpen && (
                    <div className="absolute top-full left-0 mt-1 w-full bg-a-card border border-a-border overflow-hidden z-20 rounded-a-md">
                      {CURRENCIES.map((c) => (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => { setCurrency(c.code); setCurrencyOpen(false); }}
                          className={`w-full px-3.5 py-2 text-xs text-left flex items-center gap-2 hover:bg-a-pressed-fill transition-colors ${currency === c.code ? "text-a-accent" : "text-a-text-muted"}`}
                        >
                          <span className="text-a-text-muted w-6">{c.symbol}</span>
                          <span>{c.code}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="field-timeline" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                Timeline
              </label>
              <textarea
                id="field-timeline"
                name="timeline"
                rows={2}
                placeholder="e.g. 4-6 weeks from project start"
                value={timelineVal}
                onChange={(e) => setTimelineVal(e.target.value)}
                className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none resize-none rounded-a-md"
              />
            </div>

            <div>
              <label htmlFor="field-terms" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                Terms & Conditions
              </label>
              <textarea
                id="field-terms"
                name="terms"
                rows={3}
                placeholder="Payment terms, revision policy, etc."
                value={termsVal}
                onChange={(e) => setTermsVal(e.target.value)}
                className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none resize-none rounded-a-md"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 border border-a-border px-4 py-2.5 text-xs font-medium text-a-text-muted transition-all hover:bg-a-pressed-fill hover:text-a-text rounded-a-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97] disabled:opacity-50"
              >
                {submitting ? "Saving..." : proposal ? "Save Changes" : "Create Proposal"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function ProposalDetailDrawer({ proposal, onClose, onEdit, onSend, onDelete, onCreateInvoice, onStatusChange, sending }: ProposalDetailDrawerProps) {
  const trapRef = useFocusTrap(!!proposal);
  const [statusLoading, setStatusLoading] = useState(false);

  useEffect(() => {
    if (!proposal) return;
    function handleKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [proposal, onClose]);

  if (!proposal) return null;

  return (
    <AnimatePresence>
      {proposal && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-a-overlay-scrim"
            onClick={onClose}
          />
          <motion.div
            ref={trapRef}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="fixed right-0 top-0 z-50 h-full w-full max-w-2xl border-l border-a-border bg-a-card shadow-a-float overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="proposal-detail-title"
          >
            <div className="sticky top-0 flex items-center justify-between border-b border-a-border bg-a-card px-6 py-4 z-10">
              <h2 id="proposal-detail-title" className="text-base font-semibold tracking-tight text-a-text">
                {proposal.title}
              </h2>
              <button
                onClick={onClose}
                className="p-1.5 text-a-text-faint hover:text-a-text-muted transition-colors hover:bg-a-pressed-fill"
                aria-label="Close panel"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="flex items-center justify-between">
                <span className={`inline-flex items-center px-3 py-1 text-xs font-semibold border ${statusColor(proposal.status)}`}>
                  {statusList.find((s) => s.value === proposal.status)?.label || proposal.status}
                </span>
                {proposal.sent_at && (
                  <span className="flex items-center gap-1.5 text-[10px] text-a-text-muted tabular-nums">
                    <Send size={11} />
                    Sent {formatDate(proposal.sent_at)}
                  </span>
                )}
              </div>

              {proposal.lead && (
                <div className="flex items-center gap-3 pb-4 border-b border-a-border">
                  <div className="flex h-10 w-10 items-center justify-center text-sm font-bold border border-a-accent/30 bg-a-accent-soft text-a-accent">
                    {proposal.lead.name?.charAt(0)?.toUpperCase() || "?"}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-a-text">{proposal.lead.name}</p>
                    {proposal.lead.email && (
                      <a href={`mailto:${proposal.lead.email}`} className="text-xs text-a-text-muted hover:text-a-accent transition-colors">
                        {proposal.lead.email}
                      </a>
                    )}
                    {proposal.lead.company && (
                      <span className="block text-xs text-a-text-muted">{proposal.lead.company}</span>
                    )}
                  </div>
                </div>
              )}

              {proposal.content && renderContent(proposal.content)}

              {proposal.timeline && (
                <div className="border border-a-border bg-a-card shadow-a-card p-4 rounded-a-lg">
                  <p className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-1">Timeline</p>
                  <p className="text-sm text-a-text-muted whitespace-pre-wrap">{proposal.timeline}</p>
                </div>
              )}

              {proposal.terms && (
                <div className="border border-a-border bg-a-card shadow-a-card p-4 rounded-a-lg">
                  <p className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-1">Terms & Conditions</p>
                  <p className="text-sm text-a-text-muted whitespace-pre-wrap">{proposal.terms}</p>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-[10px] text-a-text-muted tabular-nums">
                <Calendar size={11} />
                Created {formatDate(proposal.created_at)}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto border-t border-a-border pt-4">
                <button
                  onClick={() => window.open(`/preview/proposal/${proposal.id}`, "_blank")}
                  className="inline-flex items-center gap-2 border border-a-border px-4 py-2.5 text-xs font-medium text-a-text-muted transition-all hover:bg-a-pressed-fill hover:text-a-text rounded-a-md"
                >
                  <Printer size={13} />
                  Print / PDF
                </button>
                {proposal.lead?.phone && (
                  <button
                    onClick={async () => {
                      const t = proposal.share_token || (await ensureShareToken("proposal", proposal.id) as unknown as { token?: string | null }).token;
                      const pdfUrl = t ? `${getSiteUrl()}/api/pdf/proposal/${proposal.id}?token=${t}` : "";
                      window.open(`https://wa.me/${proposal.lead!.phone!.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Hi ${proposal.lead!.name}!\n\nI've sent you a proposal: ${proposal.title}\n\nView proposal:\n${pdfUrl || "Check your email for the PDF."}\n\nLet me know if you have any questions!`)}`, "_blank")}
                    }
                    className="inline-flex items-center gap-2 border border-a-emerald/30 px-4 py-2.5 text-xs font-semibold text-a-emerald-text transition-all hover:bg-a-success-tint"
                  >
                    <MessageCircle size={13} />
                    WhatsApp
                  </button>
                )}
                {onCreateInvoice && (
                  <button
                    onClick={() => onCreateInvoice(proposal)}
                    className="inline-flex items-center gap-2 border border-a-accent/30 px-4 py-2.5 text-xs font-semibold text-a-accent transition-all hover:bg-a-accent/[0.04]"
                  >
                    <FileText size={13} />
                    Create Invoice
                  </button>
                )}
                <button
                  onClick={() => onEdit(proposal)}
                  className="inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
                >
                  <Pencil size={13} />
                  Edit
                </button>
                {proposal.status === "draft" && (
                  <button
                    onClick={() => onSend(proposal.id)}
                    disabled={sending === proposal.id}
                    className="inline-flex items-center gap-2 border border-a-accent/30 px-4 py-2.5 text-xs font-semibold text-a-accent transition-all hover:bg-a-accent/[0.04] disabled:opacity-40"
                  >
                    <Send size={13} />
                    {sending === proposal.id ? "Sending..." : "Send to Lead"}
                  </button>
                )}
                {proposal.status === "sent" && (
                  <>
                    <button
                      onClick={async () => {
                        setStatusLoading(true);
                        await onStatusChange(proposal.id, "accepted");
                        setStatusLoading(false);
                      }}
                      disabled={statusLoading}
                      className="inline-flex items-center gap-2 border border-a-emerald/30 px-4 py-2.5 text-xs font-semibold text-a-emerald-text transition-all hover:bg-a-success-tint disabled:opacity-40 disabled:pointer-events-none"
                    >
                      {statusLoading ? (
                        <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
                      ) : (
                        <CheckCircle2 size={13} />
                      )}
                      {statusLoading ? "Accepting..." : "Accept"}
                    </button>
                    <button
                      onClick={async () => {
                        setStatusLoading(true);
                        await onStatusChange(proposal.id, "rejected");
                        setStatusLoading(false);
                      }}
                      disabled={statusLoading}
                      className="inline-flex items-center gap-2 border border-a-red/30 px-4 py-2.5 text-xs font-semibold text-a-red-text transition-all hover:bg-a-error-tint disabled:opacity-40 disabled:pointer-events-none"
                    >
                      {statusLoading ? (
                        <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
                      ) : (
                        <XCircle size={13} />
                      )}
                      {statusLoading ? "Rejecting..." : "Reject"}
                    </button>
                  </>
                )}
                <button
                  onClick={() => { onDelete(proposal.id); onClose(); }}
                  className="ml-auto inline-flex items-center gap-2 border border-a-red/30 bg-a-error-tint px-4 py-2.5 text-xs font-medium text-a-red-text transition-all hover:bg-a-error-tint hover:text-a-red-text"
                >
                  <Trash2 size={13} />
                  Delete
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function renderContent(content: string | TipTapNode | null | undefined) {
  if (!content) return null;
  if (typeof content === "string") {
    return <p className="text-sm text-a-text-muted whitespace-pre-wrap">{content}</p>;
  }
  if (content.type === "doc" && content.content) {
    return (
      <div className="space-y-3 text-sm text-a-text-muted leading-relaxed">
        {content.content.map((node, i) => renderTipTapNode(node, i))}
      </div>
    );
  }
  return null;
}

function renderTipTapNode(node: TipTapNode, key: number) {
  if (!node) return null;

  switch (node.type) {
    case "paragraph":
      return (
        <p key={key} className="text-sm text-a-text-muted leading-relaxed">
          {renderInlineContent(node.content)}
        </p>
      );
    case "heading": {
      const Tag = `h${node.attrs?.level || 2}` as "h1" | "h2" | "h3";
      const headingSizes: Record<number, string> = { 1: "text-lg font-semibold text-a-text", 2: "text-base font-semibold text-a-text", 3: "text-sm font-semibold text-a-text-muted" };
      return (
        <Tag key={key} className={`${headingSizes[node.attrs?.level || 2] || "text-base font-semibold text-a-text"} leading-relaxed`}>
          {renderInlineContent(node.content)}
        </Tag>
      );
    }
    case "bulletList":
      return (
        <ul key={key} className="list-disc pl-5 space-y-1 text-sm text-a-text-muted">
          {node.content?.map((item, i) => (
            <li key={i}>{renderInlineContent(item.content)}</li>
          ))}
        </ul>
      );
    case "orderedList":
      return (
        <ol key={key} className="list-decimal pl-5 space-y-1 text-sm text-a-text-muted">
          {node.content?.map((item, i) => (
            <li key={i}>{renderInlineContent(item.content)}</li>
          ))}
        </ol>
      );
    default:
      return <p key={key} className="text-sm text-a-text-muted">{renderInlineContent(node.content)}</p>;
  }
}

function renderInlineContent(content: TipTapNode[] | null | undefined) {
  if (!content) return null;
  return content.map((node, i) => {
    switch (node.type) {
      case "text": {
        let text: ReactNode = node.text || "";
        if (node.marks) {
          for (const mark of node.marks) {
            switch (mark.type) {
              case "bold": text = <strong key={i}>{text}</strong>; break;
              case "italic": text = <em key={i}>{text}</em>; break;
              case "underline": text = <u key={i}>{text}</u>; break;
              case "link": {
                const href = mark.attrs?.href || "";
                const safe = href.startsWith("http://") || href.startsWith("https://") || href.startsWith("mailto:") ? href : "";
                text = <a key={i} href={safe} target="_blank" rel="noopener noreferrer" className="text-a-accent hover:text-a-accent underline">{text}</a>;
              } break;
            }
          }
        }
        return <span key={i}>{text}</span>;
      }
      case "hardBreak":
        return <br key={i} />;
      default:
        return null;
    }
  });
}
