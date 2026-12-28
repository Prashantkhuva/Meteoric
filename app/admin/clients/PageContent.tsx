"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { updateClientStatus, addClient, updateClient, deleteClient, getClientsPaginated, getClientById, draftClientUpdateMessage, getClientHealth, getClientChecklist, toggleChecklistItem, getClientSummary, getClientRollups } from "../actions";
import JourneyPanel from "./JourneyPanel";
import { rollupText, type ClientRollup, type ProjectJourney } from "@/lib/journey";
import { HEALTH_BAND_LABEL, HEALTH_BAND_COLOR, type ClientHealth } from "@/lib/clients/health";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Plus, Trash2, Calendar, Building2, Mail, Phone, MessageCircle, Download,
  ChevronUp, ChevronDown, Pencil, Sparkles, Copy, CheckCircle2, Loader2, Check,
} from "lucide-react";
import { formatDate } from "@/lib/supabase/admin";
import { useToast } from "../components/ToastContext";
import { StatusBadge } from "../components/StatusBadge";
import { StatusSelect } from "../components/StatusSelect";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Pagination } from "../components/Pagination";
import { Toolbar, FilterChip, SortDropdown, ClearFiltersButton } from "../components/Toolbar";
import { BulkActionBar } from "../components/BulkActionBar";
import Checkbox from "../components/Checkbox";
import { useFilters } from "@/hooks/useFilters";
import { useSearchParams } from "next/navigation";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useShortcuts } from "@/hooks/useShortcuts";
import { downloadCSV } from "@/lib/csv-export";
import { sanitizeSearch } from "@/lib/search";

const PAGE_SIZE = 15;

interface ClientRow {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  status: string;
  created_at: string;
}

const clientStatusList = [
  { value: "onboarding", label: "Onboarding" },
  { value: "active", label: "Active" },
  { value: "at_risk", label: "At Risk" },
  { value: "inactive", label: "Inactive" },
  { value: "churned", label: "Churned" },
];

