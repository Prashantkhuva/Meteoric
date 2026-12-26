# Admin design tokens: web ↔ Dart

Single palette for the web admin and the Flutter app. Source of truth for values: `AppPalette.light` in `mobile/lib/core/theme.dart`. Web copy: `[data-admin]` block in `src/index.css` (prefix `--a-`, scoped so marketing `:root` tokens never collide). Tailwind utilities come from `@theme inline` (`bg-a-card`, `text-a-text-muted`, `rounded-a-lg`, `shadow-a-card`, ...).

When a value changes, change both files in the same commit.

| Dart (`AppPalette`)                  | Web CSS var                       | Value                                                     | Tailwind                  |
| ------------------------------------ | --------------------------------- | --------------------------------------------------------- | ------------------------- |
| background                           | `--a-background`                  | `#F4F5F7`                                                 | `bg-a-background`         |
| card                                 | `--a-card`                        | `#FFFFFF`                                                 | `bg-a-card`               |
| cardRaised                           | `--a-card-raised`                 | `#FAFAFB`                                                 | `bg-a-card-raised`        |
| overlay                              | `--a-overlay`                     | `#EEF0F3`                                                 | `bg-a-overlay`            |
| border / borderSoft / borderFaint    | `--a-border` / `-soft` / `-faint` | ink `#101828` @ 8 / 5 / 3%                                | `border-a-border*`        |
| text                                 | `--a-text`                        | `#101423`                                                 | `text-a-text`             |
| textMuted                            | `--a-text-muted`                  | `#5D6372`                                                 | `text-a-text-muted`       |
| textFaint                            | `--a-text-faint`                  | `#9BA1AD`                                                 | `text-a-text-faint`       |
| accent                               | `--a-accent`                      | `#37477C`                                                 | `bg-a-accent`             |
| accentSoft                           | `--a-accent-soft`                 | accent @ 8%                                               | `bg-a-accent-soft`        |
| tint                                 | `--a-tint`                        | `#EEF1F8`                                                 | `bg-a-tint`               |
| navyDeep                             | `--a-navy-deep`                   | `#232E52`                                                 | `hover:bg-a-navy-deep`    |
| onAccent                             | `--a-on-accent`                   | `#FFFFFF`                                                 | `text-a-on-accent`        |
| emerald / amber / red / sky / violet | `--a-emerald` ...                 | `#0F9F6E` / `#C27803` / `#D63B3B` / `#2F6FDB` / `#6E56CF` | `bg-a-*`, `text-a-*-text` |
| starGold                             | `--a-star-gold`                   | `#B7791F`                                                 |                           |
| inputFill                            | `--a-input-fill`                  | `#F1F2F5`                                                 | `bg-a-input-fill`         |
| pressedFill                          | `--a-pressed-fill`                | ink @ 4%                                                  | `bg-a-pressed-fill`       |
| overlayScrim                         | `--a-overlay-scrim`               | `#0A0E1C` @ 42%                                           | `bg-a-overlay-scrim`      |
| success/error/info tint              | `--a-success-tint` ...            | status color @ 10%                                        | `bg-a-success-tint` ...   |
| AppRadius sm/md/lg/xl/sheet          | `--a-r-*`                         | 8 / 12 / 16 / 20 / 24 px                                  | `rounded-a-*`             |

Web-only: `--a-amber-tint`, `--a-sky-tint`, `--a-violet-tint`, shadows (`--a-shadow-card`, `--a-shadow-float`), fonts (`--font-satoshi` body, `--font-clash` headings; same files as `mobile/assets/fonts`).

## Contrast (web-only deviation)

Raw status colors on white fail WCAG AA (4.5:1) as small text: emerald 3.0, amber 3.1, red 4.0, sky 4.2. Text and icons use web-only `*-text` tokens (`--color-a-emerald-text` etc.): the status color mixed with black (30% emerald/amber, 20% red/sky). Raw tokens stay for fills, bars, and chart strokes. Badge text on tints is darkened 30% in `StatusBadge` (5.5–10.7:1). `text-a-text-faint` (2.6:1) is only for placeholders and decorative icons, never required information. `tests/admin-theme-sweep.test.mjs` enforces this.

## Not themed

`/preview/invoice/*` and `/preview/proposal/*` (printed PDFs) and the invite email HTML in `app/admin/actions.ts` stay dark by design.
