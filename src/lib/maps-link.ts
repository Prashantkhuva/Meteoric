// Scraped leads keep their Google Maps link inside the note. This pulls it out so the app can show a
// Maps button, and returns the note without it. The stored note is never changed.
// Keep in sync with mobile/lib/core/maps_link.dart (same pattern, same cases in both tests).

// google.<tld>/maps…, maps.google.<tld>/…, maps.app.goo.gl/…, goo.gl/maps/…
const URL_PATTERN =
  /https?:\/\/(?:(?:www\.|maps\.)?google\.[a-z.]+\/maps[^\s)>\]"']*|maps\.google\.[a-z.]+\/[^\s)>\]"']*|maps\.app\.goo\.gl\/[^\s)>\]"']*|goo\.gl\/maps\/[^\s)>\]"']*)/i;

// A label the scraper puts right before the link: "Google Maps:", "Maps link -", "Map URL:".
const LABEL_BEFORE = /(?:google\s*)?maps?(?:\s*(?:link|url))?\s*[:\-–]?\s*$/i;

export function splitMapsLink(text: string | null | undefined): { url: string | null; rest: string } {
  const note = text ?? "";
  const m = URL_PATTERN.exec(note);
  if (!m) return { url: null, rest: note };

  const url = m[0].replace(/[.,;:!?]+$/, "");
  const before = note.slice(0, m.index).replace(LABEL_BEFORE, "");
  let after = note.slice(m.index + url.length);
  // The link sat on its own line: drop that line rather than leave a blank one.
  if ((before === "" || before.endsWith("\n")) && after.startsWith("\n")) after = after.slice(1);
  const rest = `${before}${after}`
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { url, rest };
}