const CSV_COLUMNS = [
  { label: "Name", accessor: (c: ClientRow) => c.name || "" },
  { label: "Email", accessor: (c: ClientRow) => c.email || "" },
  { label: "Phone", accessor: (c: ClientRow) => c.phone || "" },
  { label: "Company", accessor: (c: ClientRow) => c.company || "" },
  { label: "Status", accessor: (c: ClientRow) => c.status || "" },
  { label: "Created", accessor: (c: ClientRow) => formatDate(c.created_at) },
];

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { filters, setFilters, toggleColSort } = useFilters();
  const { search, status: statusFilter, sort, page, col, dir } = filters;
  const [viewClient, setViewClient] = useState<ClientRow | null>(null);
  const [rollups, setRollups] = useState<Record<number, ClientRollup>>({});
  const searchParams = useSearchParams();
  const deepLinkRef = useRef<string | null>(null);

  // Deep-link (?id=123): open the record's drawer directly — used by the
  // global search palette and shared URLs.
  useEffect(() => {
    const id = searchParams.get("id");
    if (!id || deepLinkRef.current === id) return;
    let cancelled = false;
    getClientById(id).then((row) => {
      if (!cancelled && row) {
        deepLinkRef.current = id;
        setViewClient(row as unknown as ClientRow);
      }
    });
    return () => { cancelled = true; };
  }, [searchParams]);
  const [editClient, setEditClient] = useState<ClientRow | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [formResetKey, setFormResetKey] = useState(0);
  const [editingStatus, setEditingStatus] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState<string | null>(null);
  const [selected, setSelected] = useState(new Set<number>());
  const [exporting, setExporting] = useState(false);
  const [bulkStatusLoading, setBulkStatusLoading] = useState(false);
  const addToast = useToast();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const fetchIdRef = useRef(0);

  useEffect(() => {
    fetchClients();
  }, [search, statusFilter, sort, page, col, dir]); // eslint-disable-line react-hooks/exhaustive-deps

  useShortcuts(
    useMemo(() => ({
      "n": () => setShowAdd(true),
      "/": () => searchRef.current?.focus(),
      "Escape": () => { if (viewClient) setViewClient(null); if (showAdd) setShowAdd(false); if (editClient) setEditClient(null); },
    }), [viewClient, showAdd]) // eslint-disable-line react-hooks/exhaustive-deps
  );

  async function fetchClients() {
    const fetchId = ++fetchIdRef.current;
    setSelected(new Set());
    setLoading(true);
    const result = (await getClientsPaginated({ page, pageSize: PAGE_SIZE, search, status: statusFilter, col, dir, sort })) as unknown as { error?: string; data: ClientRow[]; total: number };
    if (fetchId !== fetchIdRef.current) return;
    if (result.error) { setError(result.error); }
    else {
      setClients(result.data);
      setTotal(result.total);
      // Extra context for the rows: filled in after the list shows, so a failure costs nothing.
      getClientRollups(result.data.map((c) => c.id)).then((r) => {
        const got = (r as { rollups?: Record<number, ClientRollup> }).rollups;
        if (got && fetchId === fetchIdRef.current) setRollups(got);
      });
    }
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
    if (selected.size === clients.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(clients.map((c) => c.id)));
    }
  }

  async function handleBulkDelete() {
    const ids = [...selected];
    setIsDeleting(true);
    let allSucceeded = true;
    for (const id of ids) {
      const result = await deleteClient(id);
      if (result?.error) {
        console.error("handleBulkDelete error for id", id, result.error);
        allSucceeded = false;
      }
    }
    if (allSucceeded) {
      setClients((prev) => prev.filter((c) => !ids.includes(c.id)));
      setTotal((prev) => Math.max(0, prev - ids.length));
      if (viewClient && ids.includes(viewClient.id)) setViewClient(null);
      addToast(`${ids.length} client${ids.length > 1 ? "s" : ""} deleted`, "success");
    } else {
      addToast("Some clients could not be deleted. See console (F12).", "error");
    }
    setSelected(new Set());
    setBulkConfirm(null);
    setIsDeleting(false);
  }

  async function handleBulkStatusChange(newStatus: string) {
    setBulkStatusLoading(true);
    const ids = [...selected];
    const results = await Promise.all(ids.map((id) => updateClientStatus(id, newStatus)));
    const err = results.find(r => r?.error);
    if (err) {
      addToast(err.error!, "error");
    } else {
      setClients((prev) => prev.map((c) => ids.includes(c.id) ? { ...c, status: newStatus } : c));
      addToast(`${ids.length} client${ids.length > 1 ? "s" : ""} updated`, "success");
      setSelected(new Set());
    }
    setBulkStatusLoading(false);
  }

  async function handleExportCSV() {
    setExporting(true);
    try {
      const supabase = createClient();
      if (!supabase) return;
      let query = supabase.from("clients").select("*");
      if (search) { query = query.or(`name.ilike.%${sanitizeSearch(search)}%,email.ilike.%${sanitizeSearch(search)}%,company.ilike.%${sanitizeSearch(search)}%`); }
      if (statusFilter.startsWith("move_")) {
        // Journey filters are computed on the server; export up to 100 matching clients.
        const res = (await getClientsPaginated({ page: 1, pageSize: 100, search, status: statusFilter })) as unknown as { data?: ClientRow[] };
        downloadCSV(res.data || [], CSV_COLUMNS, `clients-${new Date().toISOString().slice(0, 10)}.csv`);
        addToast("CSV exported", "success");
        return;
      }
      if (statusFilter !== "all") { query = query.eq("status", statusFilter); }
      const { data } = await query;
      downloadCSV(data || [], CSV_COLUMNS, `clients-${new Date().toISOString().slice(0, 10)}.csv`);
      addToast("CSV exported", "success");
    } finally {
      setExporting(false);
    }
  }

  async function handleStatusChange(clientId: number, newStatus: string) {
    setEditingStatus(clientId);
    const result = await updateClientStatus(clientId, newStatus);
    if (result?.error) {
      addToast(result.error, "error");
    } else {
      setClients((prev) => prev.map((c) => (c.id === clientId ? { ...c, status: newStatus } : c)));
      addToast("Status updated", "success");
    }
    setEditingStatus(null);
  }

  async function handleAdd(formData: FormData) {
    if (formData.get("id")) {
      const result = await updateClient(formData);
      if (result?.error) {
        addToast(result.error, "error");
        return;
      }
      setEditClient(null);
      addToast("Client updated", "success");
    } else {
      const result = await addClient(formData);
      if (result?.error) {
        addToast(result.error, "error");
        return;
      }
      setShowAdd(false);
      addToast("Client added", "success");
    }
    fetchClients();
  }

  async function handleDelete(id: number) {
    setIsDeleting(true);
    const result = await deleteClient(id);
    if (result?.error) {
      console.error("handleDelete error:", result.error);
      addToast(result.error, "error");
    } else {
      setClients((prev) => prev.filter((c) => c.id !== id));
      setTotal((prev) => Math.max(0, prev - 1));
      if (viewClient?.id === id) setViewClient(null);
      addToast("Client removed", "success");
    }
    setDeleteTarget(null);
    setIsDeleting(false);
  }

  if (loading && !hasLoaded) {
    return (
      <div className="flex items-center justify-center h-64 p-6 lg:p-8">
        <div className="flex items-center gap-3 text-a-text-muted">
          <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
          <span className="text-sm">Loading clients...</span>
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
          <h1 className="text-[30px] font-semibold tracking-tight text-a-text leading-tight">Clients</h1>
          <p className="mt-1 text-sm text-a-text-muted tabular-nums">{total} client{total !== 1 ? "s" : ""}</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
        >
          <Plus size={15} />
          Add Client
        </button>
      </div>

      <Toolbar search={search} onSearchChange={(v) => setFilters({ search: v, page: 1 })} resultCount={total} searchRef={searchRef}>
        <button
          onClick={handleExportCSV}
          disabled={exporting}
          className="rounded-full border border-a-border bg-transparent px-3 py-1 text-xs text-a-text-faint hover:text-a-text-muted transition-colors disabled:opacity-40 disabled:pointer-events-none"
          aria-label="Export CSV"
        >
          {exporting ? <span className="h-3 w-3 animate-spin rounded-full border border-a-border border-t-a-accent inline-block mr-1" /> : <Download size={12} className="inline mr-1" />}
          {exporting ? "Exporting..." : "CSV"}
        </button>
        <ClearFiltersButton onClick={() => setFilters({ search: "", status: "all", page: 1 })} visible={hasFilters} />
        <FilterChip active={statusFilter === "all"} onClick={() => setFilters({ status: "all", page: 1 })}>All</FilterChip>
        <FilterChip active={statusFilter === "move_you"} onClick={() => setFilters({ status: "move_you", page: 1 })}>Your move</FilterChip>
        <FilterChip active={statusFilter === "move_client"} onClick={() => setFilters({ status: "move_client", page: 1 })}>Waiting on client</FilterChip>
        {clientStatusList.map((s) => (
          <FilterChip key={s.value} active={statusFilter === s.value} onClick={() => setFilters({ status: s.value, page: 1 })}>
            {s.label}
          </FilterChip>
        ))}
        <SortDropdown
          value={sort}
          onChange={(v) => setFilters({ sort: v, page: 1 })}
          label="Sort clients"
          options={[
            { value: "newest", label: "Newest" },
            { value: "oldest", label: "Oldest" },
            { value: "name", label: "Name" },
          ]}
        />
      </Toolbar>

      {clients.length === 0 && !loading ? (
        <div className="border border-a-border bg-a-card p-12 text-center rounded-a-md">
          <p className="text-sm text-a-text-muted">
            {hasFilters ? "No clients match your filters" : "No clients yet \u2014 add your first client to get started"}
          </p>
          {!hasFilters && (
            <button
              onClick={() => setShowAdd(true)}
              className="mt-4 inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
            >
              <Plus size={15} />
              Add Client
            </button>
          )}
        </div>
      ) : (
        <>
          {clients.length > 0 && (
            <div className={`relative transition-opacity duration-200 ${loading ? "opacity-40 pointer-events-none select-none" : ""}`}>
              <DesktopTable
                clients={clients}
                rollups={rollups}
                onView={setViewClient}
                onStatusChange={handleStatusChange}
                onDelete={setDeleteTarget}
                editingStatus={editingStatus}
                selected={selected}
                onToggleSelect={toggleSelect}
                onToggleSelectAll={toggleSelectAll}
                col={col}
                dir={dir}
                onColSort={toggleColSort}
              />
              <MobileCards
                clients={clients}
                rollups={rollups}
                onView={setViewClient}
                onStatusChange={handleStatusChange}
                onDelete={setDeleteTarget}
                editingStatus={editingStatus}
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
        statusOptions={clientStatusList}
        loading={bulkStatusLoading}
      />

      <ClientFormModal key={formResetKey} open={showAdd || !!editClient} client={editClient} onClose={() => { setShowAdd(false); setEditClient(null); setFormResetKey(k => k + 1); }} onSubmit={handleAdd} />
      <ClientDetailDrawer client={viewClient} onClose={() => setViewClient(null)} onEdit={(client) => { setViewClient(null); setEditClient(client); }} onDelete={setDeleteTarget} />
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete client"
        message="Are you sure you want to delete this client? This action cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={isDeleting}
        onConfirm={() => handleDelete(deleteTarget!)}
        onCancel={() => { if (!isDeleting) setDeleteTarget(null) }}
      />
      <ConfirmDialog
        open={bulkConfirm === "delete"}
        title="Delete clients"
        message={`Are you sure you want to delete ${selected.size} client${selected.size !== 1 ? "s" : ""}? This action cannot be undone.`}
        confirmLabel="Delete All"
        destructive
        loading={isDeleting}
        onConfirm={handleBulkDelete}
        onCancel={() => { if (!isDeleting) setBulkConfirm(null) }}
      />
    </div>
  );
}

function SortIcon({ column, col, dir }: { column: string; col: string; dir: string }) {
  if (col !== column) return null;
  return dir === "asc" ? (
    <ChevronUp size={11} className="inline ml-0.5 text-a-accent" />
  ) : (
    <ChevronDown size={11} className="inline ml-0.5 text-a-accent" />
  );
}

function DesktopTable({ clients, rollups, onView, onStatusChange, onDelete, editingStatus, selected, onToggleSelect, onToggleSelectAll, col, dir, onColSort }: {
  clients: ClientRow[];
  rollups: Record<number, ClientRollup>;
  onView: (client: ClientRow) => void;
  onStatusChange: (id: number, status: string) => void;
  onDelete: (id: number) => void;
  editingStatus: number | null;
  selected: Set<number>;
  onToggleSelect: (id: number) => void;
  onToggleSelectAll: () => void;
  col: string;
  dir: string;
  onColSort: (column: string) => void;
}) {
  const allSelected = clients.length > 0 && selected.size === clients.length;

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
              <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("name")}>
                Name<SortIcon column="name" col={col} dir={dir} />
              </th>
              <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("email")}>
                Email<SortIcon column="email" col={col} dir={dir} />
              </th>
              <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("status")}>
                Status<SortIcon column="status" col={col} dir={dir} />
              </th>
              <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("created_at")}>
                Created<SortIcon column="created_at" col={col} dir={dir} />
              </th>
              <th className="px-5 py-3.5" />
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => (
              <tr key={client.id} className="border-b border-a-border transition-colors hover:bg-a-pressed-fill last:border-0">
                <td className="px-5 py-3.5">
                  <Checkbox
                    checked={selected.has(client.id)}
                    onChange={() => onToggleSelect(client.id)}
                    label={`Select ${client.name || "client"}`}
                  />
                </td>
                <td className="px-5 py-4">
                  <button
                    onClick={() => onView(client)}
                    className="text-left text-sm text-a-text font-medium transition-colors hover:text-a-accent"
                  >
                    {client.name || client.company || "\u2014"}
                  </button>
                  {client.company && client.name && (
                    <span className="block text-xs text-a-text-muted">{client.company}</span>
                  )}
                  {rollupText(rollups[client.id]) && (
                    <span className="block text-xs text-a-text-muted">{rollupText(rollups[client.id])}</span>
                  )}
                </td>
                <td className="px-5 py-4">
                  {client.email ? (
                    <a href={`mailto:${client.email}`} className="text-xs text-a-text-muted transition-colors hover:text-a-accent">
                      {client.email}
                    </a>
                  ) : "\u2014"}
                </td>
                <td className="px-5 py-4">
                  <StatusSelect
                    value={client.status}
                    onChange={(val) => onStatusChange(client.id, val)}
                    disabled={editingStatus === client.id}
                    options={clientStatusList}
                  />
                </td>
                <td className="px-5 py-4 text-xs text-a-text-muted tabular-nums">
                  <span className="flex items-center gap-1.5">
                    <Calendar size={11} className="text-a-text-muted" />
                    {formatDate(client.created_at)}
                  </span>
                </td>
                <td className="px-5 py-4 text-right">
                  <button
                    onClick={() => onDelete(client.id)}
                    className="p-2 text-a-red-text transition-all hover:bg-a-error-tint hover:text-a-red-text"
                    aria-label={`Delete ${client.name || "client"}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
    </div>
  );
}

function MobileCards({ clients, rollups, onView, onStatusChange, onDelete, editingStatus, selected, onToggleSelect }: {
  clients: ClientRow[];
  rollups: Record<number, ClientRollup>;
  onView: (client: ClientRow) => void;
  onStatusChange: (id: number, status: string) => void;
  onDelete: (id: number) => void;
  editingStatus: number | null;
  selected: Set<number>;
  onToggleSelect: (id: number) => void;
}) {
  return (
    <div className="sm:hidden space-y-3">
      {clients.map((client) => (
        <div key={client.id} className="border border-a-border bg-a-card p-4 rounded-a-md">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <Checkbox
                checked={selected.has(client.id)}
                onChange={() => onToggleSelect(client.id)}
                label={`Select ${client.name || "client"}`}
              />
              <div className="min-w-0">
                <button
                  onClick={() => onView(client)}
                  className="text-sm font-medium text-a-text hover:text-a-accent transition-colors text-left"
                >
                  {client.name || client.company || "\u2014"}
                </button>
                {client.company && client.name && (
                  <p className="text-xs text-a-text-muted mt-0.5">{client.company}</p>
                )}
                {rollupText(rollups[client.id]) && (
                  <p className="text-xs text-a-text-muted mt-0.5">{rollupText(rollups[client.id])}</p>
                )}
              </div>
            </div>
            <StatusSelect
              value={client.status}
              onChange={(val) => onStatusChange(client.id, val)}
              disabled={editingStatus === client.id}
              options={clientStatusList}
            />
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-a-text-muted mb-3">
            {client.email && <span>{client.email}</span>}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-a-text-muted tabular-nums">
              {formatDate(client.created_at)}
            </span>
            <button
              onClick={() => onDelete(client.id)}
              className="p-2 text-a-red-text hover:text-a-red-text hover:bg-a-error-tint transition-all"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function ClientFormModal({ open, client, onClose, onSubmit }: {
  open: boolean;
  client?: ClientRow | null;
  onClose: () => void;
  onSubmit: (formData: FormData) => void | Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const trapRef = useFocusTrap(open);
  const isEdit = !!client;

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => { if (e.key === "Escape" && open) onClose(); };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [open, onClose]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    await onSubmit(new FormData(e.target as HTMLFormElement));
    setSubmitting(false);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-[15vh]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-client-title"
        >
          <div className="absolute inset-0 bg-a-overlay-scrim" onClick={onClose} />
          <motion.div
            ref={trapRef}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            className="relative w-full max-w-md border border-a-border bg-a-card p-6 shadow-a-float rounded-a-md"
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 p-1.5 text-a-text-faint hover:text-a-text-muted transition-colors hover:bg-a-pressed-fill"
              aria-label="Close dialog"
            >
              <X size={16} />
            </button>
            <h2 id="add-client-title" className="text-lg font-semibold tracking-tight text-a-text mb-6">{isEdit ? "Edit Client" : "Add Client"}</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              {isEdit && <input type="hidden" name="id" value={client?.id} />}
              <div>
                <label htmlFor="client-name" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Name <span className="text-a-red-text">*</span>
                </label>
                <input
                  id="client-name"
                  name="name"
                  required
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  placeholder="John Doe"
                  defaultValue={client?.name || ""}
                />
              </div>
              <div>
                <label htmlFor="client-email" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Email
                </label>
                <input
                  id="client-email"
                  name="email"
                  type="email"
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  placeholder="john@example.com"
                  defaultValue={client?.email || ""}
                />
              </div>
              <div>
                <label htmlFor="client-phone" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Phone / WhatsApp
                </label>
                <input
                  id="client-phone"
                  name="phone"
                  type="tel"
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  placeholder="+1 555 123 4567"
                  defaultValue={client?.phone || ""}
                />
              </div>
              <div>
                <label htmlFor="client-company" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Company
                </label>
                <input
                  id="client-company"
                  name="company"
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  placeholder="Acme Inc."
                  defaultValue={client?.company || ""}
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
                  {submitting ? "Saving..." : isEdit ? "Save Changes" : "Add Client"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ClientDetailDrawer({ client, onClose, onEdit, onDelete }: {
  client: ClientRow | null;
  onClose: () => void;
  onEdit: (client: ClientRow) => void;
  onDelete: (id: number) => void;
}) {
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftData, setDraftData] = useState<{
    whatsapp: string;
    email: string;
    subject: string;
    source?: string;
    model?: string | null;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [health, setHealth] = useState<ClientHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [checklist, setChecklist] = useState<Array<{ id: number; title: string; done: boolean }>>([]);
  const [checklistBusyId, setChecklistBusyId] = useState<number | null>(null);
  const [journey, setJourney] = useState<{ journeys: ProjectJourney[]; rollup: ClientRollup; leadId: number | null } | null>(null);
  const trapRef = useFocusTrap(!!client);

  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    setHealthLoading(true);
    setHealth(null);
    setJourney(null);
    getClientSummary(client.id).then((res) => {
      if (cancelled) return;
      const r = res as { journeys?: ProjectJourney[]; rollup?: ClientRollup; lead_id?: number | null };
      if (r.journeys && r.rollup) setJourney({ journeys: r.journeys, rollup: r.rollup, leadId: r.lead_id ?? null });
    });
    getClientHealth(client.id).then((res) => {
      if (cancelled) return;
      const r = res as { data?: ClientHealth };
      if (r?.data) setHealth(r.data);
      setHealthLoading(false);
    });
    getClientChecklist(client.id).then((res) => {
      if (cancelled) return;
      const r = res as { data?: Array<{ id: number; title: string; done: boolean }> };
      if (r?.data) setChecklist(r.data);
    });
    return () => { cancelled = true; };
  }, [client?.id]);

  useEffect(() => {
    if (!client) return;
    function handleKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [client, onClose]);

  if (!client) return null;

  async function loadDraft() {
    if (!client || draftBusy) return;
    setDraftBusy(true);
    try {
      const res = await draftClientUpdateMessage(client.id);
      const r = res as { data?: { whatsapp: string; email: string; subject: string; source?: string; model?: string | null } };
      if (r?.data) setDraftData(r.data);
    } finally {
      setDraftBusy(false);
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <AnimatePresence>
      {client && (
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
            className="fixed right-0 top-0 z-50 h-full w-full max-w-lg border-l border-a-border bg-a-card shadow-a-float overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="client-detail-title"
          >
            <div className="sticky top-0 flex items-center justify-between border-b border-a-border bg-a-card px-6 py-4 z-10">
              <h2 id="client-detail-title" className="text-base font-semibold tracking-tight text-a-text">
                Client Details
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
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center text-sm font-bold border border-a-accent/30 bg-a-accent-soft text-a-accent">
                  {(client.name || client.company || "?").charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-a-text">{client.name || client.company || "Unnamed"}</h3>
                  <StatusBadge status={client.status} className="mt-0.5" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "New project", href: `/admin/projects?new=1&clientId=${client.id}` },
                  { label: "New proposal", href: `/admin/proposals?new=1${journey?.leadId ? `&leadId=${journey.leadId}` : ""}` },
                  { label: "New invoice", href: `/admin/invoices?new=1&clientId=${client.id}` },
                  ...(client.email ? [{ label: "Email client", href: `mailto:${client.email}` }] : []),
                ].map((a) => (
                  <a key={a.label} href={a.href} className="border border-a-border bg-a-input-fill px-3 py-2.5 text-center text-xs font-semibold text-a-text rounded-a-md transition-colors hover:border-a-accent/30 hover:text-a-accent">
                    {a.label}
                  </a>
                ))}
              </div>

              {journey && <JourneyPanel clientId={client.id} journeys={journey.journeys} rollup={journey.rollup} />}

              {(healthLoading || health) && (
                <div className="border border-a-border bg-a-input-fill p-4 space-y-2 rounded-a-md">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">
                      Health
                    </span>
                    {health && (
                      <span className={`inline-flex items-center border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${HEALTH_BAND_COLOR[health.band]}`}>
                        {HEALTH_BAND_LABEL[health.band]} · {health.score}
                      </span>
                    )}
                  </div>
                  {healthLoading && !health ? (
                    <div className="h-1.5 w-full bg-a-pressed-fill overflow-hidden">
                      <div className="h-full w-1/3 bg-a-accent-soft animate-pulse" />
                    </div>
                  ) : health ? (
                    <>
                      <div className="h-1.5 w-full bg-a-pressed-fill overflow-hidden">
                        <div
                          className={`h-full transition-all duration-500 ${
                            health.band === "healthy" ? "bg-a-success-tint" :
                            health.band === "watch" ? "bg-a-amber-tint" :
                            health.band === "at_risk" ? "bg-a-error-tint" : "bg-a-overlay"
                          }`}
                          style={{ width: `${health.score}%` }}
                        />
                      </div>
                      {health.reasons.length > 0 && (
                        <ul className="space-y-1">
                          {health.reasons.map((r) => (
                            <li key={r} className="flex items-start gap-1.5 text-[11px] text-a-text-muted">
                              <span className="mt-1.5 h-1 w-1 shrink-0 bg-a-overlay" />
                              {r}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  ) : null}
                </div>
              )}

              {checklist.length > 0 && (
                <div className="border border-a-border bg-a-input-fill p-4 space-y-2 rounded-a-md">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">
                      Onboarding
                    </span>
                    <span className="text-[10px] text-a-text-muted tabular-nums">
                      {checklist.filter((c) => c.done).length}/{checklist.length}
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {checklist.map((item) => (
                      <li key={item.id}>
                        <button
                          onClick={async () => {
                            setChecklistBusyId(item.id);
                            const next = !item.done;
                            setChecklist((prev) => prev.map((c) => c.id === item.id ? { ...c, done: next } : c));
                            const res = await toggleChecklistItem(item.id, next);
                            if (res?.error) {
                              setChecklist((prev) => prev.map((c) => c.id === item.id ? { ...c, done: !next } : c));
                            }
                            setChecklistBusyId(null);
                          }}
                          disabled={checklistBusyId === item.id}
                          className="flex w-full items-center gap-2 py-1 text-left transition-colors disabled:opacity-50"
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center border transition-colors ${
                              item.done
                                ? "border-a-accent/30 bg-a-accent-soft text-a-accent"
                                : "border-a-border bg-transparent text-transparent"
                            }`}
                          >
                            <Check size={10} />
                          </span>
                          <span className={`text-[12px] transition-colors ${item.done ? "text-a-text-faint line-through" : "text-a-text-muted"}`}>
                            {item.title}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-3">
                {[
                  { icon: Mail, label: "Email", value: client.email, href: client.email ? `mailto:${client.email}` : null },
                  { icon: Phone, label: "Phone", value: client.phone, href: client.phone ? `tel:${client.phone}` : null },
                  { icon: MessageCircle, label: "WhatsApp", value: client.phone ? `wa.me/${client.phone.replace(/[^0-9]/g, "")}` : null, href: client.phone ? `https://wa.me/${client.phone.replace(/[^0-9]/g, "")}` : null },
                  { icon: Building2, label: "Company", value: client.company },
                ].map((f) => {
                  if (!f.value) return null;
                  const Icon = f.icon;
                  return (
                    <div key={f.label} className="flex items-center gap-3 border-b border-a-border py-3 last:border-0">
                      <Icon size={13} className="text-a-text-muted shrink-0" />
                      <span className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase w-16 shrink-0">
                        {f.label}
                      </span>
                      {f.href ? (
                        <a href={f.href} className="text-sm text-a-text-muted transition-colors hover:text-a-accent">
                          {f.value}
                        </a>
                      ) : (
                        <span className="text-sm text-a-text-muted">{f.value}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 text-[10px] text-a-text-muted tabular-nums">
                <Calendar size={11} />
                Created {formatDate(client.created_at)}
              </div>

              <div className="border-t border-a-border pt-4 space-y-3">
                <button
                  onClick={loadDraft}
                  disabled={draftBusy}
                  className="inline-flex items-center gap-1.5 border border-a-accent/30 bg-a-accent-soft px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-a-accent transition-all hover:bg-a-accent-soft disabled:opacity-40"
                >
                  {draftBusy ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                  {draftBusy ? "Drafting…" : "AI Draft Update"}
                </button>
                {draftData && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">
                        Draft {draftData.source === "template" ? "· template" : draftData.model ? `· ${draftData.model.split("/").pop()}` : ""}
                      </span>
                      <button
                        onClick={() => setDraftData(null)}
                        className="text-[10px] text-a-text-faint hover:text-a-text-muted"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="border border-a-border bg-a-input-fill p-3 space-y-1 rounded-a-md">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold text-a-text-muted uppercase tracking-wider">WhatsApp</span>
                        <button
                          onClick={() => copyText("wa", draftData.whatsapp)}
                          className="inline-flex items-center gap-1 text-[10px] text-a-text-muted hover:text-a-text"
                        >
                          {copiedKey === "wa" ? <CheckCircle2 size={10} /> : <Copy size={10} />}
                          {copiedKey === "wa" ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <p className="text-[11px] text-a-text-muted whitespace-pre-wrap leading-relaxed">{draftData.whatsapp}</p>
                    </div>
                    <div className="border border-a-border bg-a-input-fill p-3 space-y-1 rounded-a-md">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold text-a-text-muted uppercase tracking-wider">Email · {draftData.subject}</span>
                        <button
                          onClick={() => copyText("em", draftData.email)}
                          className="inline-flex items-center gap-1 text-[10px] text-a-text-muted hover:text-a-text"
                        >
                          {copiedKey === "em" ? <CheckCircle2 size={10} /> : <Copy size={10} />}
                          {copiedKey === "em" ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <p className="text-[11px] text-a-text-muted whitespace-pre-wrap leading-relaxed">{draftData.email}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 border-t border-a-border pt-4">
                <button
                  onClick={() => onEdit(client)}
                  className="inline-flex items-center gap-2 border border-a-border px-4 py-2.5 text-xs font-medium text-a-text-muted transition-all hover:bg-a-pressed-fill hover:text-a-text rounded-a-md"
                >
                  <Pencil size={13} />
                  Edit
                </button>
                <button
                  onClick={async () => {
                    setDeleteLoading(true);
                    try {
                      onDelete(client.id);
                      onClose();
                    } finally {
                      setDeleteLoading(false);
                    }
                  }}
                  disabled={deleteLoading}
                  className="ml-auto inline-flex items-center gap-2 border border-a-red/30 bg-a-error-tint px-4 py-2.5 text-xs font-medium text-a-red-text transition-all hover:bg-a-error-tint hover:text-a-red-text disabled:opacity-40 disabled:pointer-events-none"
                >
                  {deleteLoading ? <span className="h-3 w-3 animate-spin rounded-full border border-a-border border-t-a-accent inline-block" /> : <Trash2 size={13} />}
                  {deleteLoading ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
