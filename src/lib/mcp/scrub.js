// Output scrubbing shared by tool results, shaped views and untrusted wrapping.
// share_token is a bearer capability for the public share pages (it returns full bank details).
// Stripped from every output at any depth; the depth cap replaces, never passes through, deep values.
export function stripShareTokens(value, depth = 0) {
  if (!value || typeof value !== "object") return value;
  if (depth >= 10) return "[depth limit]";
  if (Array.isArray(value))
    return value.map((v) => stripShareTokens(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (k !== "share_token") out[k] = stripShareTokens(v, depth + 1);
  }
  return out;
}
