"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  createInvoice, updateInvoice, deleteInvoice, sendInvoice,
  markInvoiceAsPaid, recordInvoicePayment, markInvoiceAsOverdue, cancelInvoice, updateInvoiceStatus, getClients, getInvoicesPaginated, ensureShareToken,
  checkOverdueInvoices, getProposalPricing, sendPaymentConfirmationAction, getBankAccounts, getInvoiceById,
  getProjectsPaginated,
} from "../actions";
import { motion, AnimatePresence } from "framer-motion";
import { useSearchParams } from "next/navigation";
import {
  X, Plus, Eye, Trash2, Send, Receipt, Calendar,
  Pencil, FileText, PlusCircle, Printer, CheckCircle,
  MessageCircle, Download, ChevronUp, ChevronDown, XCircle, Clock,
} from "lucide-react";
import { formatDate } from "@/lib/supabase/admin";
import { useToast } from "../components/ToastContext";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Pagination } from "../components/Pagination";
import { Toolbar, FilterChip, SortDropdown, ClearFiltersButton } from "../components/Toolbar";
import { getCurrencySymbol } from "@/lib/utils";

const CURRENCIES = [
  { label: "USD", symbol: "$" },
  { label: "INR", symbol: "₹" },
  { label: "EUR", symbol: "€" },
  { label: "GBP", symbol: "£" },
  { label: "AUD", symbol: "A$" },
];
import { BulkActionBar } from "../components/BulkActionBar";
import { StatusSelect } from "../components/StatusSelect";
import { IconButton } from "../components/IconButton";
import { FormField } from "../components/FormField";
import { useFilters } from "@/hooks/useFilters";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useShortcuts } from "@/hooks/useShortcuts";
import { downloadCSV } from "@/lib/csv-export";
import { sanitizeSearch } from "@/lib/search";
import Checkbox from "../components/Checkbox";
import { getSiteUrl } from "@/config/site-url";

const PAGE_SIZE = 15;

const statusList = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "partial", label: "Partly paid" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
  { value: "cancelled", label: "Cancelled" },
];

function statusColor(status: string | null | undefined) {
  const map: Record<string, string> = {
    draft: "text-a-text-faint bg-a-pressed-fill border-a-border",
    sent: "text-a-sky-text bg-a-sky-tint border-a-sky/30",
    partial: "text-a-amber-text bg-a-amber-tint border-a-amber/30",
    paid: "text-a-emerald-text bg-a-success-tint border-a-emerald/30",
    overdue: "text-a-red-text bg-a-error-tint border-a-red/30",
    cancelled: "text-a-text-faint bg-a-pressed-fill border-a-border",
  };
  return map[status as string] || "text-a-text-faint bg-a-pressed-fill border-a-border";
}

interface InvoiceLineItem {
  description: string;
  quantity: number | string;
  rate: number | string;
}

interface InvoiceClientRef {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
}

interface InvoiceProposalRef {
  id?: number | string;
  title?: string | null;
}

interface InvoiceRow {
  id: number;
  invoice_number?: string | null;
  status?: string | null;
  currency?: string | null;
  total?: number | string | null;
  due_date?: string | null;
  sent_at?: string | null;
  paid_at?: string | null;
  created_at?: string | null;
  share_token?: string | null;
  client_id?: number | string | null;
  bank_account_id?: number | string | null;
  tax?: number | string | null;
  subtotal?: number | string | null;
  notes?: string | null;
  terms?: string | null;
  items?: InvoiceLineItem[] | null;
  client?: InvoiceClientRef | null;
  proposal?: InvoiceProposalRef | null;
}

interface ClientRow {
  id: number | string;
  name?: string | null;
  email?: string | null;
  company?: string | null;
  phone?: string | null;
}

interface ProjectOption {
  id: number;
  name: string;
  client_id: number | null;
  status: string;
}

interface BankAccountRow {
  id: number | string;
  label?: string | null;
  bank_name?: string | null;
  currency?: string | null;
}

