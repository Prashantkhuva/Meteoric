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
  ["971", "AE"], ["966", "SA"], ["965", "KW"], ["974", "QA"], ["973", "BH"], ["968", "OM"],
  ["880", "BD"], ["977", "NP"], ["971", "AE"], ["94", "LK"], ["92", "PK"], ["91", "IN"],
  ["86", "CN"], ["81", "JP"], ["82", "KR"], ["65", "SG"], ["61", "AU"], ["64", "NZ"], ["49", "DE"],
  ["44", "GB"], ["39", "IT"], ["34", "ES"], ["33", "FR"], ["31", "NL"], ["27", "ZA"], ["234", "NG"],
  ["254", "KE"], ["20", "EG"], ["1", "US"], // "1" is shared by US, CA and others; labelled US for display only
];

function countryFor(digits: string): string | null {
  // Longest-prefix match so "971" wins over a shorter code.
  const hit = [...CALLING_CODES].sort((a, b) => b[0].length - a[0].length).find(([code]) => digits.startsWith(code));
  return hit ? hit[1] : null;
}

export function normalizePhone(raw: unknown): PhoneNormal {
  if (typeof raw !== "string") return { e164: null, country: null, reason: "invalid" };
  const trimmed = raw.trim();
  if (!trimmed) return { e164: null, country: null, reason: "invalid" };

  const hasPlus = trimmed.startsWith("+");
  const hasZeroZero = !hasPlus && trimmed.startsWith("00");
  const digits = trimmed.replace(/\D/g, "");

  if (hasPlus || hasZeroZero) {
    const intl = hasZeroZero ? digits.slice(2) : digits;
    if (intl.length < 8 || intl.length > 15) return { e164: null, country: null, reason: "invalid" };
    return { e164: "+" + intl, country: countryFor(intl), reason: "international" };
  }

  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return { e164: "+91" + digits, country: "IN", reason: "india_national" };
  }
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) {
    return { e164: "+91" + digits.slice(1), country: "IN", reason: "india_national" };
  }
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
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
