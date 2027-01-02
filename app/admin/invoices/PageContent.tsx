"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  createInvoice,
  updateInvoice,
  deleteInvoice,
  sendInvoice,
  markInvoiceAsPaid,
  recordInvoicePayment,
  deleteInvoicePayment,
  markInvoiceAsOverdue,
  cancelInvoice,
  updateInvoiceStatus,
  getClients,
  getInvoicesPaginated,
  checkOverdueInvoices,
  sendPaymentConfirmationAction,
  getBankAccounts,
  getInvoiceById,
  getProjectsPaginated,
} from "../actions";
import { useSearchParams } from "next/navigation";
import { Plus, Download, Bell } from "lucide-react";
import { formatDate, formatShort } from "@/lib/supabase/admin";
import { istDate } from "@/lib/ist";
import { formatMoney } from "@/lib/utils";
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
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { RecordList } from "../components/RecordList";
import { ClientMark } from "../components/Row";
import { PageHeader } from "../components/PageHeader";
import { Sheet } from "../components/Sheet";
import { useOpenOnNew } from "@/hooks/useOpenOnNew";
import { useWide } from "@/hooks/useWide";
import { InvoiceDetail } from "./InvoiceDetail";
import { InvoiceForm } from "./InvoiceForm";
import { MoneyBar } from "./MoneyBar";
import type {
  BankAccountRow,
  ClientRow,
  InvoiceRow,
  PaymentInput,
  ProjectOption,
} from "./types";

import { BulkActionBar } from "../components/BulkActionBar";
import { useFilters } from "@/hooks/useFilters";
import { useShortcuts } from "@/hooks/useShortcuts";
import { downloadCSV } from "@/lib/csv-export";
import { sanitizeSearch } from "@/lib/search";

const PAGE_SIZE = 15;

const statusList = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "partial", label: "Partly paid" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
  { value: "cancelled", label: "Cancelled" },
];

const CSV_COLUMNS: { label: string; accessor: (inv: InvoiceRow) => string }[] =
  [
    { label: "Invoice #", accessor: (inv) => inv.invoice_number || "" },
    { label: "Client", accessor: (inv) => inv.client?.name || "" },
    { label: "Client Email", accessor: (inv) => inv.client?.email || "" },
    { label: "Status", accessor: (inv) => inv.status || "" },
    { label: "Total", accessor: (inv) => Number(inv.total || 0).toFixed(2) },
    { label: "Due Date", accessor: (inv) => inv.due_date || "" },
    { label: "Created", accessor: (inv) => formatDate(inv.created_at) },
  ];

