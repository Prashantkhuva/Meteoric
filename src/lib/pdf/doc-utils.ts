// Pure helpers for the document PDFs (no JSX, so node tests can import them).
import type { Client } from "@/lib/types";

const CURRENCY_SYMBOL: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  CAD: "CA$",
  AUD: "AU$",
  SGD: "S$",
  JPY: "¥",
  AED: "AED ",
};

export function money(amount: number, currency: string): string {
  const sym = CURRENCY_SYMBOL[currency] ?? `${currency} `;
  const n = amount.toLocaleString(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sym}${n}`;
}

export function dmy(d: string | null | undefined): string {
  if (!d) return "";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

// Free-text fields often hold placeholders like "none"; treat those as empty.
export function filled(v?: string | null): string | null {
  const t = (v || "").trim();
  return !t || /^(none|nil|na|n\/a|-+)$/i.test(t) ? null : t;
}

export function clientLines(
  client?: Pick<Client, "name" | "company" | "email"> | null,
) {
  const company = filled(client?.company);
  return [
    client?.name || "—",
    company && company !== client?.name ? company : null,
    client?.email && `Email: ${client.email}`,
  ];
}
