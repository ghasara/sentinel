# Brand

Logo, name, colors, typography, voice. This is the visual and verbal identity of the product. Every user-facing surface — dashboard, marketing site, emails, helper UI, installer — pulls from here.

Companions: [`design.md`](design.md) (design system for product UI), [`website-design.md`](website-design.md) (site-specific application).

---

## Table of contents

1. Product name
2. Logo concept
3. Logo construction
4. Logo variants
5. Logo SVG
6. Clear space and minimum size
7. Do's and don'ts
8. Color palette
9. Typography
10. Voice and tone
11. Applications (examples)

---

## 1. Product name

**Working name:** Sentinel.

The name connotes: watchful, positioned at a boundary, structured, quiet. Fits a defensive product. Generic enough to not sound like a proctoring nanny.

Alternatives considered (open for the founders to pick):

- **Aegis** — Greek shield, protective. Risk: overused in security.
- **Compass** — navigation metaphor. Less fit.
- **Facet** — faceted-ness; integrity metaphor. More abstract.
- **Clearing** — a space made clear. Positive but too soft.
- **Attest** — attestation language. Literal but dry.

If renaming, this document's guidelines transfer directly with minor copy updates.

## 2. Logo concept

The logo is a **single geometric mark** — a shield made of thin, open line work that suggests both an enclosure (protective) and a window (transparent). It sits next to the wordmark "Sentinel" set in a minimal sans-serif.

**Concept rationale:**

- _Shield shape_ — unambiguous protective connotation.
- _Open linework_ (not filled) — openness and transparency, reinforcing the product principle that detection logic is public.
- _Constructed from one continuous path_ — suggests rigor, precision, a single authoritative source of truth (which is what the signed manifest is).
- _Paired wordmark_ — the product is a technical one; name recognition matters.

The mark is intended to work at 16×16 (favicon) up to billboard size. Icon-only version is a simple filled or outlined shield; the open-linework version is for the primary brand presentation.

## 3. Logo construction

### 3.1 Primary mark — "Shield-window"

Construction on a 24×24 grid:

```
┌────────────────────────────────┐
│                                │
│           1─────2              │
│          /       \             │
│         /         \            │
│        3           4           │
│        │           │           │
│        │    ┌──┐   │           │
│        │    │  │   │           │
│        │    └──┘   │           │
│        5           6           │
│         \         /            │
│          \       /             │
│           \     /              │
│            \   /               │
│             \ /                │
│              7                 │
│                                │
└────────────────────────────────┘
```

- Outer shape: classic shield silhouette — top edge flat, corners rounded at a 2-unit radius, tapered to a point at the bottom.
- Line weight: 1.5 px at 24×24 (scales linearly).
- Inner detail: a small rectangle (the "window") centered at roughly 35% from the top, 40% width, 20% height. The window is **open** (filled with the background color) — suggesting transparency, not a solid shield.
- No gradients, no shadows, no effects.

### 3.2 Wordmark

- Set in **Inter**, weight 600 (semibold), tracking -0.01em.
- Aligned: wordmark's x-height baseline aligns with the vertical center of the shield mark.
- Spacing: 1/2 the shield's width between mark and wordmark.
- Color: same as the mark (never split in color).

## 4. Logo variants

Seven official variants — any brand surface uses one of these, not a derivative.

### 4.1 Primary horizontal (default)

Mark + wordmark, side by side, on light background. Use for header/nav, most applications.

```
 ╭──╮
 │╴╵│  Sentinel
 ╰──╯
```

### 4.2 Primary horizontal — dark mode

Same shape, inverted for dark backgrounds. Uses `neutral.surface` (dark) equivalents.

### 4.3 Stacked

Mark on top, wordmark below. Use when horizontal space is constrained (e.g., mobile nav condensed, app icon overlays with text).

```
 ╭──╮
 │╴╵│
 ╰──╯
Sentinel
```

### 4.4 Icon only — outlined

Just the shield-window in outline form. Use for favicons (≥ 32×32), UI navigation icons, helper tray icon.

### 4.5 Icon only — solid

Just the shield, no window cutout, as a single filled shape. Use for favicons at small sizes (< 32×32) and app icons (macOS .icns, Windows .ico) where fine linework would disappear.

### 4.6 Monochrome — black

Black version of the primary horizontal logo for print, single-color contexts.

### 4.7 Monochrome — white (knockout)

White version for dark photographic backgrounds.

## 5. Logo SVG

### 5.1 Primary mark (icon only, outlined)

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
  <title>Sentinel</title>
  <!-- Shield outline: top flat, rounded shoulders, tapered point -->
  <path
    d="M4 3
       L20 3
       Q20 3 20 5
       L20 13
       Q20 18 12 21
       Q4 18 4 13
       L4 5
       Q4 3 4 3 Z"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linejoin="round"
    stroke-linecap="round"
  />
  <!-- Inner "window" -->
  <rect x="9" y="8.5" width="6" height="4" rx="0.5"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linejoin="round"
  />
