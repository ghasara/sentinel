# Design System

Visual, interaction, and copy design for Sentinel. Complements [`wireframes.md`](wireframes.md) (specific screens) and [`functional-spec.md`](functional-spec.md) (what the features are).

---

## Table of contents

1. Design principles
2. Tone & copy guidelines
3. Color palette
4. Typography
5. Spacing and layout
6. Components (shared across dashboard, extension, install page)
7. Iconography
8. Interaction patterns
9. Accessibility
10. Dark mode
11. Responsive approach
12. Motion
13. Brand voice

---

## 1. Design principles

Ordered by priority — earlier principles override later ones when they conflict.

### P1. Calm over urgent

Sentinel is infrastructure, not a product the user is excited to use. Interfaces should feel settled. Avoid bright accents unless something genuinely warrants attention.

### P2. Legibility over density

The integrity reviewer is reading signal evidence — often under scrutiny, sometimes under time pressure. Text must be readable without squinting. Prefer whitespace over crowding.

### P3. Evidence over conclusion

The product surfaces signals and evidence; humans make conclusions. The UI must show _why_ a score exists, never just _what_ it is. Every score is clickable; every tier is explainable.

### P4. Candidate dignity

Candidates are people in a high-stakes situation. Their surfaces (install page, disclosure modal, appeal UI, candidate report) must not feel like surveillance. Use language that respects them. Never "detect" or "catch" in candidate-facing copy; use "check" or "review."

### P5. Explicit over implicit

No silent escalation. No badge-of-shame styling. No colored background that implies something before the user has seen the data. Status is a label, not a vibe.

### P6. Keyboard-first

The dashboard is a tool power users spend time in. Every major action has a keyboard shortcut. Tab order is deliberate.

## 2. Tone & copy guidelines

### Voice

- Plain. Never corporate. Never trying too hard.
- First-person plural in candidate copy: "We check your machine for..."; never in reviewer copy.
- Short sentences. One idea per sentence.
- Numbers over adjectives. "3 signals flagged" not "multiple signals flagged."

### Word choices

| Use                            | Avoid                           |
| ------------------------------ | ------------------------------- |
| "check" / "review" (candidate) | "detect" / "catch" / "scan"     |
| "signal" (internal)            | "evidence of cheating"          |
| "tier"                         | "alert level"                   |
| "session"                      | "interview session" (redundant) |
| "flagged for review"           | "suspicious" / "cheating"       |
| "appeal"                       | "dispute" / "contest"           |
| "no concerns detected"         | "passed" / "cleared"            |

### Error messages

Format: `<what went wrong>. <what to do next>.`

✓ "Your session token expired. Rejoin the interview link to continue."
✗ "Error: token validation failed (E-4017)."

Error codes are for support, not for users. They appear small, below the human-readable message.

### Empty states

Every empty state has:

1. What this is (one sentence).
2. What populates it (one sentence).
3. Optional: the most useful next action.

✓ "No flagged sessions yet. They'll appear here once an interview crosses the flag threshold. [Adjust thresholds]"
✗ "No data."

## 3. Color palette

Semantic color tokens. Never reference raw hex in components.

### Neutrals

| Token                   | Light mode | Dark mode |
| ----------------------- | ---------- | --------- |
| `neutral.bg`            | `#F8FAFB`  | `#0A0D10` |
| `neutral.surface`       | `#FFFFFF`  | `#14181C` |
| `neutral.surface-alt`   | `#F1F4F6`  | `#1A1F24` |
| `neutral.border`        | `#E1E6EB`  | `#272D33` |
| `neutral.border-strong` | `#C8D0D8`  | `#3B444C` |
| `neutral.text`          | `#0F1419`  | `#F3F6F8` |
| `neutral.text-muted`    | `#5A6470`  | `#8B95A1` |
| `neutral.text-subtle`   | `#8995A0`  | `#6A7280` |

### Accent (one accent only)

| Token        | Value     |
| ------------ | --------- |
| `accent.500` | `#3B62FF` |
| `accent.600` | `#2E4ED8` |
| `accent.100` | `#EBF0FF` |

Accent is used sparingly: primary buttons, focused elements, active nav.

### Semantic

| Token             | Meaning            | Value                      |
| ----------------- | ------------------ | -------------------------- |
| `status.clean`    | no concerns        | `#159A6B` (muted green)    |
| `status.flag`     | flagged            | `#C27B0A` (amber)          |
| `status.alert`    | alert tier         | `#C94C1E` (orange-red)     |
| `status.critical` | critical           | `#B0241F` (restrained red) |
| `status.neutral`  | inactive / unknown | `#6A7280`                  |

