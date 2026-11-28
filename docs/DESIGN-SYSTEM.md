# DESIGN SYSTEM — Civic Complaint Platform

Code-ready specification. Phase 1 creates `frontend/src/styles/tokens.css` and `admin/src/styles/tokens.css` with **byte-identical** token blocks; every other stylesheet consumes variables only.

---

## 1. Brand palette (exactly three)

| Role | Token | Value | Use |
|---|---|---|---|
| Primary | `--color-navy` | `#0B2545` | Page headers, admin sidebar, primary text, active nav, table header text |
| Action | `--color-teal` | `#0E9384` | Primary buttons, links, Completed status, success marks, focus ring |
| Urgency | `--color-amber` | `#F5A524` | Overdue, HIGH priority, alert banners — **background/border only, never small text on white** |

Derived neutrals (not brand colours — do not extend the brand set):

| Role | Token | Value | Use |
|---|---|---|---|
| Page | `--color-page` | `#F7F8FA` | App background |
| Card | `--color-card` | `#FFFFFF` | Cards, inputs, table surface |
| Border | `--color-border` | `#E4E7EC` | 1px borders, dividers, input outlines |
| Secondary text | `--color-text-secondary` | `#5B6472` | Labels, meta, muted copy |
| Danger | `--color-danger` | `#D92D20` | Not-registered, destructive, errors |

### Allowed functional tint (mechanically derived from navy/teal only)

Only these two alpha tints are permitted, and only for emphasis surfaces; they introduce no new hue:

```
--color-navy-tint: rgba(11, 37, 69, 0.06);   /* active nav row, table row hover */
--color-teal-tint: rgba(14, 147, 132, 0.10); /* completed chip background */
--color-amber-tint: rgba(245, 165, 36, 0.14);/* overdue chip / alert banner background */
```

Anything else is a new colour and is forbidden. Text on tinted amber is `--color-navy`.

---

## 2. `tokens.css` (identical in both apps)

```css
:root {
  /* brand */
  --color-navy: #0B2545;
  --color-teal: #0E9384;
  --color-amber: #F5A524;

  /* neutrals */
  --color-page: #F7F8FA;
  --color-card: #FFFFFF;
  --color-border: #E4E7EC;
  --color-text-secondary: #5B6472;
  --color-danger: #D92D20;
  --color-on-teal: #FFFFFF; /* text on the teal action colour */

  /* functional tints */
  --color-navy-tint: rgba(11, 37, 69, 0.06);
  --color-teal-tint: rgba(14, 147, 132, 0.10);
  --color-amber-tint: rgba(245, 165, 36, 0.14);

  /* typography — four sizes only */
  --font-family: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-size-xl: 32px;
  --font-size-lg: 24px;
  --font-size-md: 16px;
  --font-size-sm: 14px;
  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;
  --line-height-tight: 1.25;
  --line-height-body: 1.5;

  /* spacing — 8pt grid */
  --space-1: 8px;
  --space-2: 16px;
  --space-3: 24px;
  --space-4: 32px;
  --space-5: 40px;
  --space-6: 48px;
  --space-8: 64px;

  /* radii */
  --radius-card: 12px;
  --radius-control: 8px;
  --radius-pill: 999px;

  /* layout */
  --content-width-user: 480px;
  --content-width-admin: 1200px;
  --sidebar-width: 240px;

  /* elevation — one soft shadow only */
  --shadow-card: 0 1px 2px rgba(11, 37, 69, 0.06);

  /* focus */
  --focus-ring: 0 0 0 3px rgba(14, 147, 132, 0.35);
}
```

Rules enforced in Phase 1:
- `grep -rE "#[0-9a-fA-F]{3,8}" frontend/src admin/src` returns matches **only** in the two `tokens.css` files.
- The two `tokens.css` files must be identical (`diff` empty, `PRD-165`).
- No other `font-size` value than the four variables; no spacing value outside the 8pt scale; no radius other than 12/8/pill.

---

## 3. Typography scale

| Token | Size / line-height | Weight | Usage |
|---|---|---|---|
| `--font-size-xl` | 32 / 40 | 600 | Admin page titles, citizen major headline |
| `--font-size-lg` | 24 / 32 | 600 | Card titles, section headings, login headline |
| `--font-size-md` | 16 / 24 | 400 (500 for labels/buttons) | Body, inputs, table cells, buttons |
| `--font-size-sm` | 14 / 20 | 400 (500 for meta labels) | Meta, captions, chips, helper text, table headers |

Inter loaded via `@fontsource/inter` (self-hosted, no runtime CDN dependency for a municipal network); weights 400/500/600 only.

---

## 4. Components

