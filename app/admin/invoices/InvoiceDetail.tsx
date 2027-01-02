"use client";

import { useState } from "react";
import {
  Bell,
  Check,
  FileText,
  MessageCircle,
  Pencil,
  Printer,
  Receipt,
  Send,
  Trash2,
} from "lucide-react";
import { getSiteUrl } from "@/config/site-url";
import { istDate } from "@/lib/ist";
import { formatShort } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/utils";
import { ensureShareToken } from "../actions";
import { Button } from "../components/Button";
import { inputClass, Labelled } from "../components/FormField";
import { Modal } from "../components/Modal";
import { StatusBadge } from "../components/StatusBadge";
import { InvoicePaper } from "./InvoicePaper";
import type { InvoiceRow, PaymentInput } from "./types";

const METHODS = ["UPI", "Bank transfer", "Cash", "Card", "Cheque"];

export interface InvoiceDetailProps {
  invoice: InvoiceRow;
  onEdit: (inv: InvoiceRow) => void;
  onSend: (id: number) => void;
  onMarkAsPaid: (id: number) => void;
  onRecordPayment: (id: number, payment: PaymentInput) => Promise<boolean>;
  onRemovePayment: (paymentId: number) => void;
  onSendConfirmation: (id: number) => void;
  onMarkAsOverdue: (id: number) => void;
  onDelete: (id: number) => void;
  onCancel: () => void;
  sending: number | null;
  actionLoading: string | null;
}