</svg>
```

### 5.2 Primary horizontal logo

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 28" width="140" height="28" aria-label="Sentinel">
  <!-- Mark -->
  <g transform="translate(2,2)">
    <path
      d="M4 3 L20 3 Q20 3 20 5 L20 13 Q20 18 12 21 Q4 18 4 13 L4 5 Q4 3 4 3 Z"
      fill="none" stroke="currentColor" stroke-width="1.5"
      stroke-linejoin="round" stroke-linecap="round"
    />
    <rect x="9" y="8.5" width="6" height="4" rx="0.5"
      fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"
    />
  </g>
  <!-- Wordmark -->
  <text x="36" y="20"
    font-family="Inter, system-ui, -apple-system, sans-serif"
    font-size="18"
    font-weight="600"
    letter-spacing="-0.18"
    fill="currentColor"
  >Sentinel</text>
</svg>
```

`currentColor` is used throughout so the logo inherits text color — no need for separate dark-mode SVGs.

Store these as:

- `packages/ui/src/logo/Mark.svg` — icon only.
- `packages/ui/src/logo/LogoHorizontal.svg` — primary horizontal.
- `packages/ui/src/logo/LogoStacked.svg` — stacked.
- Also export React components: `<Logo variant="horizontal" />` etc.

## 6. Clear space and minimum size

**Clear space.** Around the logo, reserve whitespace equal to the height of the mark on all four sides. Nothing else lives inside that area.

**Minimum sizes.**

- Mark (icon only, outlined): 24 px minimum.
- Mark (icon only, solid): 16 px minimum.
- Primary horizontal logo: 100 px wide minimum.
- Stacked logo: 64 px wide minimum.

## 7. Do's and don'ts

**Do:**

- Use the SVG assets from `packages/ui/src/logo/`.
- Let the logo inherit text color via `currentColor`.
- Leave the specified clear space.

**Don't:**

- Stretch or skew the logo.
- Recolor the logo outside the approved palette.
- Add drop shadows, bevels, gradients, strokes, or outlines.
- Place the logo on a busy photographic background; use an overlay or solid surface.
- Use the old mark next to the new wordmark or vice versa.
- Rotate the logo.
- Separate the mark from the wordmark in the primary horizontal variant.

## 8. Color palette

### 8.1 Neutrals

Light mode:

| Token         | Value     | Usage                          |
| ------------- | --------- | ------------------------------ |
| `neutral.900` | `#0F1419` | Primary text, logo on light bg |
| `neutral.700` | `#3D4652` | Headings, emphasis             |
| `neutral.500` | `#5A6470` | Body text                      |
| `neutral.400` | `#8995A0` | Muted text, metadata           |
| `neutral.300` | `#C8D0D8` | Strong borders                 |
| `neutral.200` | `#E1E6EB` | Borders                        |
| `neutral.100` | `#F1F4F6` | Surface alt                    |
| `neutral.50`  | `#F8FAFB` | Background                     |
| `neutral.0`   | `#FFFFFF` | Surface                        |

Dark mode:

| Token         | Value     |
| ------------- | --------- |
| `neutral.900` | `#F3F6F8` |
| `neutral.700` | `#D0D6DC` |
| `neutral.500` | `#8B95A1` |
| `neutral.400` | `#6A7280` |
| `neutral.300` | `#3B444C` |
| `neutral.200` | `#272D33` |
| `neutral.100` | `#1A1F24` |
| `neutral.50`  | `#14181C` |
| `neutral.0`   | `#0A0D10` |

### 8.2 Accent

Single accent color. Used sparingly (primary buttons, focused elements, active nav, logo in color applications).

| Token        | Value               |
| ------------ | ------------------- |
| `accent.50`  | `#EBF0FF`           |
| `accent.500` | `#3B62FF` (primary) |
| `accent.600` | `#2E4ED8`           |
| `accent.700` | `#223BA7`           |

The accent is a cool-blue — trustworthy, technical, not a warning color. Explicitly avoids the proctoring-tool "surveillance red" palette.

### 8.3 Status

Used only in product UI (not in branding). Desaturated to reduce fatigue.

| Token             | Light     | Dark      |
| ----------------- | --------- | --------- |
| `status.clean`    | `#159A6B` | `#3BBB89` |
| `status.flag`     | `#C27B0A` | `#E3A13C` |
| `status.alert`    | `#C94C1E` | `#E66E46` |
| `status.critical` | `#B0241F` | `#D94A44` |

## 9. Typography

### 9.1 Families

- **Sans (default):** Inter (variable weight, 100–900). Fallback stack: `system-ui, -apple-system, Segoe UI, Roboto, sans-serif`.
- **Monospace:** JetBrains Mono (variable). Fallback: `ui-monospace, SFMono-Regular, Menlo, monospace`.