### 4.1 Button
| Variant | Background | Text | Border | Use |
|---|---|---|---|---|
| Primary | `--color-teal` | `--color-on-teal` (`#FFFFFF`, in `tokens.css`) | none | "Send OTP", "Verify", "Submit", "Sign in", "Mark complete" |
| Secondary | transparent | `--color-navy` | 1px `--color-border` | "Use gallery instead", "Back", "Retry" |
| Danger-text | transparent | `--color-danger` | none | "Remove" destructive action |
| Text link | none | `--color-teal` (underline on hover) | none | "View all my complaints", "Resend OTP" |

Geometry: height 40px (48px for user-app primary CTA), padding `0 16px`, radius `--radius-control` (8px), font 16/500, 8px gap for icon. States: hover (darken 6% via `filter: brightness(0.94)`), active, focus (`--focus-ring`), disabled (opacity .45, `cursor: not-allowed`), loading (label kept + inline spinner, `aria-busy`). Disabled buttons **must** carry a visible reason in adjacent helper text (PRD-167).

`--color-on-teal` is white text on the teal action colour — a text colour, not a new brand colour.

### 4.2 Card
Background `--color-card`, 1px `--color-border`, radius 12px, padding 16px (24px on admin), shadow `--shadow-card`. Clickable cards: hover background `--color-navy-tint`, `cursor: pointer`, whole card is a `<button>`/`<a>` for keyboard access.

### 4.3 Input / Select / Textarea
Height 40px (textarea auto), padding `0 12px`, 1px `--color-border`, radius 8px, background card, font 16. Focus: 1px `--color-teal` + `--focus-ring`. Error: 1px `--color-danger` + 14px danger helper text below. Label 14/500 secondary above the field. No placeholder-as-label.

### 4.4 Chips
| Chip | Background | Text | Border |
|---|---|---|---|
| Pending | transparent | `--color-navy` | 1px `--color-navy` |
| Analysing | `--color-page` | `--color-text-secondary` | 1px `--color-border` |
| Overdue | `--color-amber-tint` | `--color-navy` | 1px `--color-amber` |
| Completed | `--color-teal-tint` | `--color-teal` | none |
| Priority MEDIUM | transparent | `--color-teal` | 1px `--color-teal` |
| Priority HIGH | `--color-amber-tint` | `--color-navy` | 1px `--color-amber` |
| Token chip | `--color-page` | `--color-navy` | 1px `--color-border` |

Chip geometry: height 24px, padding `0 8px`, radius pill, font 14/500, uppercase for priority/status labels.

### 4.5 Alert banner
Full content width, background `--color-amber-tint`, 1px `--color-amber`, radius 12px, padding 16px, 14px navy text, optional right-side teal text link. Never amber text on white.

### 4.6 Table (admin)
Header row: 14/500 `--color-text-secondary`, background `--color-page`, 1px bottom border. Body rows: 16/400 navy, 1px bottom `--color-border`, row height 56px (photo thumbnail 40×40, radius 8px). Row hover `--color-navy-tint`, whole row clickable. Right-aligned numeric columns (days pending). Sticky header inside the scroll container.

### 4.7 Sidebar (admin)
Width 240px, background `--color-navy`, full viewport height, fixed. Logo top (24px padding). Nav items: 16/500 `#FFFFFF` at 80% opacity resting, active item background `rgba(255,255,255,0.10)` + full opacity + 3px teal left indicator. Bottom block: signed-in admin email (14, 70% opacity, truncated) + "Sign out" text button in white.

### 4.8 Focus & motion
Focus ring `--focus-ring` on all interactive elements; never remove outline without replacement. Transitions ≤ 150ms ease, opacity/background only. `prefers-reduced-motion` disables non-essential animation. No dark mode (`color-scheme: light` only).

---

## 5. Layout specifications

### 5.1 User App shell (mobile-first, single column)
- `body` background `--color-page`; app column `max-width: 480px; margin: 0 auto;` horizontal padding 16px, vertical rhythm 16px between blocks.
- Header per screen: 16px top padding, title 24px/navy; no global top bar except the Home header block.
- Primary CTA full column width, 48px height, teal, 8px radius.
- Tap targets ≥ 44×44px. Safe-area insets respected (`env(safe-area-inset-bottom)`).
- Desktop view = the same 480px column centred, never a two-column redesign.

### 5.2 Admin shell (desktop-first)
- Grid: `240px | 1fr`; sidebar fixed, content scrolls.
- Content container: `max-width: 1200px; margin: 0 auto; padding: 32px 24px 48px;`.
- Page title row: title 32px navy left, meta/action right, 24px bottom margin.
- Metric strip: single row, 4 equal columns, 16px gap.
- Department cards: `repeat(auto-fit, minmax(240px, 1fr))`, 16px gap.
- Table container: card surface, 12px radius, 1px border, horizontal scroll on narrow widths.
- Minimum supported width 1024px; below that the layout stacks but the dashboard is not redesigned (desktop-first).