/** "6 days late", "due in 8 days", "paid Nov 18, 2026" */
function dueNote(inv: InvoiceRow, today: string): string {
  if (inv.status === "paid")
    return inv.paid_at ? `paid ${formatShort(inv.paid_at)}` : "paid";
  if (inv.status === "draft") return "not sent yet";
  if (inv.status === "cancelled") return "cancelled";
  const left =
    inv.status === "partial" && inv.balance != null
      ? `${formatMoney(inv.balance, inv.currency)} left, `
      : "";
  if (!inv.due_date) return `${left}no due date`;
  const days = Math.round(
    (Date.parse(inv.due_date.slice(0, 10)) - Date.parse(today)) / 86_400_000,
  );
  const n = Math.abs(days);
  const unit = n === 1 ? "day" : "days";
  return (
    left +
    (days === 0
      ? "due today"
      : days > 0
        ? `due in ${n} ${unit}`
        : `${n} ${unit} late`)
  );
}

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
    return () => {
      cancelled = true;
    };
  }, [searchParams]);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRow | null>(null);
  const [showNewInvoice, setShowNewInvoice] = useState(() =>
    searchParams.has("proposalId"),
  );
  const [prefill, setPrefill] = useState({ clientId: "", projectId: "" });
  // From a client page: ?new=1&clientId=&projectId= opens the form already filled in.
  useOpenOnNew(() => {
    setPrefill({
      clientId: searchParams.get("clientId") || "",
      projectId: searchParams.get("projectId") || "",
    });
    setFormResetKey((k) => k + 1);
    setEditingInvoice(null);
    setShowNewInvoice(true);
  });
  const [payTarget, setPayTarget] = useState<number | null>(null);
  const [removeTarget, setRemoveTarget] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<number | null>(null);
  const wide = useWide();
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

  // What the form offers. Loaded after the list, which people come here for.
  useEffect(() => {
    getClients().then(
      (r) => Array.isArray(r) && setClients(r as unknown as ClientRow[]),
      () => addToast("The client list could not load.", "error"),
    );
    getBankAccounts().then(
      (r) =>
        setBankAccounts(
          (r as unknown as { data?: BankAccountRow[] }).data || [],
        ),
      () => {},
    );
    getProjectsPaginated({ page: 1, pageSize: 100 }).then(
      (r) =>
        setProjects((r as unknown as { data?: ProjectOption[] }).data || []),
      () => {},
    );
  }, [addToast]);

  const checkedOverdue = useRef(false);

  useShortcuts(
    useMemo(
      () => ({
        n: () => setShowNewInvoice(true),
        "/": () => searchRef.current?.focus(),
      }),
      [],
    ),
  );

  async function fetchData() {
    const fetchId = ++fetchIdRef.current;
    setLoading(true);

    const result = (await getInvoicesPaginated({
      page,
      pageSize: PAGE_SIZE,
      search,
      status: statusFilter,
      col,
      dir,
      sort,
    })) as unknown as { error?: string; data: InvoiceRow[]; total: number };

    if (fetchId !== fetchIdRef.current) return;

    if (result.error) {
      setError(result.error);
      setLoading(false);
      return;
    }

    setInvoices(result.data);
    setTotal(result.total);
    setHasLoaded(true);
    setLoading(false);

    if (checkedOverdue.current) return;
    checkedOverdue.current = true;

    const supabase = createClient();
    if (!supabase) return;
    const { data: allInvoices } = await supabase
      .from("invoices")
      .select("id, status, due_date");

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
        setInvoices((prev) =>
          prev.map((inv) =>
            overdueIds.includes(inv.id) ? { ...inv, status: "overdue" } : inv,
          ),
        );
      }
    }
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
    const errors = results.filter((r) => r?.error);
    if (errors.length > 0) {
      addToast(errors[0].error!, "error");
      setBulkConfirm(null);
      setIsDeleting(false);
      return;
    }
    setInvoices((prev) => prev.filter((inv) => !ids.includes(inv.id)));
    setTotal((prev) => Math.max(0, prev - ids.length));
    if (viewInvoice && ids.includes(viewInvoice.id)) setViewInvoice(null);
    addToast(
      `${ids.length} invoice${ids.length > 1 ? "s" : ""} deleted`,
      "success",
    );
    setSelected(new Set());
    setBulkConfirm(null);
    setIsDeleting(false);
  }

  async function handleStatusChange(id: number, newStatus: string) {
    // Paid also completes the project and emails the client, so it asks first.
    if (newStatus === "paid") return setPayTarget(id);
    setEditingStatus(id);

    const result = await updateInvoiceStatus(id, newStatus);
    if (result?.error) {
      addToast(result.error, "error");
      setEditingStatus(null);
      return;
    }
    setInvoices((prev) =>
      prev.map((inv) => (inv.id === id ? { ...inv, status: newStatus } : inv)),
    );
    if (viewInvoice?.id === id) {
      setViewInvoice((prev) => (prev ? { ...prev, status: newStatus } : null));
    }
    addToast("Status updated", "success");
    setEditingStatus(null);
  }

  async function handleBulkStatusChange(newStatus: string) {
    setBulkLoading(true);
    const ids = [...selected];
    const results = await Promise.all(
      ids.map((id) => updateInvoiceStatus(id, newStatus)),
    );
    const errors = results.filter((r) => r?.error);
    if (errors.length > 0) {
      addToast(errors[0].error!, "error");
      setBulkLoading(false);
      return;
    }
    setInvoices((prev) =>
      prev.map((inv) =>
        ids.includes(inv.id) ? { ...inv, status: newStatus } : inv,
      ),
    );
    addToast(
      `${ids.length} invoice${ids.length > 1 ? "s" : ""} updated`,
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
        .from("invoices")
        .select(
          "*, client:clients(name, email, phone, company), proposal:proposals(id, title)",
        );
      if (search) {
        query = query.or(
          `invoice_number.ilike.%${sanitizeSearch(search)}%,client.name.ilike.%${sanitizeSearch(search)}%`,
        );
      }
      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }
      const { data } = await query;
      downloadCSV(
        data || [],
        CSV_COLUMNS,
        `invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      );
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
        .from("invoices")
        .select("id, status, due_date");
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
        setInvoices((prev) =>
          prev.map((inv) =>
            overdueIds.includes(inv.id) ? { ...inv, status: "overdue" } : inv,
          ),
        );
      }
      const result = await checkOverdueInvoices();
      addToast(
        `${result.sent === 0 ? "No reminders were due" : `${result.sent} reminder${result.sent !== 1 ? "s" : ""} sent`}`,
        result.errors.length ? "warning" : "success",
      );
    } catch (err) {
      addToast((err as Error).message || "Overdue check failed", "error");
    }
    setCheckingOverdue(false);
  }

  async function handleCreate(formData: FormData, send: boolean) {
    const result = (await createInvoice(formData)) as {
      error?: string;
      id?: number;
    };
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    closeForm();
    if (send && result.id) await handleSend(result.id);
    else addToast("Draft saved", "success");
    await fetchData();
    if (result.id) {
      const row = await getInvoiceById(result.id);
      if (row) setViewInvoice(row as unknown as InvoiceRow);
    }
  }

  async function handleUpdate(formData: FormData) {
    const result = await updateInvoice(formData);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    const id = editingInvoice?.id;
    setEditingInvoice(null);
    addToast("Invoice updated", "success");
    fetchData();
    const row = id && (await getInvoiceById(id));
    if (row) setViewInvoice(row as unknown as InvoiceRow);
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

  function closeForm() {
    setShowNewInvoice(false);
    setPrefill({ clientId: "", projectId: "" });
    setFormResetKey((k) => k + 1);
    window.history.replaceState(null, "", "/admin/invoices");
  }

  /** The open invoice again, with its payments and balance. */
  async function refreshView(id: number) {
    if (viewInvoice?.id !== id) return;
    const row = (await getInvoiceById(id)) as unknown as InvoiceRow | null;
    if (row && !("error" in row))
      setViewInvoice((prev) => (prev?.id === id ? row : prev));
  }

  async function handleRemovePayment(paymentId: number) {
    setActionLoading("payment-remove");
    const result = await deleteInvoicePayment(paymentId);
    setActionLoading(null);
    if (result?.error) return addToast(result.error, "error");
    if (viewInvoice) await refreshView(viewInvoice.id);
    addToast("Payment removed", "success");
    fetchData();
  }

  /** One installment. The server completes the invoice when the balance hits zero. */
  async function handleRecordPayment(id: number, payment: PaymentInput) {
    if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
      addToast("Enter an amount above zero", "error");
      return false;
    }
    setActionLoading("payment");
    const result = (await recordInvoicePayment({
      invoiceId: id,
      ...payment,
    })) as {
      error?: string;
      status?: string;
      balance?: number;
    };
    setActionLoading(null);
    if (result?.error) {
      addToast(result.error, "error");
      return false;
    }
    const status = result?.status || "paid";
    setInvoices((prev) =>
      prev.map((inv) => (inv.id === id ? { ...inv, status } : inv)),
    );
    await refreshView(id);
    addToast(
      status === "paid"
        ? "Paid in full, project completed"
        : `Payment saved, still to pay: ${formatMoney(result?.balance, viewInvoice?.currency ?? invoices.find((i) => i.id === id)?.currency)}`,
      "success",
    );
    fetchData();
    return true;
  }

  async function handleMarkAsPaid(id: number) {
    setActionLoading("paid");
    const paidAt = new Date().toISOString();
    const result = (await markInvoiceAsPaid(id, paidAt)) as {
      error?: string;
      whatsappUrl?: string | null;
    };
    if (result?.error) {
      addToast(result.error, "error");
      setActionLoading(null);
      return;
    }
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === id ? { ...inv, status: "paid", paid_at: paidAt } : inv,
      ),
    );
    if (viewInvoice?.id === id) {
      setViewInvoice((prev) =>
        prev ? { ...prev, status: "paid", paid_at: paidAt } : null,
      );
    }
    addToast("Marked as paid, receipt emailed", "success");
    if (result?.whatsappUrl) {
      window.open(result.whatsappUrl, "_blank");
    }
    setActionLoading(null);
    refreshView(id);
    fetchData();
  }

  async function handleSendConfirmation(id: number) {
    setActionLoading("confirm");
    const result = (await sendPaymentConfirmationAction(id)) as {
      error?: string;
      whatsappUrl?: string | null;
    };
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
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === id ? { ...inv, status: "overdue" } : inv,
        ),
      );
      if (viewInvoice?.id === id) {
        setViewInvoice((prev) =>
          prev ? { ...prev, status: "overdue" } : null,
        );
      }
      addToast("Invoice marked as overdue", "success");
    }
    setActionLoading(null);
  }

  async function handleCancelInvoice(id: number) {
    setActionLoading("cancel");
    const result = await cancelInvoice(id);
    if (result?.error) {
      addToast(result.error, "error");
      setActionLoading(null);
      return;
    }
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === id ? { ...inv, status: "cancelled" } : inv,
      ),
    );
    setViewInvoice((prev) =>
      prev?.id === id ? { ...prev, status: "cancelled" } : prev,
    );
    addToast("Invoice cancelled", "success");
    setActionLoading(null);
  }

  async function handleSend(id: number) {
    setSending(id);
    const result = await sendInvoice(id);
    if (result?.error) {
      addToast(result.error, "error");
    } else {
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === id
            ? { ...inv, status: "sent", sent_at: new Date().toISOString() }
            : inv,
        ),
      );
      if (viewInvoice?.id === id) {
        setViewInvoice((prev) =>
          prev
            ? { ...prev, status: "sent", sent_at: new Date().toISOString() }
            : null,
        );
      }
      addToast("Invoice sent to client", "success");
    }
    setSending(null);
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

  if (showNewInvoice || editingInvoice) {
    return (
      <InvoiceForm
        key={editingInvoice ? `edit-${editingInvoice.id}` : formResetKey}
        onClose={() => (editingInvoice ? setEditingInvoice(null) : closeForm())}
        onSubmit={editingInvoice ? handleUpdate : handleCreate}
        invoice={editingInvoice}
        initialClientId={prefill.clientId}
        initialProjectId={prefill.projectId}
        clients={clients}
        bankAccounts={bankAccounts}
        projects={projects}
        proposalId={searchParams.get("proposalId")}
      />
    );
  }

  const today = istDate(new Date());
  const shown = viewInvoice ?? (wide ? (invoices[0] ?? null) : null);
  const detail = shown && (
    <InvoiceDetail
      key={shown.id}
      invoice={shown}
      onEdit={setEditingInvoice}
      onSend={handleSend}
      onMarkAsPaid={setPayTarget}
      onRecordPayment={handleRecordPayment}
      onRemovePayment={setRemoveTarget}
      onSendConfirmation={handleSendConfirmation}
      onMarkAsOverdue={handleMarkAsOverdue}
      onDelete={setDeleteTarget}
      onCancel={() => setCancelTarget(shown.id)}
      sending={sending}
      actionLoading={actionLoading}
    />
  );

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title="Invoices"
        actions={
          <Button icon={Plus} onClick={() => setShowNewInvoice(true)}>
            New invoice
          </Button>
        }
      />
      <MoneyBar
        refreshKey={invoices}
        onPick={(status) => setFilters({ status, page: 1 })}
      />

      <div className="mt-8 grid items-start gap-11 xl:grid-cols-[minmax(0,1fr)_430px]">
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
              label="Sort invoices"
              options={[
                { value: "newest", label: "Newest" },
                { value: "oldest", label: "Oldest" },
                { value: "amount", label: "Amount" },
                { value: "number", label: "Number" },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              icon={Bell}
              loading={checkingOverdue}
              onClick={handleCheckOverdue}
            >
              Remind late clients
            </Button>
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

          {invoices.length === 0 && !loading ? (
            <EmptyState
              title={hasFilters ? "No invoices match" : "No invoices yet"}
              hint={
                hasFilters
                  ? "Try another search, or clear the filters."
                  : "Write the first one and see it on paper as you go."
              }
              action={
                !hasFilters && (
                  <Button icon={Plus} onClick={() => setShowNewInvoice(true)}>
                    New invoice
                  </Button>
                )
              }
            />
          ) : (
            <div
              className={`transition-opacity duration-200 ${loading ? "pointer-events-none opacity-40" : ""}`}
            >
              <RecordList
                records={invoices.map((inv) => {
                  const name =
                    inv.client?.company || inv.client?.name || "No client";
                  return {
                    id: inv.id,
                    mark: <ClientMark id={inv.client_id} name={name} />,
                    title: name,
                    note: `${inv.invoice_number}, ${dueNote(inv, today)}`,
                    status: inv.status,
                    end: formatMoney(inv.total, inv.currency),
                  };
                })}
                currentId={wide ? (shown?.id ?? null) : null}
                onView={(id) =>
                  setViewInvoice(invoices.find((i) => i.id === id) ?? null)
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
          <section
            aria-label="Chosen invoice"
            className="sticky top-8 z-20" // its dialog must cover the list
          >
            {detail}
          </section>
        )}
      </div>

      {!wide && (
        <Sheet
          open={!!shown}
          onClose={() => setViewInvoice(null)}
          title={shown?.invoice_number || "Invoice"}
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
        open={payTarget !== null}
        title="Mark as paid?"
        message="This completes the linked project and emails the client a receipt straight away. The email cannot be taken back."
        confirmLabel="Mark as paid"
        loading={actionLoading === "paid"}
        onConfirm={async () => {
          await handleMarkAsPaid(payTarget!);
          setPayTarget(null);
        }}
        onCancel={() => setPayTarget(null)}
      />
      <ConfirmDialog
        open={removeTarget !== null}
        title="Remove this payment?"
        message="Use this for a payment entered by mistake. The amount is owed again. The client is not told, and a completed project stays completed."
        confirmLabel="Remove payment"
        destructive
        loading={actionLoading === "payment-remove"}
        onConfirm={async () => {
          await handleRemovePayment(removeTarget!);
          setRemoveTarget(null);
        }}
        onCancel={() => setRemoveTarget(null)}
      />
      <ConfirmDialog
        open={cancelTarget !== null}
        title="Cancel this invoice?"
        message="The client no longer owes it, and it leaves your open money."
        confirmLabel="Cancel invoice"
        destructive
        loading={actionLoading === "cancel"}
        onConfirm={async () => {
          await handleCancelInvoice(cancelTarget!);
          setCancelTarget(null);
        }}
        onCancel={() => setCancelTarget(null)}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete invoice"
        message="Are you sure you want to delete this invoice? This action cannot be undone."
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
        title="Delete invoices"
        message={`Are you sure you want to delete ${selected.size} invoice${selected.size !== 1 ? "s" : ""}? This action cannot be undone.`}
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
