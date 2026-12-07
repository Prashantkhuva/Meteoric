// Pure helpers for contract signing: link tokens, one-time codes, signature image checks.
import { createHash, randomBytes, randomInt } from "node:crypto";

export const LINK_DAYS = 14;
export const CODE_MINUTES = 10;
export const CODE_RESEND_SECONDS = 60;
export const CODE_MAX_SENDS = 5;
export const MAX_SIGNATURE_BYTES = 300_000;

export const CONSENT_TEXT =
  "I have read this agreement. I agree to it, and I agree that the signature I draw here is my signature on it.";

export const sha256 = (data: string | Uint8Array) =>
  createHash("sha256").update(data).digest("hex");

export const newToken = () => randomBytes(32).toString("base64url");

/** Link tokens are 43 base64url characters; anything else is rejected before touching the database. */
export const isToken = (t: string) => /^[A-Za-z0-9_-]{43}$/.test(t);

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

// Bound to the contract so one code hash is useless for another contract.
export const hashCode = (contractId: number, code: string) =>
  sha256(`${contractId}:${code}`);

/** Decodes a `data:image/png;base64,` signature. Returns null for anything else or oversized input. */
export function decodeSignature(dataUrl: unknown): Buffer | null {
  if (typeof dataUrl !== "string") return null;
  const prefix = "data:image/png;base64,";
  if (
    !dataUrl.startsWith(prefix) ||
    dataUrl.length > prefix.length + (MAX_SIGNATURE_BYTES * 4) / 3 + 4
  ) {
    return null;
  }
  const b64 = dataUrl.slice(prefix.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
  const buf = Buffer.from(b64, "base64");
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    buf.length > MAX_SIGNATURE_BYTES ||
    !png.every((byte, i) => buf[i] === byte)
  )
    return null;
  return buf;
}

export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim();
  return name.length >= 2 && name.length <= 100 ? name : null;
}

export function isSignable(
  c: { status: string; expires_at: string },
  now = new Date(),
): boolean {
  return (
    (c.status === "sent" || c.status === "viewed") &&
    new Date(c.expires_at) > now
  );
}

/** "riya@brightline.com" -> "r***@brightline.com", so a leaked link does not reveal the address. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return domain ? `${user.slice(0, 1)}***@${domain}` : "***";
}
