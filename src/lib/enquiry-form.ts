/** Rules of the enquiry form, kept apart from the screen so they can be tested. */

/** Same names as `serviceRows` on the Services page. Not imported: that file is large. */
export const SERVICES = [
  "Websites",
  "Product catalogues",
  "Landing pages",
  "Web apps",
  "Software products",
  "Not sure yet",
];

/** `min` is the lowest budget. EUR, GBP and AUD use it only when the live rate is not available. */
export const CURRENCIES: Record<string, { symbol: string; min: number }> = {
  INR: { symbol: "₹", min: 8000 },
  USD: { symbol: "$", min: 150 },
  EUR: { symbol: "€", min: 137 },
  GBP: { symbol: "£", min: 114 },
  AUD: { symbol: "A$", min: 226 },
};

const CURRENCY_BY_CODE: Record<string, string> = {
  "+91": "INR",
  "+44": "GBP",
  "+61": "AUD",
};
const EURO_CODES = [
  "+43",
  "+32",
  "+33",
  "+49",
  "+353",
  "+39",
  "+31",
  "+351",
  "+34",
];

export function currencyForCode(code: string): string {
  if (EURO_CODES.includes(code)) return "EUR";
  return CURRENCY_BY_CODE[code] ?? "USD";
}

export function minBudget(
  currency: string,
  usdRates: Record<string, number> | null,
): number {
  const fixed = currency === "INR" || currency === "USD";
  const rate = usdRates?.[currency];
  return !fixed && rate
    ? Math.round(CURRENCIES.USD.min * rate)
    : CURRENCIES[currency].min;
}

export function formatAmount(
  amount: number | string,
  currency: string,
): string {
  return amount
    ? Number(amount).toLocaleString(currency === "INR" ? "en-IN" : "en-US")
    : "";
}

export interface EnquiryData {
  services: string[];
  name: string;
  email: string;
  countryCode: string;
  phone: string;
  details: string;
  currency: string;
  budget: string;
}

export type EnquiryErrors = Partial<Record<keyof EnquiryData, string>>;

/** The messages to show under the fields of one step. Empty when the step is complete. */
export function stepErrors(
  step: number,
  data: EnquiryData,
  min: number,
): EnquiryErrors {
  const errors: EnquiryErrors = {};
  if (step === 1 && !data.services.length)
    errors.services = "Choose at least one. “Not sure yet” is fine.";
  if (step === 2) {
    if (data.name.trim().length < 2) errors.name = "Enter your name";
    if (!/^\S+@\S+\.\S{2,}$/.test(data.email.trim()))
      errors.email = "Enter a full email, like name@company.com";
    if (data.phone.replace(/\D/g, "").length < 6)
      errors.phone = "Enter your phone number";
    if (data.details.trim().length < 3) errors.details = "One line is enough";
  }
  if (step === 3 && Number(data.budget) < min)
    errors.budget = `Enter ${CURRENCIES[data.currency].symbol}${formatAmount(min, data.currency)} or more`;
  return errors;
}

/**
 * Anyone can type any address into the form, so the automatic reply repeats only values that cannot carry
 * a stranger's text: known service names and a plain amount. Never add the message here.
 */
export function safeChoices({
  services,
  budget,
}: {
  services?: string | null;
  budget?: string | null;
}) {
  const known = (services || "")
    .split(", ")
    .filter((s) => SERVICES.includes(s))
    .join(", ");
  const [, currency, amount] =
    /^([A-Z]{3}) (\d{1,10})$/.exec(budget || "") || [];
  return {
    services: known,
    budget: amount ? `${currency} ${formatAmount(amount, currency)}` : "",
  };
}
