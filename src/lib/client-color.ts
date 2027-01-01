// One colour per client, the same rule and values as ClientColor in mobile/lib/core/theme.dart.
const COLORS = [
  ["#dd7a3c", "#1b1009"],
  ["#f1e8da", "#2a1a12"],
  ["#1f4379", "#f2f6ff"],
  ["#25593f", "#eefaf2"],
  ["#b9d4ea", "#10243a"],
] as const;

/** CSS variables for a client's colour. `key` is the client id, or the name when a row carries no id. */
export function clientColor(key: number | string | null | undefined) {
  const text = String(key ?? "");
  const n = /^-?\d+$/.test(text)
    ? Math.abs(Number(text))
    : [...text].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const [fill, ink] = COLORS[n % COLORS.length];
  return { "--c": fill, "--ct": ink } as React.CSSProperties;
}

/** Up to two initials: "Norde Pumps" gives "NP". */
export function initials(name: string | null | undefined): string {
  const words = (name || "").trim().split(/\s+/).filter(Boolean);
  return (
    words
      .slice(0, 2)
      .map((w) => [...w][0])
      .join("")
      .toUpperCase() || "?"
  );
}
