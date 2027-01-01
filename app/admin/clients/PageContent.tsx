"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  updateClientStatus,
  addClient,
  updateClient,
  deleteClient,
  getClientsPaginated,
  getClientById,
  getClientRollups,
} from "../actions";
import { ClientCards } from "./ClientCards";
import { ClientView, type ClientRow } from "./ClientView";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { ClientMark } from "../components/Row";
import { Seg } from "../components/Seg";
import { useOpenOnNew } from "@/hooks/useOpenOnNew";
import { rollupText, type ClientRollup } from "@/lib/journey";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Plus,
  Trash2,
  Calendar,
  Phone,
  Download,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { formatDate } from "@/lib/supabase/admin";
import { useToast } from "../components/ToastContext";
import { StatusBadge } from "../components/StatusBadge";
import { StatusSelect } from "../components/StatusSelect";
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
import Checkbox from "../components/Checkbox";
import { useFilters } from "@/hooks/useFilters";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useShortcuts } from "@/hooks/useShortcuts";
import { downloadCSV } from "@/lib/csv-export";
import { sanitizeSearch } from "@/lib/search";

const PAGE_SIZE = 15;

const clientStatusList = [
  { value: "onboarding", label: "Onboarding" },
  { value: "active", label: "Active" },
  { value: "at_risk", label: "At risk" },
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
  const addToast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const viewId = searchParams.get("id");

  // The address says which client is open, so Back and shared links work.
  function goTo(id: number | null) {
    const params = new URLSearchParams(window.location.search);
    if (id) params.set("id", String(id));
    else params.delete("id");
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }
  function openClient(client: ClientRow) {
    setViewClient(client);
    goTo(client.id);
  }

  useEffect(() => {
    if (!viewId) return;
    let cancelled = false;
    setViewClient((open) => (String(open?.id) === viewId ? open : null));
    getClientById(viewId).then((row) => {
      if (cancelled) return;
      if (row) setViewClient(row as unknown as ClientRow);
      else {
        addToast("That client no longer exists", "error");
        router.replace(pathname);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [viewId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [editClient, setEditClient] = useState<ClientRow | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  useOpenOnNew(() => setShowAdd(true));
  const [view, setView] = useState<"Cards" | "List">(() =>
    typeof window !== "undefined" &&
    window.localStorage.getItem("meteoric-clients-view") === "List"
      ? "List"
      : "Cards",
  );
  function changeView(next: "Cards" | "List") {
    setView(next);
    setSelected(new Set());
    window.localStorage.setItem("meteoric-clients-view", next);
  }
  const [formResetKey, setFormResetKey] = useState(0);
  const [editingStatus, setEditingStatus] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState<string | null>(null);
  const [selected, setSelected] = useState(new Set<number>());
  const [exporting, setExporting] = useState(false);
  const [bulkStatusLoading, setBulkStatusLoading] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const fetchIdRef = useRef(0);

  useEffect(() => {
    fetchClients();
  }, [search, statusFilter, sort, page, col, dir]); // eslint-disable-line react-hooks/exhaustive-deps

  useShortcuts(
    useMemo(
      () => ({
        n: () => setShowAdd(true),
        "/": () => searchRef.current?.focus(),
        Escape: () => {
          if (showAdd) setShowAdd(false);
          else if (editClient) setEditClient(null);
        },
      }),
      [showAdd, editClient],
    ), // eslint-disable-line react-hooks/exhaustive-deps
  );

  async function fetchClients() {
    const fetchId = ++fetchIdRef.current;
    setSelected(new Set());
    setLoading(true);
    const result = (await getClientsPaginated({
      page,
      pageSize: PAGE_SIZE,
      search,
      status: statusFilter,
      col,
      dir,
      sort,
    })) as unknown as { error?: string; data: ClientRow[]; total: number };
    if (fetchId !== fetchIdRef.current) return;
    if (result.error) {
      setError(result.error);
    } else {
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
      if (next.has(id)) next.delete(id);
      else next.add(id);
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
      addToast(
        `${ids.length} client${ids.length > 1 ? "s" : ""} deleted`,
        "success",
      );
    } else {
      addToast(
        "Some clients could not be deleted. See console (F12).",
        "error",
      );
    }
    setSelected(new Set());
    setBulkConfirm(null);
    setIsDeleting(false);
  }

  async function handleBulkStatusChange(newStatus: string) {
    setBulkStatusLoading(true);
    const ids = [...selected];
    const results = await Promise.all(
      ids.map((id) => updateClientStatus(id, newStatus)),
    );
    const err = results.find((r) => r?.error);
    if (err) {
      addToast(err.error!, "error");
    } else {
      setClients((prev) =>
        prev.map((c) => (ids.includes(c.id) ? { ...c, status: newStatus } : c)),
      );
      addToast(
        `${ids.length} client${ids.length > 1 ? "s" : ""} updated`,
        "success",
      );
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
      if (search) {
        query = query.or(
          `name.ilike.%${sanitizeSearch(search)}%,email.ilike.%${sanitizeSearch(search)}%,company.ilike.%${sanitizeSearch(search)}%`,
        );
      }
      if (statusFilter.startsWith("move_")) {
        // Journey filters are computed on the server; export up to 100 matching clients.
        const res = (await getClientsPaginated({
          page: 1,
          pageSize: 100,
          search,
          status: statusFilter,
        })) as unknown as { data?: ClientRow[] };
        downloadCSV(
          res.data || [],
          CSV_COLUMNS,
          `clients-${new Date().toISOString().slice(0, 10)}.csv`,
        );
        addToast("CSV exported", "success");
        return;
      }
      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }
      const { data } = await query;
      downloadCSV(
        data || [],
        CSV_COLUMNS,
        `clients-${new Date().toISOString().slice(0, 10)}.csv`,
      );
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
      setClients((prev) =>
        prev.map((c) => (c.id === clientId ? { ...c, status: newStatus } : c)),
      );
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
      if (viewId) {
        const row = await getClientById(viewId);
        if (row) setViewClient(row as unknown as ClientRow);
      }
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
      if (viewId === String(id)) goTo(null);
      addToast("Client removed", "success");
    }
    setDeleteTarget(null);
    setIsDeleting(false);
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

  const modals = (
    <>
      <ClientFormModal
        key={formResetKey}
        open={showAdd || !!editClient}
        client={editClient}
        onClose={() => {
          setShowAdd(false);
          setEditClient(null);
          setFormResetKey((k) => k + 1);
        }}
        onSubmit={handleAdd}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete client"
        message="Are you sure you want to delete this client? This action cannot be undone."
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
        title="Delete clients"
        message={`Are you sure you want to delete ${selected.size} client${selected.size !== 1 ? "s" : ""}? This action cannot be undone.`}
        confirmLabel="Delete All"
        destructive
        loading={isDeleting}
        onConfirm={handleBulkDelete}
        onCancel={() => {
          if (!isDeleting) setBulkConfirm(null);
        }}
      />
    </>
  );

  if (viewId) {
    if (!viewClient) return <ListSkeleton />;
    return (
      <>
        <ClientView
          client={viewClient}
          onBack={() => goTo(null)}
          onEdit={() => setEditClient(viewClient)}
          onDelete={() => setDeleteTarget(viewClient.id)}
        />
        {modals}
      </>
    );
  }

  const hasFilters = search || statusFilter !== "all";

  return (
    <div className="p-5 lg:px-11 lg:py-8 space-y-5">
      <PageHeader
        title="Clients"
        actions={
          <>
            <Seg
              label="View"
              options={["Cards", "List"] as const}
              value={view}
              onChange={changeView}
            />
            <Button icon={Plus} onClick={() => setShowAdd(true)}>
              New client
            </Button>
          </>
        }
      />

      <Toolbar
        search={search}
        onSearchChange={(v) => setFilters({ search: v, page: 1 })}
        resultCount={total}
        searchRef={searchRef}
      >
        <ClearFiltersButton
          onClick={() => setFilters({ search: "", status: "all", page: 1 })}
          visible={hasFilters}
        />
        <FilterChip
          active={statusFilter === "all"}
          onClick={() => setFilters({ status: "all", page: 1 })}
        >
          All
        </FilterChip>
        <FilterChip
          active={statusFilter === "move_you"}
          onClick={() => setFilters({ status: "move_you", page: 1 })}
        >
          Your move
        </FilterChip>
        <FilterChip
          active={statusFilter === "move_client"}
          onClick={() => setFilters({ status: "move_client", page: 1 })}
        >
          Waiting on client
        </FilterChip>
        {clientStatusList.map((s) => (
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
          label="Sort clients"
          options={[
            { value: "newest", label: "Newest" },
            { value: "oldest", label: "Oldest" },
            { value: "name", label: "Name" },
          ]}
        />
        <Button
          size="sm"
          variant="secondary"
          icon={Download}
          loading={exporting}
          onClick={handleExportCSV}
        >
          {exporting ? "Exporting" : "Export"}
        </Button>
      </Toolbar>

      {clients.length === 0 && !loading ? (
        <EmptyState
          title={hasFilters ? "No clients match" : "No clients yet"}
          hint={
            hasFilters
              ? "Try another name, or clear the filters."
              : "Add your first client, or turn a won lead into one."
          }
          action={
            !hasFilters && (
              <Button icon={Plus} onClick={() => setShowAdd(true)}>
                New client
              </Button>
            )
          }
        />
      ) : (
        <>
          {clients.length > 0 && (
            <div
              className={`relative transition-opacity duration-200 ${loading ? "opacity-40 pointer-events-none select-none" : ""}`}
            >
              {view === "Cards" ? (
                <ClientCards
                  clients={clients}
                  rollups={rollups}
                  onView={openClient}
                />
              ) : (
                <>
                  {" "}
                  <DesktopTable
                    clients={clients}
                    rollups={rollups}
                    onView={openClient}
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
                    onView={openClient}
                    onStatusChange={handleStatusChange}
                    onDelete={setDeleteTarget}
                    editingStatus={editingStatus}
                    selected={selected}
                    onToggleSelect={toggleSelect}
                  />
                </>
              )}
            </div>
          )}
          <Pagination
            current={page}
            total={total}
            pageSize={PAGE_SIZE}
            loading={loading}
            onChange={(p) => setFilters({ page: p })}
          />
        </>
      )}

      <BulkActionBar
        selectedCount={selected.size}
        onClear={() => setSelected(new Set())}
        onDelete={
          selected.size > 0 ? () => setBulkConfirm("delete") : undefined
        }
        onStatusChange={handleBulkStatusChange}
        statusOptions={clientStatusList}
        loading={bulkStatusLoading}
      />

      {modals}
    </div>
  );
}

function SortIcon({
  column,
  col,
  dir,
}: {
  column: string;
  col: string;
  dir: string;
}) {
  if (col !== column) return null;
  return dir === "asc" ? (
    <ChevronUp size={11} className="inline ml-0.5 text-a-accent" />
  ) : (
    <ChevronDown size={11} className="inline ml-0.5 text-a-accent" />
  );
}

function DesktopTable({
  clients,
  rollups,
  onView,
  onStatusChange,
  onDelete,
  editingStatus,
  selected,
  onToggleSelect,
  onToggleSelectAll,
  col,
  dir,
  onColSort,
}: {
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
    <div className="hidden sm:block overflow-x-auto -mx-3">
      <table className="w-full text-left text-sm min-w-max">
        <thead>
          <tr className="border-b border-a-border">
            <th className="w-10 px-3 py-4">
              <Checkbox
                checked={allSelected}
                onChange={onToggleSelectAll}
                label="Select all"
              />
            </th>
            <th
              className="cursor-pointer select-none transition-colors px-3 pb-2.5 text-sm font-normal text-a-text-faint hover:text-a-text"
              onClick={() => onColSort("name")}
            >
              Name
              <SortIcon column="name" col={col} dir={dir} />
            </th>
            <th
              className="cursor-pointer select-none transition-colors px-3 pb-2.5 text-sm font-normal text-a-text-faint hover:text-a-text"
              onClick={() => onColSort("email")}
            >
              Email
              <SortIcon column="email" col={col} dir={dir} />
            </th>
            <th
              className="cursor-pointer select-none transition-colors px-3 pb-2.5 text-sm font-normal text-a-text-faint hover:text-a-text"
              onClick={() => onColSort("status")}
            >
              Status
              <SortIcon column="status" col={col} dir={dir} />
            </th>
            <th
              className="cursor-pointer select-none transition-colors px-3 pb-2.5 text-sm font-normal text-a-text-faint hover:text-a-text"
              onClick={() => onColSort("created_at")}
            >
              Created
              <SortIcon column="created_at" col={col} dir={dir} />
            </th>
            <th className="px-3 py-4" />
          </tr>
        </thead>
        <tbody>
          {clients.map((client) => (
            <tr
              key={client.id}
              className="border-b border-a-border transition-colors hover:bg-a-pressed-fill last:border-0"
            >
              <td className="px-3 py-4">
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
                  <span className="block text-xs text-a-text-muted">
                    {client.company}
                  </span>
                )}
                {rollupText(rollups[client.id]) && (
                  <span className="block text-xs text-a-text-muted">
                    {rollupText(rollups[client.id])}
                  </span>
                )}
              </td>
              <td className="px-5 py-4">
                {client.email ? (
                  <a
                    href={`mailto:${client.email}`}
                    className="text-xs text-a-text-muted transition-colors hover:text-a-accent"
                  >
                    {client.email}
                  </a>
                ) : (
                  "\u2014"
                )}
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
                  className="text-a-red-text hover:bg-a-error-tint hover:text-a-red-text rounded-full p-2.5 transition-colors"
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

function MobileCards({
  clients,
  rollups,
  onView,
  onStatusChange,
  onDelete,
  editingStatus,
  selected,
  onToggleSelect,
}: {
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
        <div key={client.id} className="bg-a-card p-4 rounded-a-lg">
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
                  <p className="text-xs text-a-text-muted mt-0.5">
                    {client.company}
                  </p>
                )}
                {rollupText(rollups[client.id]) && (
                  <p className="text-xs text-a-text-muted mt-0.5">
                    {rollupText(rollups[client.id])}
                  </p>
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
            <span className="text-xs text-a-text-muted tabular-nums">
              {formatDate(client.created_at)}
            </span>
            <button
              onClick={() => onDelete(client.id)}
              className="text-a-red-text hover:text-a-red-text hover:bg-a-error-tint rounded-full p-2.5 transition-colors"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function ClientFormModal({
  open,
  client,
  onClose,
  onSubmit,
}: {
  open: boolean;
  client?: ClientRow | null;
  onClose: () => void;
  onSubmit: (formData: FormData) => void | Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const trapRef = useFocusTrap(open);
  const isEdit = !!client;

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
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
          <div
            className="absolute inset-0 bg-a-overlay-scrim"
            onClick={onClose}
          />
          <motion.div
            ref={trapRef}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            className="relative w-full max-w-md bg-a-card p-6 shadow-a-float rounded-[30px]"
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 text-a-text-muted hover:text-a-text hover:bg-a-pressed-fill rounded-full p-2.5 transition-colors"
              aria-label="Close dialog"
            >
              <X size={16} />
            </button>
            <h2
              id="add-client-title"
              className="text-lg font-medium text-a-text mb-6"
            >
              {isEdit ? "Edit Client" : "Add Client"}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              {isEdit && <input type="hidden" name="id" value={client?.id} />}
              <div>
                <label
                  htmlFor="client-name"
                  className="block text-a-text-muted mb-1.5 text-sm"
                >
                  Name <span className="text-a-red-text">*</span>
                </label>
                <input
                  id="client-name"
                  name="name"
                  required
                  className="w-full bg-a-input-fill text-a-text placeholder-a-text-faint outline-none border border-transparent rounded-a-md px-4 py-3 text-[15px] transition-colors focus:border-a-accent"
                  placeholder="John Doe"
                  defaultValue={client?.name || ""}
                />
              </div>
              <div>
                <label
                  htmlFor="client-email"
                  className="block text-a-text-muted mb-1.5 text-sm"
                >
                  Email
                </label>
                <input
                  id="client-email"
                  name="email"
                  type="email"
                  className="w-full bg-a-input-fill text-a-text placeholder-a-text-faint outline-none border border-transparent rounded-a-md px-4 py-3 text-[15px] transition-colors focus:border-a-accent"
                  placeholder="john@example.com"
                  defaultValue={client?.email || ""}
                />
              </div>
              <div>
                <label
                  htmlFor="client-phone"
                  className="block text-a-text-muted mb-1.5 text-sm"
                >
                  Phone / WhatsApp
                </label>
                <input
                  id="client-phone"
                  name="phone"
                  type="tel"
                  className="w-full bg-a-input-fill text-a-text placeholder-a-text-faint outline-none border border-transparent rounded-a-md px-4 py-3 text-[15px] transition-colors focus:border-a-accent"
                  placeholder="+1 555 123 4567"
                  defaultValue={client?.phone || ""}
                />
              </div>
              <div>
                <label
                  htmlFor="client-company"
                  className="block text-a-text-muted mb-1.5 text-sm"
                >
                  Company
                </label>
                <input
                  id="client-company"
                  name="company"
                  className="w-full bg-a-input-fill text-a-text placeholder-a-text-faint outline-none border border-transparent rounded-a-md px-4 py-3 text-[15px] transition-colors focus:border-a-accent"
                  placeholder="Acme Inc."
                  defaultValue={client?.company || ""}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 h-11 rounded-full px-5 text-[15px] font-medium transition-colors justify-center bg-a-overlay hover:bg-a-pressed-fill text-a-text"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 bg-a-accent text-a-on-accent hover:bg-a-navy-deep disabled:opacity-50 h-11 rounded-full px-5 text-[15px] font-medium transition-colors justify-center"
                >
                  {submitting
                    ? "Saving..."
                    : isEdit
                      ? "Save Changes"
                      : "Add Client"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