No bright saturated reds. Critical is still readable for hours without fatigue.

## 4. Typography

### Font families

- **Sans**: Inter (variable). Fallback: system-ui.
- **Mono**: JetBrains Mono (variable). Fallback: ui-monospace.

No serif. No script.

### Scale

| Token         | Size | Line height | Weight | Usage                     |
| ------------- | ---- | ----------- | ------ | ------------------------- |
| `display`     | 32px | 40px        | 600    | Page headings (dashboard) |
| `heading`     | 24px | 32px        | 600    | Section headings          |
| `title`       | 18px | 28px        | 600    | Card titles               |
| `body`        | 14px | 22px        | 400    | Default                   |
| `body-strong` | 14px | 22px        | 500    | Emphasis                  |
| `caption`     | 12px | 18px        | 400    | Timestamps, meta          |
| `micro`       | 11px | 16px        | 500    | Tags, labels              |
| `mono`        | 13px | 20px        | 400    | Code, evidence, IDs       |

Line length: max 72 characters for body text. Evidence JSON uses full width.

## 5. Spacing and layout

8px base unit. Spacing tokens: `space.0` (0), `space.1` (4), `space.2` (8), `space.3` (12), `space.4` (16), `space.5` (24), `space.6` (32), `space.7` (48), `space.8` (64).

### Container widths

- `container.sm` — 640px (disclosure, install page content).
- `container.md` — 960px (session detail body).
- `container.lg` — 1280px (dashboard default).
- Full-width: the session timeline view can exceed `container.lg`.

### Grid

Dashboard uses a 12-column grid with 16px gutters, max 1280px wide. Reviewer detail page uses a 2-column grid: timeline (8 columns) + metadata (4 columns).

## 6. Components

Every component has defined states: default, hover, focus, active, disabled, loading.

### 6.1 Button

Variants: `primary`, `secondary`, `ghost`, `danger`.

```
primary (default):   [ Action ]   accent background, white text
secondary:           [ Action ]   neutral surface, border, neutral text
ghost:               Action       no background, accent text on hover
danger:              [ Delete ]   critical background, white text
```

All buttons: 36px tall (standard), 28px (compact), 44px (prominent). Radius 6px. Focus ring: 2px accent offset 2px.

### 6.2 Input

Height 36px. Border 1px neutral.border. Focus: 2px accent ring. Error: border-strong status.critical + text-sm red message below.

### 6.3 Card

Rounded 8px. 1px neutral.border. 16px or 24px padding depending on density. No shadow by default; a subtle shadow on hover for clickable cards.

### 6.4 Badge / Tag

Small rounded-full label. Used for tiers, roles, statuses. Always includes text label — never rely on color alone.

```
[ clean ]       muted green bg, green text
[ flag ]        amber bg, amber text
[ alert ]       orange bg, orange text
[ critical ]    restrained red bg, red text
```

### 6.5 Timeline entry

```
┌────────────────────────────────────────────────────────────────┐
│ 13:42 ─┬─ 🔴 protected_window                             +80  │
│        │                                                        │
│        │   bundle_id: com.example.cheatingapp                   │
│        │   signer: Developer ID — (redacted)                    │
│        │                                                        │
│        │   [ View evidence ]   [ Mark as false positive ]       │
└────────────────────────────────────────────────────────────────┘
```

### 6.6 Score pill

```
┌──────────┐
│ ⚠ 145    │   tier color + number. Click expands to tier explanation.
└──────────┘
```

### 6.7 Modal

Centered, max 560px wide, 24px padding, 12px radius. Backdrop: `neutral.bg` at 72% opacity with 8px blur.

### 6.8 Table

Zebra striping at `neutral.surface-alt`. Row height 44px. Hover row: neutral.surface-alt. Sortable headers with subtle arrow.

### 6.9 Toast

Bottom-right, max 400px wide, 12px radius. Auto-dismiss on non-error at 5s. Error toasts require manual dismiss. Never more than 3 at once.

### 6.10 Evidence viewer

Collapsible JSON tree. Keys in `neutral.text-muted`. Values in `neutral.text`. Arrays and objects expandable. Long values (> 80 chars) truncate with expand affordance.

## 7. Iconography

- Line-based, 1.5px stroke.
- 16px, 20px, 24px standard sizes.
- No filled icons except for active navigation states.
- Source: Lucide icons.
- Platform icons (Chrome, macOS, Windows) use their brand-approved SVGs.

## 8. Interaction patterns

### 8.1 Hover

- Clickable items: subtle background change or underline.
- Non-clickable items: never change on hover.
- Tooltips: 200ms delay before appearing; dismiss on mouse leave or Esc.

