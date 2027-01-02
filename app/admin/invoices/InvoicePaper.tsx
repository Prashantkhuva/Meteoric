import type { ReactNode } from "react";
import { formatShort } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/utils";
import { Crest } from "../components/Crest";
import type { LineItem } from "../components/LineItems";

/** An invoice as a sheet of paper. */
export function InvoicePaper({
  number,
  due,
  clientName,
  contact,
  items,
  tax,
  total,
  received = 0,
  currency,
  notes,
  stamp,
}: {
  number: string;
  due?: string | null;
  clientName?: string | null;
  contact?: string | null;
  items: LineItem[];
  tax: number;
  total: number;
  received?: number;
  currency?: string | null;
  notes?: string | null;
  stamp?: ReactNode;
}) {
  return (
    <div className="ad-paper relative p-7 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <Crest className="h-9 w-9" />
        <div className="text-right">
          <p className="font-medium">{number}</p>
          <p className="text-sm text-a-text-muted">
            {due ? `Due ${formatShort(due)}` : "No due date"}
          </p>
        </div>
      </div>
      <p className="mt-8 text-sm text-a-text-muted">Bill to</p>
      <p className="text-xl font-medium break-words">
        {clientName || "Choose a client"}
      </p>
      {contact && <p className="text-a-text-muted">{contact}</p>}

      <ul className="mt-7">
        {items.map((item, i) => {
          const quantity = Number(item.quantity) || 0;
          return (
            <li
              key={i}
              className="flex justify-between gap-4 border-b border-a-border py-3.5 last:border-0"
            >
              <span className="min-w-0 break-words">
                {item.description || (
                  <span className="text-a-text-faint">What it is for</span>
                )}
                {quantity !== 1 && (
                  <span className="block text-sm text-a-text-muted">
                    {quantity} × {formatMoney(item.rate, currency)}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-medium">
                {formatMoney(quantity * (Number(item.rate) || 0), currency)}
              </span>
            </li>
          );
        })}
        {tax > 0 && (
          <li className="flex justify-between gap-4 border-t border-a-border py-3.5">
            <span>Tax</span>
            <span className="font-medium">{formatMoney(tax, currency)}</span>
          </li>
        )}
      </ul>
      <div className="flex items-center justify-between gap-4 border-t border-a-text pt-5">
        <span className="font-medium">Total</span>
        <span className="text-[30px] font-light tracking-[-0.04em]">
          {formatMoney(total, currency)}
        </span>
      </div>
      {received > 0 && received < total && (
        <dl className="mt-3 space-y-1">
          <div className="flex justify-between gap-4 text-a-text-muted">
            <dt>Received</dt>
            <dd>{formatMoney(received, currency)}</dd>
          </div>
          <div className="flex justify-between gap-4 font-medium">
            <dt>Still to pay</dt>
            <dd>{formatMoney(total - received, currency)}</dd>
          </div>
        </dl>
      )}
      {notes && (
        <p className="mt-5 whitespace-pre-wrap text-sm text-a-text-muted">
          {notes}
        </p>
      )}
      {stamp && (
        <span className="ad-stamp absolute top-[104px] right-7 px-4 py-1.5 text-xl font-medium">
          {stamp}
        </span>
      )}
    </div>
  );
}
