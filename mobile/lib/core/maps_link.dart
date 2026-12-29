// Scraped leads keep their Google Maps link inside the note. This pulls it out so the lead screen can
// show a Maps button, and returns the note without it. The stored note is never changed.
// Keep in sync with src/lib/maps-link.ts (same pattern, same cases in both tests).

// google.<tld>/maps…, maps.google.<tld>/…, maps.app.goo.gl/…, goo.gl/maps/…
final _urlPattern = RegExp(
  r'''https?:\/\/(?:(?:www\.|maps\.)?google\.[a-z.]+\/maps[^\s)>\]"']*|maps\.google\.[a-z.]+\/[^\s)>\]"']*|maps\.app\.goo\.gl\/[^\s)>\]"']*|goo\.gl\/maps\/[^\s)>\]"']*)''',
  caseSensitive: false,
);

// A label the scraper puts right before the link: "Google Maps:", "Maps link -", "Map URL:".
final _labelBefore = RegExp(
  r'(?:google\s*)?maps?(?:\s*(?:link|url))?\s*[:\-–]?\s*$',
  caseSensitive: false,
);

({String? url, String rest}) splitMapsLink(String? text) {
  final note = text ?? '';
  final m = _urlPattern.firstMatch(note);
  if (m == null) return (url: null, rest: note);

  final url = m.group(0)!.replaceAll(RegExp(r'[.,;:!?]+$'), '');
  final before = note.substring(0, m.start).replaceFirst(_labelBefore, '');
  var after = note.substring(m.start + url.length);
  // The link sat on its own line: drop that line rather than leave a blank one.
  if ((before.isEmpty || before.endsWith('\n')) && after.startsWith('\n')) {
    after = after.substring(1);
  }
  final rest = '$before$after'
      .replaceAll(RegExp(r'[ \t]+\n'), '\n')
      .replaceAll(RegExp(r'\n{3,}'), '\n\n')
      .trim();
  return (url: url, rest: rest);
}