const CSV_COLUMNS: { label: string; accessor: (inv: InvoiceRow) => string }[] = [
  { label: "Invoice #", accessor: (inv) => inv.invoice_number || "" },
  { label: "Client", accessor: (inv) => inv.client?.name || "" },
  { label: "Client Email", accessor: (inv) => inv.client?.email || "" },
  { label: "Status", accessor: (inv) => inv.status || "" },
  { label: "Total", accessor: (inv) => Number(inv.total || 0).toFixed(2) },
  { label: "Due Date", accessor: (inv) => inv.due_date || "" },
  { label: "Created", accessor: (inv) => formatDate(inv.created_at) },
];

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { filters, setFilters, toggleColSort } = useFilters();
  const { search, status: statusFilter, sort, page, col, dir } = filters;
  const searchParams = useSearchParams();
  const [viewInvoice, setViewInvoice] = useState<InvoiceRow | null>(null);
  const deepLinkRef = useRef<string | null>(null);

  // Deep-link (?id=123): open the record's drawer directly — used by the
  // global search palette and shared URLs.
  useEffect(() => {
    const id = searchParams.get("id");
    if (!id || deepLinkRef.current === id) return;
    let cancelled = false;
    getInvoiceById(id).then((row) => {
      if (!cancelled && row) {
        deepLinkRef.current = id;
        setViewInvoice(row as unknown as InvoiceRow);
      }
    });
    return () => { cancelled = true; };
  }, [searchParams]);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRow | null>(null);
  // From a client page: ?new=1&clientId=&projectId= opens the form already filled in.
  const [showNewInvoice, setShowNewInvoice] = useState(() => searchParams.has("proposalId") || searchParams.get("new") === "1");
  const [prefill, setPrefill] = useState(() => ({ clientId: searchParams.get("clientId") || "", projectId: searchParams.get("projectId") || "" }));
  const [formResetKey, setFormResetKey] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState<string | null>(null);
  const [sending, setSending] = useState<number | null>(null);
  const [editingStatus, setEditingStatus] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [checkingOverdue, setCheckingOverdue] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<BankAccountRow[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const addToast = useToast();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const fetchIdRef = useRef(0);

  useEffect(() => {
    fetchData();
  }, [search, statusFilter, sort, page, col, dir]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkedOverdue = useRef(false);

  useShortcuts(
    useMemo(() => ({
      "n": () => setShowNewInvoice(true),
      "/": () => searchRef.current?.focus(),
      "Escape": () => { if (viewInvoice) setViewInvoice(null); if (showNewInvoice) setShowNewInvoice(false); },
    }), [viewInvoice, showNewInvoice])
  );

  async function fetchData() {
    const fetchId = ++fetchIdRef.current;
    setLoading(true);

    const [result, clientsRes, bankRes, projectsRes] = (await Promise.all([
      getInvoicesPaginated({ page, pageSize: PAGE_SIZE, search, status: statusFilter, col, dir, sort }),
      getClients().catch(() => []),
      getBankAccounts().then((r) => (r as { data?: BankAccountRow[] }).data || []).catch(() => []),
      getProjectsPaginated({ page: 1, pageSize: 200 }).then((r) => (r as { data?: ProjectOption[] }).data || []).catch(() => []),
    ])) as unknown as [{ error?: string; data: InvoiceRow[]; total: number }, ClientRow[], BankAccountRow[], ProjectOption[]];

    if (fetchId !== fetchIdRef.current) return;

    if (result.error) { setError(result.error); setLoading(false); return; }

    setInvoices(result.data);
    setTotal(result.total);
    setClients(clientsRes);
    setBankAccounts(bankRes);
    setProjects(projectsRes);
    setHasLoaded(true);
    setLoading(false);

    if (checkedOverdue.current) return;
    checkedOverdue.current = true;

    const supabase = createClient();
    if (!supabase) return;
    const { data: allInvoices } = await supabase
      .from("invoices").select("id, status, due_date");

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const overdueIds: number[] = [];
    (allInvoices || []).forEach((inv) => {
      if (inv.status === "sent" && inv.due_date) {
        const due = new Date(inv.due_date);
        if (due < today) overdueIds.push(inv.id);
      }
    });

    if (overdueIds.length > 0) {
      const result = await markInvoiceAsOverdue(overdueIds);
      if (!result?.error) {
        setInvoices((prev) => prev.map((inv) =>
          overdueIds.includes(inv.id) ? { ...inv, status: "overdue" } : inv
        ));
      }
    }
  }

  function toggleSelect(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selected.size === invoices.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(invoices.map((inv) => inv.id)));
    }
  }

  async function handleBulkDelete() {
    const ids = [...selected];
    setIsDeleting(true);
    const results = await Promise.all(ids.map((id) => deleteInvoice(id)));
    const errors = results.filter(r => r?.error);
    if (errors.length > 0) {
      addToast(errors[0].error!, "error");
      setBulkConfirm(null);
      setIsDeleting(false);
      return;
    }
    setInvoices((prev) => prev.filter((inv) => !ids.includes(inv.id)));
    setTotal((prev) => Math.max(0, prev - ids.length));
    if (viewInvoice && ids.includes(viewInvoice.id)) setViewInvoice(null);
    addToast(`${ids.length} invoice${ids.length > 1 ? "s" : ""} deleted`, "success");
    setSelected(new Set());
    setBulkConfirm(null);
    setIsDeleting(false);
  }

  async function handleStatusChange(id: number, newStatus: string) {
    setEditingStatus(id);

    if (newStatus === "paid") {
      const paidAt = new Date().toISOString();
      const result = (await markInvoiceAsPaid(id, paidAt)) as { error?: string; whatsappUrl?: string | null };
      if (result?.error) {
        addToast(result.error, "error");
        setEditingStatus(null);
        return;
      }
      setInvoices((prev) => prev.map((inv) => (inv.id === id ? { ...inv, status: "paid", paid_at: paidAt } : inv)));
      if (viewInvoice?.id === id) {
        setViewInvoice((prev) => prev ? { ...prev, status: "paid", paid_at: paidAt } : null);
      }
      addToast("Invoice marked as paid — confirmation email sent", "success");
      if (result?.whatsappUrl) {
        window.open(result.whatsappUrl, "_blank");
      }
      setEditingStatus(null);
      return;
    }

    const result = await updateInvoiceStatus(id, newStatus);
    if (result?.error) {
      addToast(result.error, "error");
      setEditingStatus(null);
      return;
    }
    setInvoices((prev) => prev.map((inv) => (inv.id === id ? { ...inv, status: newStatus } : inv)));
    if (viewInvoice?.id === id) {
      setViewInvoice((prev) => prev ? { ...prev, status: newStatus } : null);
    }
    addToast("Status updated", "success");
    setEditingStatus(null);
  }

  async function handleBulkStatusChange(newStatus: string) {
    setBulkLoading(true);
    const ids = [...selected];
    const results = await Promise.all(ids.map((id) => updateInvoiceStatus(id, newStatus)));
    const errors = results.filter(r => r?.error);
    if (errors.length > 0) {
      addToast(errors[0].error!, "error");
      setBulkLoading(false);
      return;
    }
    setInvoices((prev) => prev.map((inv) => ids.includes(inv.id) ? { ...inv, status: newStatus } : inv));
    addToast(`${ids.length} invoice${ids.length > 1 ? "s" : ""} updated`, "success");
    setSelected(new Set());
    setBulkLoading(false);
  }

  async function handleExportCSV() {
    setExporting(true);
    try {
      const supabase = createClient();
      if (!supabase) return;
      let query = supabase.from("invoices").select("*, client:clients(name, email, phone, company), proposal:proposals(id, title)");
      if (search) { query = query.or(`invoice_number.ilike.%${sanitizeSearch(search)}%,client.name.ilike.%${sanitizeSearch(search)}%`); }
      if (statusFilter !== "all") { query = query.eq("status", statusFilter); }
      const { data } = await query;
      downloadCSV(data || [], CSV_COLUMNS, `invoices-${new Date().toISOString().slice(0, 10)}.csv`);
      addToast("CSV exported", "success");
    } catch (err) {
      addToast((err as Error).message || "Failed to export CSV", "error");
    }
    setExporting(false);
  }

  async function handleCheckOverdue() {
    setCheckingOverdue(true);
    try {
      const supabase = createClient();
      if (!supabase) return;
      const { data: allInvoices } = await supabase
        .from("invoices").select("id, status, due_date");
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const overdueIds: number[] = [];
      (allInvoices || []).forEach((inv) => {
        if (inv.status === "sent" && inv.due_date) {
          if (new Date(inv.due_date) < today) overdueIds.push(inv.id);
        }
      });
      if (overdueIds.length > 0) {
        await markInvoiceAsOverdue(overdueIds);
        setInvoices((prev) => prev.map((inv) =>
          overdueIds.includes(inv.id) ? { ...inv, status: "overdue" } : inv
        ));
      }
      const result = await checkOverdueInvoices();
      addToast(`Overdue check done — ${result.sent} reminder${result.sent !== 1 ? "s" : ""} sent`, result.errors.length ? "warning" : "success");
    } catch (err) {
      addToast((err as Error).message || "Overdue check failed", "error");
    }
    setCheckingOverdue(false);
  }

  async function handleCreate(formData: FormData) {
    const result = await createInvoice(formData);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    setShowNewInvoice(false);
    addToast("Invoice created", "success");
    fetchData();
  }

  async function handleUpdate(formData: FormData) {
    const result = await updateInvoice(formData);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    setEditingInvoice(null);
    addToast("Invoice updated", "success");
    fetchData();
  }

  async function handleDelete(id: number) {
    setIsDeleting(true);
    const result = await deleteInvoice(id);
    if (result?.error) {
      addToast(result.error, "error");
      setDeleteTarget(null);
      setIsDeleting(false);
      return;
    }
    setInvoices((prev) => prev.filter((inv) => inv.id !== id));
    setTotal((prev) => Math.max(0, prev - 1));
    if (viewInvoice?.id === id) setViewInvoice(null);
    addToast("Invoice deleted", "success");
    setDeleteTarget(null);
    setIsDeleting(false);
  }

  /** One installment. The server completes the invoice when the balance hits zero. */
  async function handleRecordPayment(id: number, total: number) {
    const raw = window.prompt(`Amount received (invoice total ${total.toFixed(2)})`, "");
    if (raw === null) return;
    const amount = Number(raw.replace(/,/g, "").trim());
    if (!Number.isFinite(amount) || amount <= 0) {
      addToast("Enter a valid amount", "error");
      return;
    }
    setActionLoading("payment");
    const result = (await recordInvoicePayment({ invoiceId: id, amount })) as {
      error?: string;
      status?: string;
      balance?: number;
    };
    setActionLoading(null);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    const status = result?.status || "paid";
    setInvoices((prev) => prev.map((inv) => (inv.id === id ? { ...inv, status } : inv)));
    setViewInvoice((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
    addToast(
      status === "paid"
        ? "Paid in full · project completed"
        : `Payment recorded · balance ${(result?.balance ?? 0).toFixed(2)}`,
      "success"
    );
    fetchData();
  }

  async function handleMarkAsPaid(id: number) {
    setActionLoading("paid");
    const paidAt = new Date().toISOString();
    const result = (await markInvoiceAsPaid(id, paidAt)) as { error?: string; whatsappUrl?: string | null };
    if (result?.error) {
      addToast(result.error, "error");
      setActionLoading(null);
      return;
    }
    setInvoices((prev) => prev.map((inv) => (inv.id === id ? { ...inv, status: "paid", paid_at: paidAt } : inv)));
    if (viewInvoice?.id === id) {
      setViewInvoice((prev) => prev ? { ...prev, status: "paid", paid_at: paidAt } : null);
    }
    addToast("Invoice marked as paid — confirmation email sent", "success");
    if (result?.whatsappUrl) {
      window.open(result.whatsappUrl, "_blank");
    }
    setActionLoading(null);
  }

  async function handleSendConfirmation(id: number) {
    setActionLoading("confirm");
    const result = (await sendPaymentConfirmationAction(id)) as { error?: string; whatsappUrl?: string | null };
    if (result?.error) {
      addToast(result.error, "error");
    } else {
      addToast("Payment confirmation sent", "success");
      if (result?.whatsappUrl) {
        window.open(result.whatsappUrl, "_blank");
      }
    }
    setActionLoading(null);
  }

  async function handleMarkAsOverdue(id: number) {
    setActionLoading("overdue");
    const result = await markInvoiceAsOverdue(id);
    if (result?.error) {
      addToast(result.error, "error");
    } else {
      setInvoices((prev) => prev.map((inv) => (inv.id === id ? { ...inv, status: "overdue" } : inv)));
      if (viewInvoice?.id === id) {
        setViewInvoice((prev) => prev ? { ...prev, status: "overdue" } : null);
      }
      addToast("Invoice marked as overdue", "success");
    }
    setActionLoading(null);
  }

  async function handleCancelInvoice() {
    if (!viewInvoice) return;
    setActionLoading("cancel");
    const result = await cancelInvoice(viewInvoice.id);
    if (result?.error) {
      addToast(result.error, "error");
      setActionLoading(null);
      return;
    }
    setInvoices((prev) => prev.map((inv) => (inv.id === viewInvoice.id ? { ...inv, status: "cancelled" } : inv)));
    setViewInvoice((prev) => prev ? { ...prev, status: "cancelled" } : null);
    addToast("Invoice cancelled", "success");
    setActionLoading(null);
  }

  async function handleSend(id: number) {
    setSending(id);
    const result = await sendInvoice(id);
    if (result?.error) {
      addToast(result.error, "error");
    } else {
      setInvoices((prev) => prev.map((inv) => (inv.id === id ? { ...inv, status: "sent", sent_at: new Date().toISOString() } : inv)));
      if (viewInvoice?.id === id) {
        setViewInvoice((prev) => prev ? { ...prev, status: "sent", sent_at: new Date().toISOString() } : null);
      }
      addToast("Invoice sent to client", "success");
    }
    setSending(null);
  }

  if (loading && !hasLoaded) {
    return (
      <div className="flex items-center justify-center h-64 p-6 lg:p-8">
        <div className="flex items-center gap-3 text-a-text-muted">
          <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
          <span className="text-sm">Loading invoices...</span>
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
          <h1 className="text-[30px] font-semibold tracking-tight text-a-text leading-tight">Invoices</h1>
          <p className="mt-1 text-sm text-a-text-muted tabular-nums">{total} invoice{total !== 1 ? "s" : ""}</p>
        </div>
        <button
          onClick={() => setShowNewInvoice(true)}
          className="inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
        >
          <Plus size={15} />
          New Invoice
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
          {exporting ? "Exporting..." : "CSV"}
        </button>
        <button
          onClick={handleCheckOverdue}
          disabled={checkingOverdue}
          className="rounded-full border border-a-red/30 bg-a-error-tint px-3 py-1 text-xs text-a-red-text hover:text-a-red-text hover:bg-a-error-tint transition-colors disabled:opacity-40"
          aria-label="Check overdue invoices"
        >
          <Clock size={12} className="inline mr-1" />
          {checkingOverdue ? "Checking..." : "Check Overdue"}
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
          label="Sort invoices"
          options={[
            { value: "newest", label: "Newest" },
            { value: "oldest", label: "Oldest" },
            { value: "amount", label: "Amount" },
            { value: "number", label: "Invoice #" },
          ]}
        />
      </Toolbar>

      {invoices.length === 0 && !loading ? (
        <div className="border border-a-border bg-a-card p-12 text-center rounded-a-md">
          <Receipt size={40} className="mx-auto text-a-text-muted mb-4" />
          <p className="text-sm text-a-text-muted">
            {hasFilters ? "No invoices match your filters" : "No invoices yet \u2014 create your first invoice to get started"}
          </p>
          {!hasFilters && (
            <button
              onClick={() => setShowNewInvoice(true)}
              className="mt-4 inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
            >
              <Plus size={15} />
              New Invoice
            </button>
          )}
        </div>
      ) : (
        <>
          {invoices.length > 0 && (
            <div className={`relative transition-opacity duration-200 ${loading ? "opacity-40 pointer-events-none select-none" : ""}`}>
              <DesktopTable
                items={invoices}
                onView={setViewInvoice}
                onEdit={setEditingInvoice}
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
                items={invoices}
                onView={setViewInvoice}
                onEdit={setEditingInvoice}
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

      <InvoiceFormModal
        key={formResetKey}
        open={showNewInvoice}
        onClose={() => { setShowNewInvoice(false); setPrefill({ clientId: "", projectId: "" }); setFormResetKey(k => k + 1); window.history.replaceState(null, "", "/admin/invoices"); }}
        onSubmit={handleCreate}
        initialClientId={prefill.clientId}
        initialProjectId={prefill.projectId}
        clients={clients}
        bankAccounts={bankAccounts}
        projects={projects}
        proposalId={searchParams.get("proposalId")}
        title="New Invoice"
      />

      {editingInvoice && (
        <InvoiceFormModal
          open={!!editingInvoice}
          onClose={() => setEditingInvoice(null)}
          onSubmit={handleUpdate}
          clients={clients}
          bankAccounts={bankAccounts}
          projects={projects}
          invoice={editingInvoice}
          title="Edit Invoice"
        />
      )}

      <InvoiceDetailDrawer
        invoice={viewInvoice}
        onClose={() => setViewInvoice(null)}
        onEdit={setEditingInvoice}
        onSend={handleSend}
        onMarkAsPaid={handleMarkAsPaid}
        onRecordPayment={handleRecordPayment}
        onSendConfirmation={handleSendConfirmation}
        onMarkAsOverdue={handleMarkAsOverdue}
        onDelete={setDeleteTarget}
        onCancel={handleCancelInvoice}
        sending={sending}
        actionLoading={actionLoading}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete invoice"
        message="Are you sure you want to delete this invoice? This action cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={isDeleting}
        onConfirm={() => handleDelete(deleteTarget!)}
        onCancel={() => { if (!isDeleting) setDeleteTarget(null) }}
      />
      <ConfirmDialog
        open={bulkConfirm === "delete"}
        title="Delete invoices"
        message={`Are you sure you want to delete ${selected.size} invoice${selected.size !== 1 ? "s" : ""}? This action cannot be undone.`}
        confirmLabel="Delete All"
        destructive
        loading={isDeleting}
        onConfirm={handleBulkDelete}
        onCancel={() => { if (!isDeleting) setBulkConfirm(null) }}
      />
    </div>
  );
}

function SortIcon({ column, col, dir }: { column: string; col?: string; dir?: string }) {
  if (col !== column) return null;
  return dir === "asc" ? (
    <ChevronUp size={11} className="inline ml-0.5 text-a-accent" />
  ) : (
    <ChevronDown size={11} className="inline ml-0.5 text-a-accent" />
  );
}

interface DesktopTableProps {
  items: InvoiceRow[];
  onView: (inv: InvoiceRow) => void;
  onEdit: (inv: InvoiceRow) => void;
  onSend: (id: number) => void;
  onDelete: (id: number) => void;
  onStatusChange: (id: number, newStatus: string) => void;
  editingStatus?: number | null;
  sending?: number | null;
  selected: Set<number>;
  onToggleSelect: (id: number) => void;
  onToggleSelectAll: () => void;
  col?: string;
  dir?: string;
  onColSort: (col: string) => void;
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
            <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("invoice_number")}>
              Invoice<SortIcon column="invoice_number" col={col} dir={dir} />
            </th>
            <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Client</th>
            <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("status")}>
              Status<SortIcon column="status" col={col} dir={dir} />
            </th>
            <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("total")}>
              Amount<SortIcon column="total" col={col} dir={dir} />
            </th>
            <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("created_at")}>
              Created<SortIcon column="created_at" col={col} dir={dir} />
            </th>
            <th className="px-5 py-3.5 text-right text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((inv) => (
            <tr key={inv.id} className="border-b border-a-border transition-colors hover:bg-a-pressed-fill last:border-0">
              <td className="px-5 py-3.5">
                <Checkbox
                  checked={selected.has(inv.id)}
                  onChange={() => onToggleSelect(inv.id)}
                  label={`Select invoice ${inv.invoice_number}`}
                />
              </td>
              <td className="px-5 py-3.5">
                <button
                  onClick={() => onView(inv)}
                  className="text-left text-sm text-a-text font-medium transition-colors hover:text-a-accent"
                >
                  {inv.invoice_number}
                </button>
              </td>
              <td className="px-5 py-3.5">
                {inv.client ? (
                  <div>
                    <span className="text-sm text-a-text-muted">{inv.client.name}</span>
                    {inv.client.company && (
                      <span className="block text-xs text-a-text-muted">{inv.client.company}</span>
                    )}
                  </div>
                ) : (
                  <span className="text-sm text-a-text-muted">—</span>
                )}
              </td>
              <td className="px-5 py-3.5">
                <StatusSelect
                  value={inv.status}
                  onChange={(val) => onStatusChange(inv.id, val)}
                  disabled={editingStatus === inv.id}
                  options={statusList}
                />
              </td>
              <td className="px-5 py-3.5 text-sm text-a-text-muted tabular-nums">
                {getCurrencySymbol(inv.currency)}{Number(inv.total).toFixed(2)}
              </td>
              <td className="px-5 py-3.5 text-xs text-a-text-muted tabular-nums">
                <span className="flex items-center gap-1.5">
                  <Calendar size={11} className="text-a-text-muted" />
                  {formatDate(inv.created_at)}
                </span>
              </td>
              <td className="px-5 py-3.5 text-right">
                <div className="flex items-center justify-end gap-0.5">
                  <IconButton onClick={() => onView(inv)} icon={Eye} label="View details" />
                  <IconButton onClick={() => window.open(`/preview/invoice/${inv.id}`, "_blank")} icon={Printer} label="Print / PDF" className="text-a-text-faint hover:text-a-text-muted" />
                  {inv.client?.phone && (
                    <IconButton
                      onClick={async () => {
                        const t = inv.share_token || (await ensureShareToken("invoice", inv.id) as { token?: string }).token;
                        const pdfUrl = t ? `${getSiteUrl()}/api/pdf/invoice/${inv.id}?token=${t}` : "";
                        const waMsg = inv.status === "paid"
                          ? `Hi ${inv.client!.name}!\n\nPayment received for Invoice ${inv.invoice_number}\nAmount: ${getCurrencySymbol(inv.currency)}${Number(inv.total).toFixed(2)}\n\nThank you for your business!\n\nView receipt:\n${pdfUrl || ""}`
                          : `Hi ${inv.client!.name}!\n\nInvoice ${inv.invoice_number} has been issued\nAmount: ${getCurrencySymbol(inv.currency)}${Number(inv.total).toFixed(2)}\n\nPlease review at:\n${pdfUrl || "Check your email for the PDF."}\n\nLet me know if you have any questions!`;
                        window.open(`https://wa.me/${inv.client!.phone!.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(waMsg)}`, "_blank")}
                      }
                      icon={MessageCircle}
                      label="Share via WhatsApp"
                      className="text-a-emerald-text hover:text-a-emerald-text hover:bg-a-success-tint"
                    />
                  )}
                  {(inv.status === "draft" || inv.status === "sent") && (
                    <IconButton
                      onClick={() => onEdit(inv)}
                      icon={Pencil}
                      label="Edit invoice"
                      className="text-a-text-faint hover:text-a-text-muted"
                    />
                  )}
                  {inv.status === "draft" && (
                    <IconButton
                      onClick={() => onSend(inv.id)}
                      disabled={sending === inv.id}
                      icon={Send}
                      label="Send invoice"
                      className="text-a-accent hover:text-a-accent hover:bg-a-accent/[0.04]"
                    />
                  )}
                  {inv.status === "draft" && (
                    <IconButton
                      onClick={() => onDelete(inv.id)}
                      icon={Trash2}
                      label="Delete invoice"
                      className="text-a-red-text hover:text-a-red-text hover:bg-a-error-tint"
                    />
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface MobileCardsProps {
  items: InvoiceRow[];
  onView: (inv: InvoiceRow) => void;
  onEdit: (inv: InvoiceRow) => void;
  onSend: (id: number) => void;
  onDelete: (id: number) => void;
  onStatusChange: (id: number, newStatus: string) => void;
  editingStatus?: number | null;
  sending?: number | null;
  selected: Set<number>;
  onToggleSelect: (id: number) => void;
}

function MobileCards({ items, onView, onEdit, onSend, onDelete, onStatusChange, editingStatus, sending, selected, onToggleSelect }: MobileCardsProps) {
  return (
    <div className="sm:hidden space-y-3">
      {items.map((inv) => (
        <div key={inv.id} className="border border-a-border bg-a-card p-4 rounded-a-md">
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <Checkbox
                checked={selected.has(inv.id)}
                onChange={() => onToggleSelect(inv.id)}
                label={`Select invoice ${inv.invoice_number}`}
              />
              <div className="min-w-0">
                <button
                  onClick={() => onView(inv)}
                  className="text-sm font-medium text-a-text hover:text-a-accent transition-colors text-left"
                >
                  {inv.invoice_number}
                </button>
                {inv.client && (
                  <p className="text-xs text-a-text-muted mt-0.5">{inv.client.name}{inv.client.company ? ` \u2022 ${inv.client.company}` : ""}</p>
                )}
              </div>
            </div>
            <StatusSelect
              value={inv.status}
              onChange={(val) => onStatusChange(inv.id, val)}
              disabled={editingStatus === inv.id}
              options={statusList}
            />
          </div>
          <div className="flex items-center justify-between mt-2">
            <span className="text-sm text-a-text-muted tabular-nums font-medium">{getCurrencySymbol(inv.currency)}{Number(inv.total).toFixed(2)}</span>
            <span className="text-[10px] text-a-text-muted tabular-nums">{formatDate(inv.created_at)}</span>
          </div>
          <div className="flex items-center justify-end gap-1 mt-2 pt-2 border-t border-a-border">
            <IconButton onClick={() => onView(inv)} icon={Eye} label="View details" />
            <IconButton onClick={() => window.open(`/preview/invoice/${inv.id}`, "_blank")} icon={Printer} label="Print / PDF" />
            {inv.client?.phone && (
                <IconButton
                  onClick={async () => {
                    const t = inv.share_token || (await ensureShareToken("invoice", inv.id) as { token?: string }).token;
                    const pdfUrl = t ? `${getSiteUrl()}/api/pdf/invoice/${inv.id}?token=${t}` : "";
                    const waMsg = inv.status === "paid"
                      ? `Hi ${inv.client!.name}!\n\nPayment received for Invoice ${inv.invoice_number}\nAmount: ${getCurrencySymbol(inv.currency)}${Number(inv.total).toFixed(2)}\n\nThank you for your business!\n\nView receipt:\n${pdfUrl || ""}`
                      : `Hi ${inv.client!.name}!\n\nInvoice ${inv.invoice_number} has been issued\nAmount: ${getCurrencySymbol(inv.currency)}${Number(inv.total).toFixed(2)}\n\nPlease review at:\n${pdfUrl || "Check your email for the PDF."}\n\nLet me know if you have any questions!`;
                    window.open(`https://wa.me/${inv.client!.phone!.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(waMsg)}`, "_blank")}
                }
                icon={MessageCircle}
                label="Share via WhatsApp"
                className="text-a-emerald-text hover:text-a-emerald-text hover:bg-a-success-tint"
              />
            )}
            {(inv.status === "draft" || inv.status === "sent") && (
              <IconButton onClick={() => onEdit(inv)} icon={Pencil} label="Edit invoice" />
            )}
            {inv.status === "draft" && (
              <IconButton
                onClick={() => onSend(inv.id)}
                disabled={sending === inv.id}
                icon={Send}
                label="Send invoice"
                className="text-a-accent hover:text-a-accent hover:bg-a-accent/[0.04]"
              />
            )}
            {inv.status === "draft" && (
              <IconButton
                onClick={() => onDelete(inv.id)}
                icon={Trash2}
                label="Delete invoice"
                className="text-a-red-text hover:text-a-red-text hover:bg-a-error-tint"
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

interface InvoiceFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (formData: FormData) => void | Promise<void>;
  clients: ClientRow[];
  bankAccounts: BankAccountRow[];
  projects: ProjectOption[];
  invoice?: InvoiceRow | null;
  title: string;
  proposalId?: string | null;
  initialClientId?: string;
  initialProjectId?: string;
}

function InvoiceFormModal({ open, onClose, onSubmit, clients, bankAccounts, projects, invoice, title, proposalId, initialClientId, initialProjectId }: InvoiceFormModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [items, setItems] = useState<InvoiceLineItem[]>(
    invoice?.items?.length ? invoice.items : [{ description: "", quantity: 1, rate: 0 }]
  );
  const [taxRate, setTaxRate] = useState(() => {
    if (invoice?.tax && invoice?.items) {
      const sub = invoice.items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0), 0);
      return sub > 0 ? (Number(invoice.tax) / sub) * 100 : 0;
    }
    return 0;
  });
  const [currency, setCurrency] = useState(invoice?.currency || "USD");
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [bankAccountId, setBankAccountId] = useState(invoice?.bank_account_id || "");
  const [projectId, setProjectId] = useState(String((invoice as { project_id?: number | null } | null)?.project_id ?? initialProjectId ?? ""));
  const [clientId, setClientId] = useState<string | number>(invoice?.client_id || initialClientId || "");
  const trapRef = useFocusTrap(open);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const addToast = useToast();

  const currencySymbol = getCurrencySymbol(currency);

  function handleWheel(e: React.WheelEvent) {
    const el = scrollRef.current;
    if (!el) return;
    const atTop = el.scrollTop === 0;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    if ((atTop && e.deltaY < 0) || (atBottom && e.deltaY > 0)) return;
    el.scrollTop += e.deltaY;
    e.preventDefault();
  }

  useEffect(() => {
    if (open && !invoice && proposalId) {
      getProposalPricing(proposalId).then((rawData) => {
        const data = rawData as { pricing?: { description?: string; title?: string; quantity?: number; rate?: number; amount?: number }[] | null };
        if (data?.pricing?.length) {
          setItems(data.pricing.map((p) => ({
            description: p.description || p.title || "",
            quantity: p.quantity || 1,
            rate: p.rate || p.amount || 0,
          })));
        }
      }).catch(() => {});
    }
  }, [open, invoice, proposalId]);

  useEffect(() => {
    if (open) {
      const handleEscape = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [open, onClose]);

  const subtotal = items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0), 0);
  const taxAmount = subtotal * (Number(taxRate) / 100);
  const total = subtotal + taxAmount;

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
    if (!clientId) {
      addToast("Please select a client", "error");
      return;
    }
    const validItems = items.filter((i) => i.description.trim() || (Number(i.rate) || 0) > 0);
    if (validItems.length === 0) {
      addToast("Add at least one line item", "error");
      return;
    }
    setSubmitting(true);
    const fd = new FormData(e.target as HTMLFormElement);
    fd.set("client_id", String(clientId));
    fd.set("items", JSON.stringify(validItems));
    fd.set("tax", String(taxAmount.toFixed(2)));
    fd.set("currency", currency);
    fd.set("bank_account_id", String(bankAccountId));
    fd.set("project_id", projectId ? String(projectId) : "");
    if (invoice) fd.set("id", String(invoice.id));
    if (proposalId) fd.set("proposal_id", proposalId);
    await onSubmit(fd);
    setSubmitting(false);
  }

  if (!open) return null;

  return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="invoice-form-title">
      <div className="absolute inset-0 bg-a-overlay-scrim" onClick={onClose} />
      <div ref={(el) => { (trapRef as { current: HTMLDivElement | null }).current = el; scrollRef.current = el }} onWheel={handleWheel} className="relative w-full max-w-2xl max-h-full overflow-y-auto border border-a-border bg-a-card shadow-a-float rounded-a-md">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-a-border bg-a-card px-6 py-4">
          <h2 id="invoice-form-title" className="text-lg font-semibold tracking-tight text-a-text">{title}</h2>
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField label="Invoice Number" name="invoice_number" placeholder="Auto-generated" defaultValue={invoice?.invoice_number || ""} disabled />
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
                          key={c.label}
                          type="button"
                          onClick={() => { setCurrency(c.label); setCurrencyOpen(false); }}
                          className={`w-full px-3.5 py-2 text-left flex items-center gap-2 text-sm transition-colors ${currency === c.label ? "bg-a-pressed-fill text-a-text" : "text-a-text-muted hover:bg-a-pressed-fill hover:text-a-text"}`}
                        >
                          <span className="text-a-text-muted">{c.symbol}</span>
                          <span>{c.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div>
                <label htmlFor="field-client_id" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Client
                </label>
                <select
                  id="field-client_id"
                  name="client_id"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  style={{ colorScheme: "dark" }}
                >
                  <option value="">No client linked</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.company ? ` (${c.company})` : ""}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-3">
                Line Items
              </label>
              <div className="space-y-2">
                <div className="hidden sm:grid sm:grid-cols-[1fr_80px_100px_80px_32px] gap-2 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase px-3">
                  <span>Description</span>
                  <span className="text-right">Qty</span>
                  <span className="text-right">Rate</span>
                  <span className="text-right">Amount</span>
                </div>
                {items.map((item, i) => (
                  <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_80px_100px_80px_32px] gap-2 items-center border border-a-border bg-a-input-fill p-2.5 rounded-a-md">
                    <input
                      value={item.description}
                      onChange={(e) => updateItem(i, "description", e.target.value)}
                      placeholder="Item description"
                      className="w-full bg-transparent text-sm text-a-text placeholder-a-text-faint outline-none"
                    />
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={item.quantity}
                      onChange={(e) => updateItem(i, "quantity", Number(e.target.value))}
                      className="w-full bg-transparent text-sm text-a-text text-right outline-none"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.rate}
                      onChange={(e) => updateItem(i, "rate", Number(e.target.value))}
                      className="w-full bg-transparent text-sm text-a-text text-right outline-none"
                    />
                    <span className="text-sm text-a-text-muted text-right tabular-nums">
                      {currencySymbol}{((Number(item.quantity) || 0) * (Number(item.rate) || 0)).toFixed(2)}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(i)}
                        className="p-1 text-a-red-text hover:text-a-red-text transition-colors text-right"
                        aria-label="Remove item"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex items-center gap-1.5 text-xs text-a-accent hover:text-a-accent transition-colors px-3 py-1.5"
                >
                  <PlusCircle size={13} />
                  Add item
                </button>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 border-t border-a-border pt-3">
              <div className="flex items-center gap-4 text-sm">
                <span className="text-xs text-a-text-muted">Subtotal</span>
                <span className="text-a-text-muted w-28 text-right tabular-nums">{currencySymbol}{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-4 text-sm">
                <span className="text-xs text-a-text-muted">Tax</span>
                <div className="relative w-28">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={taxRate || ""}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    placeholder="0"
                    className="w-full bg-transparent text-sm text-a-text text-right outline-none border-b border-a-border pr-5"
                  />
                  <span className="absolute right-0 top-1/2 -translate-y-1/2 text-xs text-a-text-muted">%</span>
                </div>
                {taxAmount > 0 && (
                  <span className="text-xs text-a-text-muted tabular-nums w-20 text-right">{currencySymbol}{taxAmount.toFixed(2)}</span>
                )}
              </div>
              <div className="flex items-center gap-4 text-sm font-semibold border-t border-a-border pt-1.5">
                <span className="text-xs text-a-text-muted">Total</span>
                <span className="text-a-text w-28 text-right tabular-nums">{currencySymbol}{total.toFixed(2)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="field-due_date" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Due Date
                </label>
                <input
                  id="field-due_date"
                  name="due_date"
                  type="date"
                  defaultValue={invoice?.due_date || ""}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
              <div>
                <label htmlFor="field-project" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Project
                </label>
                <select
                  id="field-project"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  style={{ colorScheme: "dark" }}
                >
                  <option value="">No project linked</option>
                  {(projects || [])
                    .filter((p) => !clientId || String(p.client_id) === String(clientId))
                    .map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                </select>
              </div>
              <div>
                <label htmlFor="field-bank_account" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                  Bank Account
                </label>
                <select
                  id="field-bank_account"
                  value={bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  style={{ colorScheme: "dark" }}
                >
                  <option value="">No bank account</option>
                  {(bankAccounts || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}{b.bank_name ? ` — ${b.bank_name}` : ""}{b.currency ? ` (${b.currency})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="field-notes" className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
                Notes
              </label>
              <textarea
                id="field-notes"
                name="notes"
                rows={2}
                placeholder="Payment instructions, thank you note, etc."
                defaultValue={invoice?.notes || ""}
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
                rows={2}
                placeholder="Payment terms, late fees, etc."
                defaultValue={invoice?.terms || ""}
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
                {submitting ? "Saving..." : invoice ? "Save Changes" : "Create Invoice"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

interface InvoiceDetailDrawerProps {
  invoice?: InvoiceRow | null;
  onClose: () => void;
  onEdit: (inv: InvoiceRow) => void;
  onSend: (id: number) => void;
  onMarkAsPaid: (id: number) => void;
  onRecordPayment: (id: number, total: number) => void;
  onSendConfirmation: (id: number) => void;
  onMarkAsOverdue: (id: number) => void;
  onDelete: (id: number) => void;
  onCancel: () => void;
  sending?: number | null;
  actionLoading?: string | null;
}

function InvoiceDetailDrawer({ invoice, onClose, onEdit, onSend, onMarkAsPaid, onRecordPayment, onSendConfirmation, onMarkAsOverdue, onDelete, onCancel, sending, actionLoading }: InvoiceDetailDrawerProps) {
  const trapRef = useFocusTrap(!!invoice);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!invoice) return;
    function handleKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [invoice, onClose]);

  if (!invoice) return null;
  const drawerCurrency = getCurrencySymbol(invoice.currency);

  function handleWheel(e: React.WheelEvent) {
    const el = scrollRef.current;
    if (!el) return;
    const atTop = el.scrollTop === 0;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    if ((atTop && e.deltaY < 0) || (atBottom && e.deltaY > 0)) return;
    el.scrollTop += e.deltaY;
    e.preventDefault();
  }

  return (
    <AnimatePresence>
      {invoice && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-a-overlay-scrim"
            onClick={onClose}
          />
          <motion.div
            ref={(el) => { (trapRef as { current: HTMLDivElement | null }).current = el; scrollRef.current = el }}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="fixed right-0 top-0 z-50 h-full w-full max-w-2xl border-l border-a-border bg-a-card shadow-a-float overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invoice-detail-title"
            onWheel={handleWheel}
          >
            <div className="sticky top-0 flex items-center justify-between border-b border-a-border bg-a-card px-6 py-4 z-10">
              <h2 id="invoice-detail-title" className="text-base font-semibold tracking-tight text-a-text">
                {invoice.invoice_number}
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
                <span className={`inline-flex items-center px-3 py-1 text-xs font-semibold border ${statusColor(invoice.status)}`}>
                  {statusList.find((s) => s.value === invoice.status)?.label || invoice.status}
                </span>
                {invoice.sent_at && (
                  <span className="flex items-center gap-1.5 text-[10px] text-a-text-muted tabular-nums">
                    <Send size={11} />
                    Sent {formatDate(invoice.sent_at)}
                  </span>
                )}
              </div>

              {invoice.client && (
                <div className="flex items-center gap-3 pb-4 border-b border-a-border">
                  <div className="flex h-10 w-10 items-center justify-center text-sm font-bold border border-a-accent/30 bg-a-accent-soft text-a-accent">
                    {invoice.client.name?.charAt(0)?.toUpperCase() || "?"}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-a-text">{invoice.client.name}</p>
                    {invoice.client.email && (
                      <a href={`mailto:${invoice.client.email}`} className="text-xs text-a-text-muted hover:text-a-accent transition-colors">
                        {invoice.client.email}
                      </a>
                    )}
                    {invoice.client.company && (
                      <span className="block text-xs text-a-text-muted">{invoice.client.company}</span>
                    )}
                  </div>
                </div>
              )}

              {invoice.proposal && (
                <div className="flex items-center gap-3 pb-4 border-b border-a-border">
                  <div className="flex h-10 w-10 items-center justify-center text-sm font-bold border border-a-accent/30 bg-a-accent-soft text-a-accent">
                    <FileText size={16} />
                  </div>
                  <div>
                    <p className="text-xs text-a-text-muted">From Proposal</p>
                    <p className="text-sm font-medium text-a-text">{invoice.proposal.title || `Proposal #${invoice.proposal.id}`}</p>
                  </div>
                </div>
              )}

              {invoice.items && invoice.items.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-3">Line Items</p>
                  <div className="border border-a-border divide-y divide-a-border rounded-a-md">
                    {invoice.items.map((item, i) => {
                      const amount = (Number(item.quantity) || 0) * (Number(item.rate) || 0);
                      return (
                        <div key={i} className="flex items-center justify-between px-4 py-2.5">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-a-text">{item.description}</p>
                            <p className="text-xs text-a-text-muted tabular-nums mt-0.5">
                              {item.quantity} &times; {drawerCurrency}{Number(item.rate).toFixed(2)}
                            </p>
                          </div>
                          <span className="text-sm text-a-text-muted tabular-nums shrink-0 ml-4">
                            {drawerCurrency}{amount.toFixed(2)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex flex-col items-end gap-1 mt-3 text-sm">
                    <div className="flex items-center gap-6">
                      <span className="text-xs text-a-text-muted">Subtotal</span>
                      <span className="text-a-text-muted w-24 text-right tabular-nums">{drawerCurrency}{Number(invoice.subtotal || 0).toFixed(2)}</span>
                    </div>
                    {Number(invoice.tax) > 0 && (
                      <div className="flex items-center gap-6">
                        <span className="text-xs text-a-text-muted">Tax</span>
                        <span className="text-a-text-muted w-24 text-right tabular-nums">{drawerCurrency}{Number(invoice.tax).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-6 font-semibold border-t border-a-border pt-1.5">
                      <span className="text-xs text-a-text-muted">Total</span>
                      <span className="text-a-text w-24 text-right tabular-nums">{drawerCurrency}{Number(invoice.total || 0).toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              )}

              {invoice.due_date && (
                <div className="flex items-center gap-2 text-[10px] text-a-text-muted tabular-nums">
                  <Calendar size={11} />
                  Due: {invoice.due_date}
                </div>
              )}

              {invoice.paid_at && (
                <div className="flex items-center gap-2 text-[10px] text-a-emerald-text tabular-nums">
                  <CheckCircle size={11} />
                  Paid {formatDate(invoice.paid_at)}
                </div>
              )}

              {invoice.notes && (
                <div className="border border-a-border bg-a-card shadow-a-card p-4 rounded-a-lg">
                  <p className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-1">Notes</p>
                  <p className="text-sm text-a-text-muted whitespace-pre-wrap">{invoice.notes}</p>
                </div>
              )}

              {invoice.terms && (
                <div className="border border-a-border bg-a-card shadow-a-card p-4 rounded-a-lg">
                  <p className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-1">Terms & Conditions</p>
                  <p className="text-sm text-a-text-muted whitespace-pre-wrap">{invoice.terms}</p>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-[10px] text-a-text-muted tabular-nums">
                <Calendar size={11} />
                Created {formatDate(invoice.created_at)}
              </div>

              <div className="flex items-center gap-2 border-t border-a-border pt-4">
                <button
                  onClick={() => window.open(`/preview/invoice/${invoice.id}`, "_blank")}
                  className="inline-flex items-center gap-2 border border-a-border px-4 py-2.5 text-xs font-medium text-a-text-muted transition-all hover:bg-a-pressed-fill hover:text-a-text rounded-a-md"
                >
                  <Printer size={13} />
                  Print / PDF
                </button>
                <button
                  onClick={() => window.open(`/api/documents/invoice/${invoice.id}`, "_blank")}
                  className="inline-flex items-center gap-2 border border-a-border px-4 py-2.5 text-xs font-medium text-a-text-muted transition-all hover:bg-a-pressed-fill hover:text-a-text rounded-a-md"
                >
                  <FileText size={13} />
                  PDF
                </button>
                {(invoice.status === "partial" || invoice.status === "paid") && (
                  <button
                    onClick={() => window.open(`/api/documents/receipt/${invoice.id}`, "_blank")}
                    className="inline-flex items-center gap-2 border border-a-border px-4 py-2.5 text-xs font-medium text-a-text-muted transition-all hover:bg-a-pressed-fill hover:text-a-text rounded-a-md"
                  >
                    <Receipt size={13} />
                    Receipt
                  </button>
                )}
                {invoice.client?.phone && (
                  <button
                    onClick={async () => {
                      const t = invoice.share_token || (await ensureShareToken("invoice", invoice.id) as { token?: string }).token;
                      const pdfUrl = t ? `${getSiteUrl()}/api/pdf/invoice/${invoice.id}?token=${t}` : "";
                      const waMsg = invoice.status === "paid"
                        ? `Hi ${invoice.client!.name}!\n\nPayment received for Invoice ${invoice.invoice_number}\nAmount: ${drawerCurrency}${Number(invoice.total).toFixed(2)}\n\nThank you for your business!\n\nView receipt:\n${pdfUrl || ""}`
                        : `Hi ${invoice.client!.name}!\n\nInvoice ${invoice.invoice_number} has been issued\nAmount: ${drawerCurrency}${Number(invoice.total).toFixed(2)}\n\nPlease review at:\n${pdfUrl || "Check your email for the PDF."}\n\nLet me know if you have any questions!`;
                      window.open(`https://wa.me/${invoice.client!.phone!.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(waMsg)}`, "_blank")}
                    }
                    className="inline-flex items-center gap-2 border border-a-emerald/30 px-4 py-2.5 text-xs font-semibold text-a-emerald-text transition-all hover:bg-a-success-tint"
                  >
                    <MessageCircle size={13} />
                    WhatsApp
                  </button>
                )}
                {(invoice.status === "draft" || invoice.status === "sent") && (
                  <button
                    onClick={() => onEdit(invoice)}
                    className="inline-flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
                  >
                    <Pencil size={13} />
                    Edit
                  </button>
                )}
                {invoice.status === "draft" && (
                  <button
                    onClick={() => onSend(invoice.id)}
                    disabled={sending === invoice.id}
                    className="inline-flex items-center gap-2 border border-a-accent/30 px-4 py-2.5 text-xs font-semibold text-a-accent transition-all hover:bg-a-accent/[0.04] disabled:opacity-40"
                  >
                    <Send size={13} />
                    {sending === invoice.id ? "Sending..." : "Send to Client"}
                  </button>
                )}
                {(invoice.status === "sent" || invoice.status === "overdue" || invoice.status === "partial") && (
                  <button
                    onClick={() => onRecordPayment(invoice.id, Number(invoice.total))}
                    disabled={!!actionLoading}
                    className="inline-flex items-center gap-2 bg-a-pressed-fill border border-a-border px-4 py-2.5 text-xs font-semibold text-a-text transition-all hover:bg-a-overlay active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none rounded-a-md"
                  >
                    {actionLoading === "payment" ? "Saving..." : "Record payment"}
                  </button>
                )}
                {(invoice.status === "sent" || invoice.status === "overdue" || invoice.status === "partial") && (
                  <button
                    onClick={() => onMarkAsPaid(invoice.id)}
                    disabled={!!actionLoading}
                    className="inline-flex items-center gap-2 bg-a-success-tint border border-a-emerald/30 px-4 py-2.5 text-xs font-semibold text-a-emerald-text transition-all hover:bg-a-success-tint active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none"
                  >
                    {actionLoading === "paid" ? (
                      <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
                    ) : (
                      <CheckCircle size={13} />
                    )}
                    {actionLoading === "paid" ? "Marking..." : "Mark as Paid"}
                  </button>
                )}
                {invoice.status === "paid" && (
                  <button
                    onClick={() => onSendConfirmation(invoice.id)}
                    disabled={!!actionLoading}
                    className="inline-flex items-center gap-2 bg-a-success-tint border border-a-emerald/30 px-4 py-2.5 text-xs font-semibold text-a-emerald-text transition-all hover:bg-a-success-tint active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none"
                  >
                    {actionLoading === "confirm" ? (
                      <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
                    ) : (
                      <CheckCircle size={13} />
                    )}
                    {actionLoading === "confirm" ? "Sending..." : "Send Confirmation"}
                  </button>
                )}
                {invoice.status === "sent" && (
                  <button
                    onClick={() => onMarkAsOverdue(invoice.id)}
                    disabled={!!actionLoading}
                    className="inline-flex items-center gap-2 border border-a-amber/30 px-4 py-2.5 text-xs font-semibold text-a-amber-text transition-all hover:bg-a-amber-tint disabled:opacity-40 disabled:pointer-events-none"
                  >
                    {actionLoading === "overdue" ? (
                      <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
                    ) : (
                      <Clock size={13} />
                    )}
                    {actionLoading === "overdue" ? "Marking..." : "Mark as Overdue"}
                  </button>
                )}
                {(invoice.status === "sent" || invoice.status === "overdue") && (
                  <button
                    onClick={onCancel}
                    disabled={!!actionLoading}
                    className="inline-flex items-center gap-2 border border-a-red/30 px-4 py-2.5 text-xs font-semibold text-a-red-text transition-all hover:bg-a-error-tint disabled:opacity-40 disabled:pointer-events-none"
                  >
                    {actionLoading === "cancel" ? (
                      <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
                    ) : (
                      <XCircle size={13} />
                    )}
                    {actionLoading === "cancel" ? "Cancelling..." : "Cancel Invoice"}
                  </button>
                )}
                {invoice.status === "draft" && (
                  <button
                    onClick={() => { onDelete(invoice.id); onClose(); }}
                    className="ml-auto inline-flex items-center gap-2 border border-a-red/30 bg-a-error-tint px-4 py-2.5 text-xs font-medium text-a-red-text transition-all hover:bg-a-error-tint hover:text-a-red-text"
                  >
                    <Trash2 size={13} />
                    Delete
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
