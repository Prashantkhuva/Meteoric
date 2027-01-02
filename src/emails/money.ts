const SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  CAD: "CA$",
  AUD: "A$",
  SGD: "S$",
  JPY: "¥",
};

const locale = (currency: string) => (currency === "INR" ? "en-IN" : "en-US");

/** "₹48,000.00", "$1,200.00" or "AED 1,200.00". */
export function formatMoney(
  amount: number | string,
  currency?: string | null,
): string {
  const code = currency || "USD";
  const number = Number(amount).toLocaleString(locale(code), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${SYMBOLS[code] ?? `${code} `}${number}`;
}

/** "15 January 2027" for invoices in rupees, "January 15, 2027" for all others. */
export function formatDate(
  date: string | null | undefined,
  currency?: string | null,
): string | null {
  return date
    ? new Date(date).toLocaleDateString(locale(currency || "USD"), {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;
}

/** Links that open Wise and PayPal with the amount filled in. They need a plain number, without commas. */
export function payLinks(amount: number | string, currency: string) {
  const plain = Number(amount).toFixed(2);
  return {
    wise: `https://wise.com/pay/business/khuvaprashantdayanandbhai1?currency=${currency}&amount=${plain}`,
    paypal: `https://paypal.me/Prashantkhuva/${plain}${currency}`,
  };
}
