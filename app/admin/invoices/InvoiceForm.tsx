"use client";

import { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { clientColor, initials } from "@/lib/client-color";
import { cn, getCurrencySymbol } from "@/lib/utils";
import { getProposalPricing } from "../actions";
import { Button } from "../components/Button";
import { Labelled, lineClass } from "../components/FormField";
import { LineItems, filledItems, type LineItem } from "../components/LineItems";
import { PageHeader } from "../components/PageHeader";
import { useToast } from "../components/ToastContext";
import { InvoicePaper } from "./InvoicePaper";
import type {
  BankAccountRow,
  ClientRow,
  InvoiceRow,
  ProjectOption,
} from "./types";

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AUD"];
const CHIP_LIMIT = 8;

interface InvoiceFormProps {
  onClose: () => void;
  /** `send` is true when the invoice should go to the client right after saving. */
  onSubmit: (formData: FormData, send: boolean) => void | Promise<void>;
  clients: ClientRow[];
  bankAccounts: BankAccountRow[];
  projects: ProjectOption[];
  invoice?: InvoiceRow | null;
  proposalId?: string | null;
  initialClientId?: string;
  initialProjectId?: string;
}

/** Writing an invoice, with the finished paper beside it. */
export function InvoiceForm({
  onClose,
  onSubmit,
  clients,
  bankAccounts,
  projects,
  invoice,
  proposalId,
  initialClientId,
  initialProjectId,
}: InvoiceFormProps) {
  const [submitting, setSubmitting] = useState<"save" | "send" | null>(null);
  const [items, setItems] = useState<LineItem[]>(
    invoice?.items?.length
      ? invoice.items
      : [{ description: "", quantity: 1, rate: "" }],
  );
  const [taxRate, setTaxRate] = useState(() => {
    const sub = (invoice?.items ?? []).reduce(
      (s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0),
      0,
    );
    return invoice?.tax && sub > 0 ? (Number(invoice.tax) / sub) * 100 : 0;
  });
  const [currency, setCurrency] = useState(invoice?.currency || "USD");
  const [bankAccountId, setBankAccountId] = useState(
    String(invoice?.bank_account_id ?? ""),
  );
  const [projectId, setProjectId] = useState(
    String(invoice?.project_id ?? initialProjectId ?? ""),
  );
  const [clientId, setClientId] = useState(
    String(invoice?.client_id || initialClientId || ""),
  );
  const [due, setDue] = useState(invoice?.due_date || "");
  const [notes, setNotes] = useState(invoice?.notes || "");
  const addToast = useToast();

  useEffect(() => {
    if (invoice || !proposalId) return;
    getProposalPricing(proposalId)
      .then((raw) => {
        const pricing = (
          raw as {
            pricing?: {
              description?: string;
              title?: string;
              quantity?: number;
              rate?: number;
              amount?: number;
            }[];
          }
        )?.pricing;
        if (pricing?.length)
          setItems(
            pricing.map((p) => ({
              description: p.description || p.title || "",
              quantity: p.quantity || 1,
              rate: p.rate || p.amount || 0,
            })),
          );
      })
      .catch(() =>
        addToast("The proposal's prices could not be loaded.", "error"),
      );
  }, [invoice, proposalId, addToast]);

  const subtotal = items.reduce(
    (s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0),
    0,
  );
  const tax = subtotal * (Number(taxRate) / 100);
  const client = clients.find((c) => String(c.id) === clientId);

  function pickClient(id: string) {
    setClientId(id);
    if (
      projects.find((p) => String(p.id) === projectId)?.client_id !== Number(id)
    )
      setProjectId("");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const send = submitter?.value === "send";
    if (!clientId) return addToast("Choose a client first", "error");
    const filled = filledItems(items);
    if (!filled.length)
      return addToast("Say what the invoice is for, and how much", "error");
    setSubmitting(send ? "send" : "save");
    const fd = new FormData(e.currentTarget);
    fd.set("client_id", clientId);
    fd.set("items", JSON.stringify(filled));
    fd.set("tax", tax.toFixed(2));
    fd.set("currency", currency);
    fd.set("bank_account_id", bankAccountId);
    fd.set("project_id", projectId);
    if (invoice) fd.set("id", String(invoice.id));
    if (proposalId) fd.set("proposal_id", proposalId);
    await onSubmit(fd, send);
    setSubmitting(null);
  }

  return (
    <form onSubmit={handleSubmit} className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title={invoice ? `Edit ${invoice.invoice_number}` : "New invoice"}
        actions={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={invoice ? "primary" : "secondary"}
              value="save"
              loading={submitting === "save"}
              disabled={!!submitting}
            >
              {invoice ? "Save changes" : "Save draft"}
            </Button>
            {!invoice && (
              <Button
                type="submit"
                value="send"
                icon={Send}
                loading={submitting === "send"}
                disabled={!!submitting}
              >
                Save and send
              </Button>
            )}
          </>
        }
      />
      <div className="grid items-start gap-x-11 gap-y-9 xl:grid-cols-[minmax(0,1fr)_430px]">
        <div className="min-w-0 space-y-7">
          {clients.length > 0 && clients.length <= CHIP_LIMIT ? (
            <fieldset>
              <legend className="mb-2.5 text-sm text-a-text-muted">
                Client
              </legend>
              <div className="flex flex-wrap gap-2">
                {clients.map((c) => {
                  const name = c.company || c.name;
                  const on = String(c.id) === clientId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => pickClient(String(c.id))}
                      className={cn(
                        "flex h-11 items-center gap-2.5 rounded-full border pr-4 pl-1.5 transition-colors",
                        on
                          ? "border-transparent bg-a-overlay text-a-text"
                          : "border-a-border text-a-text-muted hover:text-a-text",
                      )}
                    >
                      <span
                        style={clientColor(c.id)}
                        className="grid h-[30px] w-[30px] place-items-center rounded-full bg-[var(--c)] text-[13px] font-medium text-[var(--ct)]"
                      >
                        {initials(name)}
                      </span>
                      {name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : (
            <Labelled label="Client">
              <select
                value={clientId}
                onChange={(e) => pickClient(e.target.value)}
                className={lineClass}
              >
                <option value="">Choose a client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {[c.company, c.name].filter(Boolean).join(", ")}
                  </option>
                ))}
              </select>
            </Labelled>
          )}

          <LineItems
            label="What is it for"
            placeholder="Website, first half"
            currency={currency}
            items={items}
            onChange={setItems}
          />

          <div className="grid grid-cols-2 gap-x-7 gap-y-7 sm:grid-cols-3">
            <Labelled label="Currency">
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className={lineClass}
              >
                {[...new Set([currency, ...CURRENCIES])].map((c) => (
                  <option key={c} value={c}>
                    {getCurrencySymbol(c)} {c}
                  </option>
                ))}
              </select>
            </Labelled>
            <Labelled label="Tax, percent (GST is 18)">
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                value={taxRate || ""}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                placeholder="0"
                className={lineClass}
              />
            </Labelled>
            <Labelled label="Due date">
              <input
                name="due_date"
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
                className={lineClass}
              />
            </Labelled>
          </div>

          <div className="grid gap-7 sm:grid-cols-2">
            <Labelled label="Project">
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className={lineClass}
              >
                <option value="">No project</option>
                {projects
                  .filter((p) => !clientId || String(p.client_id) === clientId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Labelled>
            <Labelled label="Pay into">
              <select
                value={bankAccountId}
                onChange={(e) => setBankAccountId(e.target.value)}
                className={lineClass}
              >
                <option value="">No bank account</option>
                {bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {[b.label, b.bank_name, b.currency]
                      .filter(Boolean)
                      .join(", ")}
                  </option>
                ))}
              </select>
            </Labelled>
          </div>

          <Labelled label="Note">
            <textarea
              name="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Thank you for your business."
              className={cn(lineClass, "resize-none")}
            />
          </Labelled>
          <Labelled label="Terms">
            <textarea
              name="terms"
              rows={2}
              defaultValue={invoice?.terms || ""}
              placeholder="When to pay, and what happens after that."
              className={cn(lineClass, "resize-none")}
            />
          </Labelled>
        </div>

        <div className="xl:sticky xl:top-8">
          <InvoicePaper
            number={invoice?.invoice_number || "New invoice"}
            due={due}
            clientName={client?.company || client?.name}
            contact={client?.company ? client.name : null}
            items={items}
            tax={tax}
            total={subtotal + tax}
            currency={currency}
            notes={notes}
          />
          {!invoice && (
            <p className="mt-3 text-sm text-a-text-muted">
              The invoice number is given when you save.
            </p>
          )}
        </div>
      </div>
    </form>
  );
}
