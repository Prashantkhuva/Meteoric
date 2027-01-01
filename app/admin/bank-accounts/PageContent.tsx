"use client";

import {
  useState,
  useEffect,
  type FormEvent,
  type InputHTMLAttributes,
} from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import {
  getBankAccounts,
  createBankAccount,
  updateBankAccount,
  deleteBankAccount,
} from "../actions";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "../components/ToastContext";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { Labelled, lineClass } from "../components/FormField";
import { IconButton } from "../components/IconButton";
import { Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { Mark } from "../components/Row";
import { ListSkeleton } from "../components/Skeleton";

const CURRENCIES = ["USD", "INR", "EUR", "GBP", "AUD"];

type BankAccountActionResult =
  | { error: string; status?: number }
  | { error: string }
  | { data: BankAccount[] }
  | {};

function hasError(
  result: BankAccountActionResult,
): result is { error: string; status?: number } | { error: string } {
  return "error" in result;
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

function BankAccountForm({
  open,
  onClose,
  onSubmit,
  account,
}: BankAccountFormProps) {
  const [submitting, setSubmitting] = useState(false);
  const [currency, setCurrency] = useState(account?.currency || "USD");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    const fd = new FormData(e.currentTarget);
    fd.set("is_default", fd.get("is_default") === "on" ? "true" : "false");
    if (account) fd.set("id", account.id);
    await onSubmit(fd);
    setSubmitting(false);
  }

  const field = (
    name: keyof BankAccount,
    label: string,
    maxLength: number,
    extra?: InputHTMLAttributes<HTMLInputElement>,
  ) => (
    <Labelled label={label}>
      <input
        name={name}
        maxLength={maxLength}
        defaultValue={String(account?.[name] ?? "")}
        className={lineClass}
        {...extra}
      />
    </Labelled>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={account ? "Edit bank account" : "New bank account"}
      footer={
        <>
          <Button type="submit" form="bank-account" loading={submitting}>
            {account ? "Save changes" : "Add account"}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <form
        id="bank-account"
        onSubmit={handleSubmit}
        className="grid gap-x-7 gap-y-6 sm:grid-cols-2"
      >
        {field("label", "Name for you", 100, {
          required: true,
          placeholder: "Wise USD",
        })}
        {field("bank_name", "Bank", 100, { placeholder: "HDFC" })}
        {field("account_holder", "Account holder", 200, { required: true })}
        <Labelled label="Currency">
          <select
            name="currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className={lineClass}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Labelled>
        {field("account_number", "Account number", 50)}
        {field("ifsc", "IFSC", 20)}
        {currency === "INR" &&
          field("upi_id", "UPI ID", 100, { placeholder: "yourname@okaxis" })}
        {field("iban", "IBAN", 50)}
        {field("swift_bic", "SWIFT / BIC", 20)}
        {field("routing_number", "Routing number", 30)}
        {field("country", "Country", 50, { placeholder: "India" })}
        <label className="flex min-h-11 cursor-pointer items-center gap-3 sm:col-span-2">
          <input
            type="checkbox"
            name="is_default"
            defaultChecked={account?.is_default || false}
            className="h-5 w-5 accent-a-accent"
          />
          Use this one unless I pick another
        </label>
      </form>
    </Modal>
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

  async function fetchAccounts() {
    setLoading(true);
    const result = await getBankAccounts();
    if (hasError(result)) {
      addToast(result.error, "error");
    } else {
      setAccounts("data" in result ? result.data || [] : []);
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

  if (loading && accounts.length === 0) return <ListSkeleton />;

  const add = (
    <Button icon={Plus} onClick={() => setShowForm(true)}>
      New bank account
    </Button>
  );

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader title="Bank accounts" actions={accounts.length > 0 && add} />
      {accounts.length === 0 ? (
        <EmptyState
          title="No bank accounts yet"
          hint="Add one and it can be printed on your invoices."
          action={add}
        />
      ) : (
        <ul className="max-w-[860px]">
          {accounts.map((a) => (
            <li
              key={a.id}
              className="flex min-h-[76px] items-center gap-3.5 border-b border-a-border py-3 last:border-0"
            >
              <Mark>{a.currency || "Any"}</Mark>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {a.label}
                  {a.is_default && (
                    <span className="ml-2.5 text-sm font-normal text-a-text-muted">
                      Used by default
                    </span>
                  )}
                </p>
                <p className="truncate text-sm text-a-text-muted">
                  {[
                    a.bank_name,
                    a.account_holder,
                    (a.account_number || a.iban) &&
                      `ends in ${(a.account_number || a.iban)!.slice(-4)}`,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              <IconButton
                onClick={() => setEditing(a)}
                icon={Pencil}
                label={`Edit ${a.label}`}
              />
              <IconButton
                onClick={() => setDeleteTarget(a)}
                icon={Trash2}
                label={`Delete ${a.label}`}
              />
            </li>
          ))}
        </ul>
      )}

      <BankAccountForm
        key={editing?.id ?? "new"}
        open={showForm || !!editing}
        onClose={() => {
          setShowForm(false);
          setEditing(null);
        }}
        onSubmit={editing ? handleUpdate : handleCreate}
        account={editing ?? undefined}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete bank account"
        message={`Delete "${deleteTarget?.label}"? This cannot be undone.`}
        loading={isDeleting}
      />
    </div>
  );
}