### 8.2 Click / activate

- Single-click for most actions.
- Double-click only for de-emphasized features (expanding a row, opening evidence).
- Destructive actions require confirmation modal.

### 8.3 Loading

- Skeleton screens for lists (sessions, appeals).
- Spinner only for in-button loading ("Saving...").
- Never block the whole page for < 2s operations.

### 8.4 Confirmation

```
 Delete this integration?
 This cannot be undone. Active sessions using it will continue,
 but no new sessions can be created.

 [ Cancel ]  [ Delete integration ]
```

Confirmation button is `danger` variant. The destructive action is never the default (enter key maps to Cancel).

### 8.5 Keyboard shortcuts

Dashboard:

- `g s` — go to sessions
- `g a` — go to appeals
- `g m` — go to manifests
- `/` — focus search
- `j` / `k` — next / prev in lists
- `o` — open selected
- `r` — refresh
- `?` — show keyboard shortcuts

### 8.6 Forms

- Validate on blur, not on each keystroke.
- Show errors below the field.
- Disable submit while saving; show inline spinner.
- Never silently navigate away from a form with unsaved changes; prompt.

## 9. Accessibility

### 9.1 Target

WCAG 2.1 AA. Tested with axe-core in CI for the dashboard.

### 9.2 Contrast

All text meets WCAG AA. Status colors are tested against their paired surface colors.

### 9.3 Keyboard

- Every interactive element reachable via keyboard.
- Focus ring always visible on keyboard focus (never removed with `:focus { outline: none }`).
- Focus trap inside modals; Esc closes.
- Skip-to-content link at page top.

### 9.4 Screen reader

- Semantic HTML: `<main>`, `<nav>`, `<section>`, `<button>` not `<div>`.
- `aria-label` on icon-only buttons.
- `aria-live="polite"` for toasts.
- `aria-live="assertive"` only for urgent alerts.
- Landmarks on every page.

### 9.5 Motion

Respect `prefers-reduced-motion`. Disable non-essential animation when set.

### 9.6 Color

Never rely on color alone to convey meaning. Tier badges always include text. Status dots have text beside them.

### 9.7 Forms

- Every input has a visible label.
- Errors are associated with inputs via `aria-describedby`.
- Required fields marked visually and with `aria-required`.

## 10. Dark mode

Full dark mode. Toggle in user settings.

Color tokens (§3) define both modes. Components reference tokens, never hex values.

Dark mode considerations:

- Elevated surfaces get lighter, not darker (opposite of light mode).
- Borders are more subtle in dark mode.
- Status colors are desaturated slightly for dark mode to reduce eye strain.

## 11. Responsive approach

Dashboard is desktop-first. Designed for 1280×800 minimum.

- 1280px+ : full layout.
- 960-1280px : 2-column layouts collapse to 1-column details pages.
- < 960px : not supported for reviewer workflows; redirect to "mobile not supported" message with link to desktop version.

Candidate-facing surfaces (install page, candidate report) are responsive down to 375px.

Extension popup is fixed 360×480.

## 12. Motion

Philosophy: motion exists to signal causality, not decoration.

### 12.1 Durations

- `fast`: 150ms (hover, focus, small state changes).
- `base`: 250ms (modals, toasts, page transitions).
- `slow`: 400ms (data loading transitions).

### 12.2 Easing

- `ease-out` for entering elements.
- `ease-in` for exiting.
- `ease-in-out` for persistent transitions.

### 12.3 Disable

With `prefers-reduced-motion: reduce`, motion reduces to opacity changes only.

## 13. Brand voice

Adjectives that describe Sentinel: _meticulous, transparent, understated, technical, trustworthy_.

Adjectives that don't: _aggressive, urgent, slick, cheerful, gamified_.

### 13.1 In marketing

- Never use the word "catch" about a candidate.
- Never show a "caught cheating" testimonial.
- Frame value propositions around interviewer confidence and candidate fairness, not around retribution.

### 13.2 In product

- Label outcomes neutrally. "Signal flagged" not "concern raised" not "warning."
- Numbers are the hero; color and icon are secondary.
- Reviewer feedback text (e.g., appeal resolutions) is coached in the UI to avoid loaded language.

### 13.3 Example copy snippets

**Install page headline:**

> Sentinel runs during your interview to confirm no third-party AI tools are active. Here's what we check, and what we don't.

**Post-session for a clean candidate:**

> Your session completed with no concerns flagged. Nothing was recorded. [Download your report.]

**Post-session for a flagged candidate (same neutral tone):**

> Your session flagged 2 signals for review. The hiring team will consider them alongside your interview performance. [View full report.] [Start an appeal.]