Why Inter: open-source, variable-width, extensively tested in product UIs, great legibility at small sizes, has technical weights (tabular figures, slashed zero) via OpenType features.

Why JetBrains Mono: high-contrast, ligatures optional, readable at small sizes for JSON evidence dumps.

No third typeface. No serifs. No display faces.

### 9.2 Scale

Re-stated here from [`design.md`](design.md) for branding reference:

| Role        | Size  | Line  | Weight | Applied                                      |
| ----------- | ----- | ----- | ------ | -------------------------------------------- |
| Display     | 48/56 | 56/64 | 600    | Marketing hero                               |
| H1          | 32/40 | 40/48 | 600    | Marketing page titles, dashboard page titles |
| H2          | 24/32 | 32/40 | 600    | Section headings                             |
| H3          | 20/28 | 28/36 | 600    | Card titles                                  |
| Body        | 14/16 | 22/24 | 400    | Default                                      |
| Body-strong | 14/16 | 22/24 | 500    | Emphasis                                     |
| Caption     | 12    | 18    | 400    | Timestamps, meta                             |
| Mono        | 13    | 20    | 400    | Evidence, IDs                                |

"14/16" means 14 px default, 16 px on larger viewports.

### 9.3 OpenType features

Enabled globally:

- `cv11` (alternate a)
- `ss01` (single-story g)
- `tnum` (tabular figures — always for counters, scores, IDs)

## 10. Voice and tone

### 10.1 Sentinel sounds like

- _Meticulous, transparent, understated, technical, trustworthy._

### 10.2 Sentinel does not sound like

- _Aggressive, urgent, slick, cheerful, gamified._

### 10.3 Word choices

Do NOT use in candidate-facing or marketing copy:

| Avoid                    | Prefer                           |
| ------------------------ | -------------------------------- |
| catch, catch cheaters    | detect, review, check            |
| suspicious               | flagged for review               |
| cheating, fraud          | third-party assistance (neutral) |
| passed, cleared          | no concerns detected             |
| dispute, contest         | appeal                           |
| enforce, police, monitor | check                            |

### 10.4 Sentences

- One idea per sentence.
- Subject–verb–object.
- Numbers and nouns carry the claim; adjectives are rarely the hero.
- Headlines are declarative, not imperative.

### 10.5 Example copy

**Hero (marketing):**

> Integrity checks for remote technical interviews. Transparent to the candidate. Useful to the reviewer.

**Subhead:**

> Sentinel runs during scheduled interviews and emits signals when it sees third-party AI-assistance tools. Humans make the call.

**Feature card (structural detection):**

> We read window and audio-session metadata, not contents. That's how we can detect purpose-built overlays that evade screen-capture.

**Post-session email to interviewer:**

> Interview with Alex Rivera complete. No concerns flagged.

**Post-session email to candidate:**

> Your session with Example Corp is complete. Nothing was recorded. Here's your report.

## 11. Applications

### 11.1 Website header

```
 ┌───────────────────────────────────────────────────────────────┐
 │  ╭──╮ Sentinel              How it works   Security   Pricing │
 │  │╴╵│                                              [Sign in]  │
 │  ╰──╯                                                         │
 └───────────────────────────────────────────────────────────────┘
```

### 11.2 Dashboard top bar

```
 ┌──────────────────────────────────────────────────────────────────┐
 │  ╭──╮ Sentinel · Example Corp       ⌕ search    🔔    👤 You ▾  │
 │  │╴╵│                                                            │
 │  ╰──╯                                                            │
 └──────────────────────────────────────────────────────────────────┘
```

### 11.3 Email header

```
   ╭──╮  Sentinel
   │╴╵│
   ╰──╯
```

Centered, 32 px mark, 20 px wordmark, against neutral.0 background.

### 11.4 Helper tray icon

Icon-only outlined shield mark at 16×16 in the macOS menu bar / Windows systray. Matches system tray icon guidelines (monochrome; respects light/dark menu bar).

### 11.5 Installer icon

Solid variant, 512×512, used in macOS `.pkg` installer and Windows `.msi`.

### 11.6 Favicon

32×32 solid variant, dark mark on white or transparent.

### 11.7 Social / OpenGraph card

Hero-sized (1200×630) image:

- Dark `neutral.50` background.
- Large centered mark (120 px).
- Below: wordmark.
- Below the wordmark, a single short sentence ("Integrity checks for remote technical interviews.").
- No gradients, no photos.

### 11.8 Voice in product UI

From the wireframes in [`wireframes.md`](wireframes.md):

- Status pill: `●  Sentinel active` — neutral; no exclamation.
- Flag message: `⚠  Signal flagged  ·  more` — single ⚠; no "warning!" or "attention!".
- Session end (clean): `Session complete · No concerns flagged`.
- Session end (flagged): `Session complete · 2 signals flagged for review`.
