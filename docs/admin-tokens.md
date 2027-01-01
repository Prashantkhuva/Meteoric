# Admin design tokens

Dark palette for the web admin, matched to the website and the phone app. Web values live in the `[data-admin]` block of `src/index.css` (prefix `--a-`, scoped so the website's own tokens never collide). The phone app keeps its copy in `mobile/lib/core/theme.dart`. Change both in the same commit.

| Meaning         | Web CSS var         | Value       | Tailwind                            |
| --------------- | ------------------- | ----------- | ----------------------------------- |
| background      | `--a-background`    | `#0c0c0c`   | `bg-a-background`                   |
| card            | `--a-card`          | `#171717`   | `bg-a-card`                         |
| cardRaised      | `--a-card-raised`   | `#1c1c1c`   | `bg-a-card-raised`                  |
| overlay         | `--a-overlay`       | `#222222`   | `bg-a-overlay`                      |
| border          | `--a-border`        | `#ffffff17` | `border-a-border`                   |
| borderSoft      | `--a-border-soft`   | `#ffffff12` | `border-a-border-soft`              |
| borderFaint     | `--a-border-faint`  | `#ffffff0a` | `border-a-border-faint`             |
| text            | `--a-text`          | `#f6f6f4`   | `text-a-text`                       |
| textMuted       | `--a-text-muted`    | `#a9a9a5`   | `text-a-text-muted`                 |
| textFaint       | `--a-text-faint`    | `#85857f`   | `text-a-text-faint`                 |
| accent          | `--a-accent`        | `#ffffff`   | `bg-a-accent`                       |
| accentSoft      | `--a-accent-soft`   | `#ffffff1a` | `bg-a-accent-soft`                  |
| tint            | `--a-tint`          | `#222222`   | `bg-a-tint`                         |
| navyDeep        | `--a-navy-deep`     | `#dededa`   | `hover:bg-a-navy-deep`              |
| onAccent        | `--a-on-accent`     | `#111111`   | `text-a-on-accent`                  |
| emerald (paid)  | `--a-emerald`       | `#8fd6a9`   | `bg-a-emerald, text-a-emerald-text` |
| amber (waiting) | `--a-amber`         | `#ecc07a`   | `bg-a-amber, text-a-amber-text`     |
| red (late)      | `--a-red`           | `#ff8573`   | `bg-a-red, text-a-red-text`         |
| inputFill       | `--a-input-fill`    | `#222222`   | `bg-a-input-fill`                   |
| pressedFill     | `--a-pressed-fill`  | `#ffffff0d` | `bg-a-pressed-fill`                 |
| overlayScrim    | `--a-overlay-scrim` | `#000000a6` | `bg-a-overlay-scrim`                |
| radius sm       | `--a-r-sm`          | `10px`      | `rounded-a-sm`                      |
| radius md       | `--a-r-md`          | `14px`      | `rounded-a-md`                      |
| radius lg       | `--a-r-lg`          | `24px`      | `rounded-a-lg`                      |
| radius xl       | `--a-r-xl`          | `28px`      | `rounded-a-xl`                      |
| radius sheet    | `--a-r-sheet`       | `34px`      | `rounded-a-sheet`                   |

## Rules

- One typeface: Bricolage Grotesque, the same as the website.
- Nothing smaller than 13px. No uppercase, letter-spaced labels.
- Green, amber and red mean paid, waiting and late. Always write the word too; never rely on the colour alone.
- Text in a status colour uses the `*-text` tokens. `tests/admin-theme-sweep.test.mjs` enforces this.
- A rounded square in a colour is always a client (`src/lib/client-color.ts`). People and things get a round mark.
- Motion and the few shared shapes are in `app/admin/admin.css`. It is not in a Tailwind layer, so it wins over utilities.

## Not themed

`/preview/invoice/*` and `/preview/proposal/*` (printed PDFs) and the invite email HTML in `app/admin/actions.ts` keep their own look.