/** The chosen invoice: the paper, and what can be done with it now. */
export function InvoiceDetail({
  invoice,
  onEdit,
  onSend,
  onMarkAsPaid,
  onRecordPayment,
  onRemovePayment,
  onSendConfirmation,
  onMarkAsOverdue,
  onDelete,
  onCancel,
  sending,
  actionLoading,
}: InvoiceDetailProps) {
  const [paying, setPaying] = useState(false);
  const { id, status } = invoice;
  const open = status === "sent" || status === "overdue";
  const owed = open || status === "partial";
  const payments = invoice.payments ?? [];
  const balance = invoice.balance ?? (Number(invoice.total) || 0);
  const partPaid = owed && (invoice.received ?? 0) > 0;
  const busy = !!actionLoading;
  const show = (path: string) => window.open(path, "_blank");

  async function whatsapp() {
    const token =
      invoice.share_token ||
      ((await ensureShareToken("invoice", id)) as { token?: string }).token;
    const pdfUrl = token
      ? `${getSiteUrl()}/api/pdf/invoice/${id}?token=${token}`
      : "";
    const amount = formatMoney(invoice.total, invoice.currency);
    const message =
      status === "paid"
        ? `Hi ${invoice.client!.name}!\n\nPayment received for Invoice ${invoice.invoice_number}\nAmount: ${amount}\n\nThank you for your business!\n\nView receipt:\n${pdfUrl}`
        : `Hi ${invoice.client!.name}!\n\nInvoice ${invoice.invoice_number} has been issued\nAmount: ${amount}${partPaid ? `\nReceived: ${formatMoney(invoice.received, invoice.currency)}\nStill to pay: ${formatMoney(balance, invoice.currency)}` : ""}\n\nPlease review at:\n${pdfUrl || "Check your email for the PDF."}\n\nLet me know if you have any questions!`;
    show(
      `https://wa.me/${invoice.client!.phone!.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(message)}`,
    );
  }

  return (
    <div>
      <InvoicePaper
        number={invoice.invoice_number || "Invoice"}
        due={invoice.due_date}
        clientName={
          invoice.client?.company || invoice.client?.name || "No client"
        }
        contact={invoice.client?.company ? invoice.client.name : null}
        items={invoice.items ?? []}
        tax={Number(invoice.tax) || 0}
        total={Number(invoice.total) || 0}
        received={partPaid ? invoice.received : 0}
        currency={invoice.currency}
        notes={invoice.notes}
        stamp={status === "paid" ? "Paid" : undefined}
      />

      <div className="mt-4 flex flex-wrap gap-2.5">
        {status === "draft" && (
          <Button
            icon={Send}
            loading={sending === id}
            onClick={() => onSend(id)}
          >
            {sending === id ? "Sending" : "Send to client"}
          </Button>
        )}
        {owed && (
          <>
            <Button
              icon={Check}
              loading={actionLoading === "paid"}
              disabled={busy}
              onClick={() => onMarkAsPaid(id)}
            >
              Mark as paid
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setPaying(true)}
            >
              Part payment
            </Button>
          </>
        )}
        {(status === "draft" || status === "sent") && (
          <Button
            variant="secondary"
            icon={Pencil}
            onClick={() => onEdit(invoice)}
          >
            Edit
          </Button>
        )}
        {status === "paid" && (
          <Button
            variant="secondary"
            icon={Bell}
            loading={actionLoading === "confirm"}
            disabled={busy}
            onClick={() => onSendConfirmation(id)}
          >
            Email the receipt again
          </Button>
        )}
        <Button
          variant="secondary"
          icon={FileText}
          onClick={() => show(`/api/documents/invoice/${id}`)}
        >
          PDF
        </Button>
        {(status === "partial" || status === "paid") && (
          <Button
            variant="secondary"
            icon={Receipt}
            onClick={() => show(`/api/documents/receipt/${id}`)}
          >
            Receipt
          </Button>
        )}
        {invoice.client?.phone && (
          <Button variant="secondary" icon={MessageCircle} onClick={whatsapp}>
            WhatsApp
          </Button>
        )}
        <Button
          variant="secondary"
          icon={Printer}
          onClick={() => show(`/preview/invoice/${id}`)}
        >
          Print
        </Button>
      </div>

      <dl className="mt-7 space-y-2 text-[15px]">
        <Line label="Status">
          <StatusBadge status={status} />
        </Line>
        {invoice.client?.email && (
          <Line label="Email">{invoice.client.email}</Line>
        )}
        {invoice.proposal && (
          <Line label="Proposal">
            {invoice.proposal.title || `Number ${invoice.proposal.id}`}
          </Line>
        )}
        <Line label="Created">{formatShort(invoice.created_at)}</Line>
        {invoice.sent_at && (
          <Line label="Sent">{formatShort(invoice.sent_at)}</Line>
        )}
        {invoice.paid_at && (
          <Line label="Paid">{formatShort(invoice.paid_at)}</Line>
        )}
        {invoice.terms && <Line label="Terms">{invoice.terms}</Line>}
      </dl>

      {payments.length > 0 && (
        <section className="mt-7">
          <h3 className="text-sm text-a-text-muted">Payments</h3>
          <ul>
            {payments.map((p) => {
              const amount = formatMoney(p.amount, invoice.currency);
              return (
                <li
                  key={p.id}
                  className="flex items-center gap-2 border-b border-a-border py-2 last:border-0"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{amount}</span>
                    <span className="block break-words text-sm text-a-text-muted">
                      {[formatShort(p.paid_at), p.method, p.note]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Receipt}
                    aria-label={`Receipt for ${amount}`}
                    onClick={() =>
                      show(`/api/documents/receipt/${id}?payment=${p.id}`)
                    }
                  >
                    Receipt
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Trash2}
                    aria-label={`Remove the payment of ${amount}`}
                    disabled={busy}
                    onClick={() => onRemovePayment(p.id)}
                    className="text-a-red-text"
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {(open || status === "draft") && (
        <div className="mt-5 flex flex-wrap gap-2 border-t border-a-border pt-4">
          {status === "sent" && (
            <Button
              size="sm"
              variant="ghost"
              loading={actionLoading === "overdue"}
              disabled={busy}
              onClick={() => onMarkAsOverdue(id)}
            >
              Mark as late
            </Button>
          )}
          {open && (
            <Button
              size="sm"
              variant="ghost"
              loading={actionLoading === "cancel"}
              disabled={busy}
              onClick={onCancel}
              className="text-a-red-text"
            >
              Cancel invoice
            </Button>
          )}
          {status === "draft" && (
            <Button
              size="sm"
              variant="ghost"
              icon={Trash2}
              onClick={() => onDelete(id)}
              className="text-a-red-text"
            >
              Delete draft
            </Button>
          )}
        </div>
      )}

      <Modal
        open={paying}
        onClose={() => setPaying(false)}
        title="Record a payment"
      >
        <form
          className="space-y-5 pb-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const saved = await onRecordPayment(id, {
              amount: Number(form.get("amount")),
              paidAt: String(form.get("paidAt")),
              method: String(form.get("method")) || undefined,
            });
            if (saved) setPaying(false);
          }}
        >
          <p className="text-a-text-muted">
            {formatMoney(balance, invoice.currency)} is still to pay. If this
            clears it, the client gets a receipt by email and the project is
            completed.
          </p>
          <Labelled label="Amount received">
            <input
              name="amount"
              type="number"
              inputMode="decimal"
              min="0.01"
              max={balance}
              step="0.01"
              required
              className={inputClass}
            />
          </Labelled>
          <div className="grid gap-5 sm:grid-cols-2">
            <Labelled label="Received on">
              <input
                name="paidAt"
                type="date"
                defaultValue={istDate(new Date())}
                max={istDate(new Date())}
                required
                className={`${inputClass} [color-scheme:dark]`}
              />
            </Labelled>
            <Labelled label="Paid by">
              <select
                name="method"
                className={`${inputClass} [color-scheme:dark] [&>option]:bg-a-overlay`}
              >
                <option value="">Not noted</option>
                {METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Labelled>
          </div>
          <Button type="submit" loading={actionLoading === "payment"}>
            Save payment
          </Button>
        </form>
      </Modal>
    </div>
  );
}

function Line({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-4">
      <dt className="w-20 shrink-0 text-a-text-muted">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap break-words">{children}</dd>
    </div>
  );
}
