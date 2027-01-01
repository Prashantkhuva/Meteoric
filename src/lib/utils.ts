import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "\u20AC",
  GBP: "\u00A3",
  INR: "\u20B9",
  CAD: "CA$",
  AUD: "AU$",
  SGD: "S$",
  JPY: "\u00A5",
  AED: "AED",
};

export function getCurrencySymbol(currency: string | null | undefined): string {
  return CURRENCY_SYMBOLS[currency ?? ""] || currency || "$";
}

/** ₹1,20,000 or $2,500.50: paise and cents only when there are any. */
export function formatMoney(
  amount: number | string | null | undefined,
  currency: string | null | undefined,
): string {
  const n = Number(amount) || 0;
  return `${getCurrencySymbol(currency)}${n.toLocaleString(currency === "INR" ? "en-IN" : "en-US", Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
