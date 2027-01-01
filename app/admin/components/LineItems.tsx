"use client";

import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
import { lineClass } from "./FormField";

export interface LineItem {
  description: string;
  quantity: number | string;
  rate: number | string;
}

/** The priced lines of an invoice or a proposal. */
export function LineItems({
  label,
  placeholder,
  currency,
  items,
  onChange,
}: {
  label: string;
  placeholder: string;
  currency: string;
  items: LineItem[];
  onChange: (items: LineItem[]) => void;
}) {
  const update = (index: number, change: Partial<LineItem>) =>
    onChange(items.map((x, i) => (i === index ? { ...x, ...change } : x)));
  return (
    <fieldset>
      <legend className="text-sm text-a-text-muted">{label}</legend>
      {items.map((item, i) => (
        <div
          key={i}
          className="grid grid-cols-[56px_1fr_44px] items-end gap-x-4 sm:grid-cols-[1fr_56px_120px_44px]"
        >
          <input
            value={item.description}
            onChange={(e) => update(i, { description: e.target.value })}
            placeholder={placeholder}
            aria-label={`Item ${i + 1}`}
            className={cn(lineClass, "max-sm:col-span-3")}
          />
          <input
            type="number"
            min="0"
            step="any"
            value={item.quantity}
            onChange={(e) => update(i, { quantity: e.target.value })}
            aria-label={`Quantity of item ${i + 1}`}
            className={cn(lineClass, "text-right")}
          />
          <input
            type="number"
            min="0"
            step="any"
            value={item.rate}
            onChange={(e) => update(i, { rate: e.target.value })}
            placeholder="Price"
            aria-label={`Price of item ${i + 1} in ${currency}`}
            className={cn(lineClass, "text-right")}
          />
          <button
            type="button"
            onClick={() => onChange(items.filter((_, x) => x !== i))}
            aria-label={`Remove item ${i + 1}`}
            className="grid h-11 w-11 place-items-center rounded-full text-a-text-faint hover:text-a-red-text"
          >
            <X size={17} />
          </button>
        </div>
      ))}
      <Button
        size="sm"
        variant="secondary"
        icon={Plus}
        className="mt-4"
        onClick={() =>
          onChange([...items, { description: "", quantity: 1, rate: "" }])
        }
      >
        Add a line
      </Button>
    </fieldset>
  );
}

/** Lines worth saving, with real numbers in them. */
export const filledItems = (items: LineItem[]) =>
  items
    .filter((i) => i.description.trim() || Number(i.rate) > 0)
    .map((i) => ({
      ...i,
      quantity: Number(i.quantity) || 0,
      rate: Number(i.rate) || 0,
    }));
