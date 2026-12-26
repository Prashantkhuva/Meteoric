"use client";

import { useState, useEffect, FormEvent } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Landmark,
  Star,
  X,
} from "lucide-react";
import {
  getBankAccounts,
  createBankAccount,
  updateBankAccount,
  deleteBankAccount,
} from "../actions";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "../components/ToastContext";
import { useFocusTrap } from "@/hooks/useFocusTrap";

const CURRENCIES = ["USD", "INR", "EUR", "GBP", "AUD"];

type BankAccountActionResult =
  | { error: string; status?: number }
  | { error: string }
  | { data: BankAccount[] }
  | { };

function hasError(result: BankAccountActionResult): result is { error: string; status?: number } | { error: string } {
  return 'error' in result;
}

interface BankAccount {
  id: string;
  label: string;
  bank_name: string | null;
  account_holder: string;
  currency: string | null;
  account_number: string | null;
  iban: string | null;
  is_default: boolean;
  swift_bic: string | null;
  routing_number: string | null;
  ifsc: string | null;
  country: string | null;
  upi_id: string | null;
}

interface BankAccountFormProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (fd: FormData) => Promise<void>;
  account?: BankAccount;
}

function BankAccountForm({ open, onClose, onSubmit, account }: BankAccountFormProps) {
  const [submitting, setSubmitting] = useState(false);
  const [currency, setCurrency] = useState(account?.currency || "USD");
  const trapRef = useFocusTrap(open);

  useEffect(() => {
    if (open) {
      const handleEscape = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [open, onClose]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    const fd = new FormData(e.currentTarget);
    fd.set("is_default", fd.get("is_default") === "on" ? "true" : "false");
    if (account) fd.set("id", account.id);
    await onSubmit(fd);
    setSubmitting(false);
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-a-overlay-scrim" onClick={onClose} />
      <div
        ref={trapRef}
        className="relative w-full max-w-lg max-h-full overflow-y-auto border border-a-border bg-a-card shadow-a-float rounded-a-md"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-a-border bg-a-card px-6 py-4">
          <h2 className="text-lg font-semibold tracking-tight text-a-text">
            {account ? "Edit Bank Account" : "Add Bank Account"}
          </h2>
          <button onClick={onClose} className="p-1.5 text-a-text-faint hover:text-a-text-muted transition-colors" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="px-6 py-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">Label *</label>
                <input
                  name="label"
                  required
                  maxLength={100}
                  defaultValue={account?.label || ""}
                  placeholder="e.g. Wise USD"
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">Bank Name</label>
                <input
                  name="bank_name"
                  maxLength={100}
                  defaultValue={account?.bank_name || ""}
                  placeholder="e.g. Wise, HDFC"
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">Account Holder *</label>
              <input
                name="account_holder"
                required
                maxLength={200}
                defaultValue={account?.account_holder || ""}
                placeholder="Full name on account"
                className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">Account Number</label>
                <input
                  name="account_number"
                  maxLength={50}
                  defaultValue={account?.account_number || ""}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">IBAN</label>
                <input
                  name="iban"
                  maxLength={50}
                  defaultValue={account?.iban || ""}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">SWIFT / BIC</label>
                <input
                  name="swift_bic"
                  maxLength={20}
                  defaultValue={account?.swift_bic || ""}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">Routing Number</label>
                <input
                  name="routing_number"
                  maxLength={30}
                  defaultValue={account?.routing_number || ""}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">IFSC</label>
                <input
                  name="ifsc"
                  maxLength={20}
                  defaultValue={account?.ifsc || ""}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">Currency</label>
                <select
                  name="currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  style={{ colorScheme: "dark" }}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">Country</label>
                <input
                  name="country"
                  maxLength={50}
                  defaultValue={account?.country || ""}
                  placeholder="e.g. India, UK"
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
            </div>

            {currency === "INR" && (
              <div>
                <label className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">UPI ID</label>
                <input
                  name="upi_id"
                  maxLength={100}
                  defaultValue={account?.upi_id || ""}
                  placeholder="e.g. yourname@okaxis"
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                />
              </div>
            )}

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                name="is_default"
                defaultChecked={account?.is_default || false}
                className="w-4 h-4 rounded border-a-border bg-a-input-fill accent-a-accent"
              />
              <span className="text-xs text-a-text-muted">Set as default account</span>
            </label>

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
                {submitting ? "Saving..." : account ? "Save Changes" : "Add Account"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function BankAccountsPage() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BankAccount | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const addToast = useToast();

  useEffect(() => {
    fetchAccounts();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function hasError(result: BankAccountActionResult): result is { error: string; status?: number } | { error: string } {
  return 'error' in result;
}

  async function fetchAccounts() {
    setLoading(true);
    const result = await getBankAccounts();
    if (hasError(result)) {
      addToast(result.error, "error");
    } else {
      setAccounts('data' in result ? result.data || [] : []);
    }
    setLoading(false);
  }

  async function handleCreate(fd: FormData) {
    const result = await createBankAccount(fd);
    if (hasError(result)) {
      addToast(result.error, "error");
    } else {
      addToast("Bank account created", "success");
      setShowForm(false);
      fetchAccounts();
    }
  }

  async function handleUpdate(fd: FormData) {
    const result = await updateBankAccount(fd);
    if (hasError(result)) {
      addToast(result.error, "error");
    } else {
      addToast("Bank account updated", "success");
      setEditing(null);
      fetchAccounts();
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    const result = await deleteBankAccount(deleteTarget.id);
    if (hasError(result)) {
      addToast(result.error, "error");
    } else {
      addToast("Bank account deleted", "success");
      setDeleteTarget(null);
      fetchAccounts();
    }
    setIsDeleting(false);
  }

  return (
    <div className="p-5 lg:p-8 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[30px] font-semibold tracking-tight text-a-text leading-tight">Bank Accounts</h1>
          <p className="mt-1 text-sm text-a-text-muted tabular-nums">{accounts.length} account{accounts.length !== 1 ? "s" : ""}</p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
        >
          <Plus size={14} />
          Add Account
        </button>
      </div>

      {loading ? (
        <div className="text-center py-20 text-a-text-muted text-sm">Loading...</div>
      ) : accounts.length === 0 ? (
        <div className="text-center py-20">
          <Landmark size={32} className="mx-auto text-a-text-muted mb-3" />
          <p className="text-a-text-muted text-sm">No bank accounts yet</p>
          <p className="text-a-text-muted text-xs mt-1">Add a bank account to include in invoice payments</p>
        </div>
      ) : (
        <div className="space-y-2">
          {accounts.map((account) => (
            <div
              key={account.id}
              className="border border-a-border bg-a-card p-4 flex items-center justify-between hover:border-a-border transition-colors rounded-a-md"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 flex items-center justify-center bg-a-pressed-fill shrink-0">
                  <Landmark size={16} className="text-a-text-muted" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-a-text truncate">{account.label}</p>
                    {account.is_default && (
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-a-amber-text bg-a-amber-tint px-1.5 py-0.5 border border-a-amber/30">
                        <Star size={9} /> Default
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-a-text-muted truncate">
                    {account.bank_name ? `${account.bank_name} · ` : ""}
                    {account.account_holder}
                    {account.currency ? ` · ${account.currency}` : ""}
                    {account.account_number ? ` · •••${account.account_number.slice(-4)}` : ""}
                    {account.iban ? ` · ${account.iban.slice(-4)}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0 ml-3">
                <button
                  onClick={() => setEditing(account)}
                  className="p-1.5 text-a-text-faint hover:text-a-text-muted transition-colors hover:bg-a-pressed-fill"
                  aria-label="Edit"
                >
                  <Pencil size={13} />
                </button>
                <button
                  onClick={() => setDeleteTarget(account)}
                  className="p-1.5 text-a-text-muted hover:text-a-red-text transition-colors hover:bg-a-pressed-fill"
                  aria-label="Delete"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <BankAccountForm
        open={showForm}
        onClose={() => setShowForm(false)}
        onSubmit={handleCreate}
      />

      {editing && (
        <BankAccountForm
          open={!!editing}
          onClose={() => setEditing(null)}
          onSubmit={handleUpdate}
          account={editing}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Bank Account"
        message={`Delete "${deleteTarget?.label}"? This cannot be undone.`}
        loading={isDeleting}
      />
    </div>
  );
}
