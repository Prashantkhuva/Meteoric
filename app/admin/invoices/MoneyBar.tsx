"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { formatMoney } from "@/lib/utils";
import { getInvoiceTotals } from "../actions";

type Totals = {
  currency: string;
  late: number;
  waiting: number;
  drafts: number;
  paid: number;
};

/** Where the money is: late, on its way, not sent, and in this month. A part filters the list. */
export function MoneyBar({
  refreshKey,
  onPick,
}: {
  refreshKey: unknown;
  onPick: (status: string) => void;
}) {
  const [totals, setTotals] = useState<Totals | null>(null);
  useEffect(() => {
    let stale = false;
    getInvoiceTotals().then(
      (r) => {
        if (!stale && "currency" in r) setTotals(r);
      },
      () => {}, // extra context; the list stands without it
    );
    return () => {
      stale = true;
    };
  }, [refreshKey]);

  const month = new Date().toLocaleDateString("en-US", { month: "long" });
  const parts = [
    { key: "overdue", label: "Late", value: totals?.late, color: "--a-red" },
    {
      key: "sent",
      label: "Waiting",
      value: totals?.waiting,
      color: "--a-amber",
    },
    {
      key: "draft",
      label: "Drafts",
      value: totals?.drafts,
      color: "--a-text-faint",
    },
    {
      key: "paid",
      label: `Paid in ${month}`,
      value: totals?.paid,
      color: "--a-emerald",
    },
  ];
  const sum = parts.reduce((s, p) => s + (p.value ?? 0), 0);

  return (
    <div className="ad-flow hide-scrollbar flex gap-1 overflow-x-auto">
      {parts.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => onPick(p.key)}
          style={
            {
              "--w": sum ? Math.max((p.value ?? 0) / sum, 0.04) : 1,
              "--k": `var(${p.color})`,
            } as CSSProperties
          }
          className="pt-3 text-left"
        >
          <span className="block whitespace-nowrap text-sm text-a-text-muted">
            {p.label}
          </span>
          <span className="block h-9 whitespace-nowrap text-[27px] font-light tracking-[-0.045em]">
            {totals && formatMoney(Math.round(p.value ?? 0), totals.currency)}
          </span>
        </button>
      ))}
    </div>
  );
}