---

## 6. Page briefs as code specs

Each bullet is a DOM block with its spacing token; ordering matches `UI-INVENTORY.md`. Variants/states are the ones listed there.

### User App
1. **Login** — `Stack(gap 24)` → Logo (48px tall) · Headline (`xl`) · Phone field group (label + input + helper) · Send OTP (`primary`, 48px) · OTP group (`6` inputs single field, ≥ 8px letter-spacing) · Verify (`primary`, 48px) · Resend row (`sm`, secondary text; teal link at 0).
2. **Home** — `Stack(gap 24)` → Greeting row (greeting 24px left, token chip right) · Report CTA (full width, ≥ 160px, teal, icon 32px, label 16/600) · Last complaint card (category 14 secondary, token 14, status chip, 12px gaps) · History link row (16 teal + chevron).
3. **Camera** — full-height viewport layer: preview (`object-fit: cover`) → bottom control bar (64px padding, shutter 72px circle white ring, gallery button 48px left of it) · geo pill absolutely positioned 16px above the control bar, `--color-card` 90% opacity, pill radius, 14px text.
4. **Analysing** — centred `Stack(gap 24)`: thumbnail 240×240 (radius 12) · indeterminate bar 4px teal on `--color-border` · caption 16 navy.
5. **Fallback** — `Stack(gap 24)`: row(thumbnail 96×96, mic button 48px) · transcript block (14, page surface, radius 8) · option list (rows 48px, 1px border, radius 8, selected = 1px navy + navy tint) · action row (Retry secondary, Submit primary, equal width, 8px gap).
6. **Result** — `Stack(gap 16)`: mark 48px · heading `lg` · detail rows (label 14 secondary above value 16) · priority chip · next-steps block (page surface, radius 12, 16 padding, 14 text) · actions (primary full width, secondary text link).
7. **History** — `Stack(gap 16)` header row · list of cards (thumbnail 56px, category 16, token 14 secondary, date 14 secondary, chip right) · detail page: photo full width (radius 12) · meta card (2-col label/value grid, 12px gaps) · timeline (8px dot + 1px vertical rule, event 16, time 14 secondary) · completion card (note + proof image).

### Admin
1. **Login** — centred card 400px on `--color-page`: Logo · heading `lg` · email field · password field (+ toggle) · Sign in (primary 40px) · error region.
2. **Overview** — title row · alert banner (conditional) · metric strip (4 cells, 32px numbers) · 4-card grid (name 24, 4 metrics as 14/500 label + 24/600 value, 16px gaps).
3. **Department view** — title row with department name + same four metrics inline (14/500 label, 24 value) · filters row (two selects 200px, 16px gap) · table card.
4. **Complaint detail** — back link · two-column 2:1 grid: photo card left, meta card right (label/value rows, 12px gaps) · full-width timeline card · "Mark complete" primary in title row.
5. **Complete form** — card 720px: heading · upload dropzone (dashed 1px border, radius 12, 96px tall, 14 secondary text) · preview thumbnail with Remove · note textarea (min 4 rows) · submit primary · success panel (teal tint, teal heading, return link).
6. **Alerts** — title row with overdue count · per department: heading row (name + count 14 secondary) then rows (token, category, priority chip, days, alert count, last alert time, status chip), 16px gaps, collapsible.

---

## 7. Accessibility (WCAG AA)

- Contrast: navy on white 14.6:1; teal `#0E9384` on white 3.6:1 → **teal is not used for body text**, only for ≥ 16px/600 text, links with underline, borders and buttons (white on teal 3.6:1, acceptable for 16/500 UI text at the AA large-text boundary; buttons use 16/600 + white).
- Amber `#F5A524` on white ≈ 1.9:1 → **never** text; only backgrounds/borders with navy text (11.6:1 on amber-tint).
- Secondary `#5B6472` on white 5.9:1 ✓, on page `#F7F8FA` 5.6:1 ✓.
- Danger `#D92D20` on white 4.8:1 ✓ (14px).
- Every icon-only control has `aria-label`; status/priority chips include a text label (never colour alone); form errors linked with `aria-describedby`; focus visible; one `h1` per screen; images have alt text (complaint thumbnails: "Complaint photo").

---

## 8. Non-negotiables checklist (Phase 1 gate)

1. Both `tokens.css` identical, all values above.
2. No hex outside those files.
3. Only four font sizes, 8pt spacing, 12/8 radius, 480/1200 widths.
4. Light mode only.
5. Amber never small text on white.
6. No dark-mode media query, no extra brand hue, no icon library beyond one (lucide) to keep bundle small.
