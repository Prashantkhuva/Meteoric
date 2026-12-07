// Pure helpers for the document PDFs (no JSX, so node tests can import them).
import type { Client } from "@/lib/types";

// A4 width minus horizontal page padding (2 x 40pt); see doc.padX in doc-kit.
export const contentWidth = 595 - 40 * 2;

// Oswald Bold advance widths in em, for fitting the display word to the page width.
const OSWALD_EM: Record<string, number> = {
  A: 0.551,
  B: 0.588,
  C: 0.563,
  D: 0.586,
  E: 0.447,
  F: 0.434,
  G: 0.582,
  H: 0.61,
  I: 0.301,
  J: 0.349,
  K: 0.567,
  L: 0.443,
  M: 0.704,
  N: 0.561,
  O: 0.586,
  P: 0.571,
  Q: 0.586,
  R: 0.6,
  S: 0.514,
  T: 0.445,
  U: 0.588,
  V: 0.526,
  W: 0.697,
  X: 0.515,
  Y: 0.493,
  Z: 0.433,
  "0": 0.55,
  "1": 0.385,
  "2": 0.514,
  "3": 0.514,
  "4": 0.524,
  "5": 0.509,
  "6": 0.538,
  "7": 0.439,
  "8": 0.521,
  "9": 0.538,
  " ": 0.256,
  "-": 0.324,
  "/": 0.422,
  ".": 0.244,
};

export function oswaldEm(text: string): number {
  // shortcut: unknown characters count as 0.55em; extend the table if new glyphs appear.
  return [...text.toUpperCase()].reduce(
    (s, c) => s + (OSWALD_EM[c] ?? 0.55),
    0,
  );
}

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
