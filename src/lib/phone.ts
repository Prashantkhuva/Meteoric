// Country-aware phone normalisation for duplicate warnings. Only compares; never edits stored numbers.
// Rules, in order:
//  1. "+" or "00" prefix: international. Digits after it are the E.164 number.
//  2. No prefix: national number, read with the default country (India, +91):
//     10 digits starting 6-9 -> +91; 11 digits starting 0 -> +91 (trunk 0 removed); 12 digits starting 91 -> +91.
//  3. Anything else is NOT guessed: e164 is null and the caller must treat it as "unverified".

export type PhoneNormal = {
  e164: string | null;
  country: string | null;
  reason: "international" | "india_national" | "needs_country_code" | "invalid";
};

// Calling codes used for labelling only. Matching uses the full E.164 digits, not this table.
const CALLING_CODES: Array<[string, string]> = [
  ["971", "AE"],
  ["966", "SA"],
  ["965", "KW"],
  ["974", "QA"],
  ["973", "BH"],
  ["968", "OM"],
  ["880", "BD"],
  ["977", "NP"],
  ["971", "AE"],
  ["94", "LK"],
  ["92", "PK"],
  ["91", "IN"],
  ["86", "CN"],
  ["81", "JP"],
  ["82", "KR"],
  ["65", "SG"],
  ["61", "AU"],
  ["64", "NZ"],
  ["49", "DE"],
  ["44", "GB"],
  ["39", "IT"],
  ["34", "ES"],
  ["33", "FR"],
  ["31", "NL"],
  ["27", "ZA"],
  ["234", "NG"],
  ["254", "KE"],
  ["20", "EG"],
  ["1", "US"], // "1" is shared by US, CA and others; labelled US for display only
];

function countryFor(digits: string): string | null {
  // Longest-prefix match so "971" wins over a shorter code.
  const hit = [...CALLING_CODES]
    .sort((a, b) => b[0].length - a[0].length)
    .find(([code]) => digits.startsWith(code));
  return hit ? hit[1] : null;
}

export function normalizePhone(raw: unknown): PhoneNormal {
  if (typeof raw !== "string")
    return { e164: null, country: null, reason: "invalid" };
  const trimmed = raw.trim();
  if (!trimmed) return { e164: null, country: null, reason: "invalid" };

  const hasPlus = trimmed.startsWith("+");
  const hasZeroZero = !hasPlus && trimmed.startsWith("00");
  const digits = trimmed.replace(/\D/g, "");

  if (hasPlus || hasZeroZero) {
    const intl = hasZeroZero ? digits.slice(2) : digits;
    if (intl.length < 8 || intl.length > 15)
      return { e164: null, country: null, reason: "invalid" };
    return {
      e164: "+" + intl,
      country: countryFor(intl),
      reason: "international",
    };
  }

  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return { e164: "+91" + digits, country: "IN", reason: "india_national" };
  }
  if (
    digits.length === 11 &&
    digits.startsWith("0") &&
    /^[6-9]/.test(digits.slice(1))
  ) {
    return {
      e164: "+91" + digits.slice(1),
      country: "IN",
      reason: "india_national",
    };
  }
  if (
    digits.length === 12 &&
    digits.startsWith("91") &&
    /^[6-9]/.test(digits.slice(2))
  ) {
    return { e164: "+" + digits, country: "IN", reason: "india_national" };
  }
  return { e164: null, country: null, reason: "needs_country_code" };
}

// True only when both numbers normalise confidently and are identical.
export function samePhone(a: unknown, b: unknown): boolean {
  const x = normalizePhone(a).e164;
  const y = normalizePhone(b).e164;
  return x !== null && y !== null && x === y;
}

/** Choices for the country code field: the most used first, then A to Z. Same list as mobile/lib/core/phone.dart. */
export const COUNTRY_CODES: Array<{ code: string; name: string }> = [
  { code: "+91", name: "India" },
  { code: "+1", name: "United States / Canada" },
  { code: "+44", name: "United Kingdom" },
  { code: "+971", name: "United Arab Emirates" },
  { code: "+61", name: "Australia" },
  { code: "+43", name: "Austria" },
  { code: "+973", name: "Bahrain" },
  { code: "+880", name: "Bangladesh" },
  { code: "+32", name: "Belgium" },
  { code: "+55", name: "Brazil" },
  { code: "+86", name: "China" },
  { code: "+45", name: "Denmark" },
  { code: "+20", name: "Egypt" },
  { code: "+33", name: "France" },
  { code: "+49", name: "Germany" },
  { code: "+233", name: "Ghana" },
  { code: "+852", name: "Hong Kong" },
  { code: "+62", name: "Indonesia" },
  { code: "+353", name: "Ireland" },
  { code: "+972", name: "Israel" },
  { code: "+39", name: "Italy" },
  { code: "+81", name: "Japan" },
  { code: "+254", name: "Kenya" },
  { code: "+965", name: "Kuwait" },
  { code: "+60", name: "Malaysia" },
  { code: "+230", name: "Mauritius" },
  { code: "+52", name: "Mexico" },
  { code: "+977", name: "Nepal" },
  { code: "+31", name: "Netherlands" },
  { code: "+64", name: "New Zealand" },
  { code: "+234", name: "Nigeria" },
  { code: "+47", name: "Norway" },
  { code: "+968", name: "Oman" },
  { code: "+92", name: "Pakistan" },
  { code: "+63", name: "Philippines" },
  { code: "+48", name: "Poland" },
  { code: "+351", name: "Portugal" },
  { code: "+974", name: "Qatar" },
  { code: "+966", name: "Saudi Arabia" },
  { code: "+65", name: "Singapore" },
  { code: "+27", name: "South Africa" },
  { code: "+82", name: "South Korea" },
  { code: "+34", name: "Spain" },
  { code: "+94", name: "Sri Lanka" },
  { code: "+46", name: "Sweden" },
  { code: "+41", name: "Switzerland" },
  { code: "+255", name: "Tanzania" },
  { code: "+66", name: "Thailand" },
  { code: "+90", name: "Turkey" },
  { code: "+256", name: "Uganda" },
  { code: "+84", name: "Vietnam" },
];

/** Splits a stored number for the form. `code` is "" when the country is not known: the number is then kept as it is. */
export function splitPhone(raw: string): { code: string; number: string } {
  const text = raw.trim();
  const { e164 } = normalizePhone(text);
  const hit =
    e164 &&
    [...COUNTRY_CODES]
      .sort((a, b) => b.code.length - a.code.length)
      .find(({ code }) => e164.startsWith(code));
  if (!hit) return { code: "", number: text };
  return { code: hit.code, number: e164.slice(hit.code.length) };
}

/** The number to store. A number typed with its own "+" or "00" wins over the chosen code. */
export function joinPhone(code: string, number: string): string {
  const text = number.trim();
  if (!text || !code || /^(\+|00)/.test(text)) return text;
  const digits = text.replace(/\D/g, "");
  if (code === "+91") {
    const { e164 } = normalizePhone(digits);
    if (e164) return `+91 ${e164.slice(3)}`;
  }
  // The 0 in front is only for calls inside the country. Italy keeps it.
  return `${code} ${code === "+39" ? digits : digits.replace(/^0/, "")}`;
}
