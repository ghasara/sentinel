# Website Design

Public marketing site at `sentinel.example`. Separate from the dashboard (`app.sentinel.example`).

Companions: [`brand.md`](brand.md) (logo, color, typography, voice), [`design.md`](design.md) (component library, interaction patterns).

---

## Table of contents

1. Goals
2. Sitemap
3. Navigation
4. Home page
5. How it works
6. Security
7. Pricing
8. Comparisons
9. Docs landing
10. Blog
11. Company (About, Contact, Legal)
12. Candidate install page (`/install/[token]`)
13. Candidate report page (`/report/[hmac]`)
14. Shared patterns
15. SEO
16. Analytics
17. Tech notes

---

## 1. Goals

The site does three things:

1. **Convert a qualified visitor into a sign-up.** Primary CTA: "Book a demo" or "Start trial."
2. **Establish trust.** Open detection logic, published security posture, candidate-respecting tone.
3. **Serve as the candidate touchpoint.** The install page and report page live here — these are the highest-stakes surfaces for candidate experience.

Not goals: maximum traffic, feature-list-ism, competitor-bashing.

## 2. Sitemap

```
/                                 Home
/how-it-works
/security
/pricing
/compare
  /compare/sherlock
  /compare/traditional-proctoring
/docs                             Docs landing (links into /docs tree)
  /docs/getting-started
  /docs/for-candidates
  /docs/privacy-faq
  /docs/detection-logic           Auto-synced from repo /docs
  /docs/api                       Auto-synced from repo /docs/technical.md
/blog
  /blog/[slug]
/about
/contact
/legal
  /legal/privacy
  /legal/terms
  /legal/subprocessors
  /legal/dpa
/install/[token]                  Candidate install (unauth, tokened URL)
/report/[hmac]                    Candidate post-session report
/status                           Status page (linked to customer-facing)
```

## 3. Navigation

### 3.1 Top nav (persistent)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  [Sentinel logo]            How it works   Security   Pricing   Docs   Blog │
│                                                              [Sign in] [Demo]│
└─────────────────────────────────────────────────────────────────────────────┘
```

Sticky on scroll, compact after 80 px. Mobile: collapses to hamburger.

### 3.2 Footer

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  [Sentinel logo]                                                            │
│                                                                             │
│  Product          Resources         Company          Legal                  │
│  How it works     Docs              About            Privacy                │
│  Security         Blog              Careers          Terms                  │
│  Pricing          Changelog         Contact          Subprocessors          │
│  Compare          Status            DPIA             DPA                    │
│                                                                             │
│  ────────────────────────────────────────────────────────────────           │
│  © 2026 Sentinel Inc.           @sentinel on GitHub · Security advisories   │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 4. Home page

### 4.1 Above the fold

```
┌───────────────────────────────────────────────────────────────────────────┐
│                                                                           │
│   [Sentinel logo]                              How it works  Security  …  │
│                                                                           │
├───────────────────────────────────────────────────────────────────────────┤
│                                                                           │
│           Integrity checks for remote technical interviews.               │
│                                                                           │
│           Transparent to the candidate. Useful to the reviewer.           │
│                                                                           │
│                                                                           │
│           [ Book a demo ]   [ Read the detection logic ]                  │
│                                                                           │
│                                                                           │
│           ▸ Works with Google Meet, Microsoft Teams, Zoom                 │
│                                                                           │
└───────────────────────────────────────────────────────────────────────────┘
```

Visual: minimal. No stock photo of "person in a video interview." Space and typography do the work.

### 4.2 Problem statement

One section explaining what the product is for, in plain language:

> **Remote interviews have a new integrity problem.** Purpose-built AI-assistance tools run invisibly during video calls, rendering themselves black in screen-sharing software. The interviewer sees nothing unusual. Behavioral-detection tools catch what the candidate _says_, but not what their machine is _running_.
>
> **Sentinel reads machine state, not content.** Window-protection flags, audio-capture sessions, process signatures. The structural signals that purpose-built overlays leave behind.

### 4.3 How it works (summary — 3 cards)

```
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ 1. Calendar     │  │ 2. Helper runs  │  │ 3. You review   │
│                 │  │                 │  │                 │
│ Interviewer     │  │ The candidate   │  │ Flagged sessions│
│ books Meet.     │  │ installs a      │  │ surface in your │
│ Sentinel sees   │  │ signed helper   │  │ dashboard with  │
│ the event.      │  │ that runs only  │  │ evidence. You   │
│ Candidate gets  │  │ during the      │  │ decide. Never   │
│ install link.   │  │ scheduled call. │  │ automated.      │
│                 │  │                 │  │                 │
│ [Read more →]   │  │ [Read more →]   │  │ [Read more →]   │
└─────────────────┘  └─────────────────┘  └─────────────────┘
```

### 4.4 What makes Sentinel different

Two-column comparison (without naming competitors aggressively):

**Behavioral-only tools** see the call. They infer from timing, stylometry, gaze. They cannot see purpose-built overlays that render black on screen-share.

**Sentinel** sees the machine. OS-level signals — the structural fingerprints purpose-built tools can't hide. Combined with behavioral scoring, not replacing it.

### 4.5 Openness band

```
┌─────────────────────────────────────────────────────────────────────────┐
│                                                                         │
│   Our detection logic is public. So is our signal schema and scoring.   │
│                                                                         │
│   [ github.com/sentinel/helper ]   [ Detection signals doc ]            │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.6 Candidate respect band

```
What we check                    What we don't
─ Window flags                   ─ Camera or microphone
─ Audio session metadata         ─ Screen contents
─ Running process signatures     ─ Keystrokes or files
─ Known tool fingerprints        ─ Anything outside the session
```

### 4.7 Closing CTA

```
Ready to see Sentinel on a real interview?

[ Book a demo ]       [ See docs ]
```

## 5. How it works

`/how-it-works` — single long-form page, scrollable with section nav on the side.

Sections:

1. **The problem** — what behavioral-only proctoring misses.
2. **The approach** — OS-level signals, signature-based detection, rule-based scoring.
3. **What a session looks like** — timeline walkthrough from calendar event to post-session report.
4. **Signals we detect** — condensed list with links to the full detection-signals.md.
5. **How we stay honest** — reproducible builds, signed manifests, appeal mechanism, human-in-the-loop.
6. **How we deploy** — calendar-linked, no interview platform required.

Length: ~1500 words. Heavy on diagrams (re-using ASCII from `architecture.md` and `system-description.md`, styled).

## 6. Security

`/security` — dedicated page for buyers' security reviews.

Sections:

1. **Posture summary** — SOC 2 target, GDPR, CCPA, data residency.
2. **What we collect and what we don't** — copied from the "candidate respect band" but in prose.
3. **How the helper works** — scope-locked, on-demand, open source, reproducible builds, metadata only.
4. **Key management** — HSM, manifest signing, transparency log.
5. **Data handling** — encryption at rest, in transit, retention policy, region support.
6. **Vulnerability disclosure** — security@sentinel.example, PGP key, scope.
7. **Bug bounty** — (once live; during prelaunch, "planned for Q3").

Links off to the public `docs/security.md`.

## 7. Pricing

`/pricing`. Three tiers visually, with compare-table below.

| Starter        | Team            | Enterprise                                                      |
| -------------- | --------------- | --------------------------------------------------------------- |
| $X / mo        | $Y / mo + usage | Custom                                                          |
| 20 sessions/mo | 500 sessions/mo | Unlimited                                                       |
| Dashboard      | Dashboard + API | Dashboard + API + SSO + SAML + dedicated support + SOC 2 report |
| Email support  | Email support   | Dedicated CSM                                                   |
| [Start trial]  | [Start trial]   | [Contact sales]                                                 |

Below: full feature comparison table.

Below that: FAQ — "What counts as a session?", "Do I need a credit card to trial?", "Can I self-host the helper?", etc.

Pricing numbers are placeholders — finalized in Phase 12.

## 8. Comparisons

`/compare`. Fair comparisons with specific positioning.

`/compare/sherlock`: honest comparison. Sherlock's behavioral-detection vs. our structural detection. Call out what each catches. Not bashing — positioning as complementary for high-stakes roles.

`/compare/traditional-proctoring`: vs. Proctorio/HonorLock/etc. (the academic-testing lineage). Different threat model, different product, but worth contrast.

## 9. Docs landing

`/docs`. Not a full docs system — just a curated entry with links to:

- Getting started (customer)
- Getting started (candidate)
- Privacy FAQ
- Detection logic (public — synced from `/docs/detection-signals.md` in the repo)
- API reference (synced from `/docs/technical.md`)
- Changelog
- Security advisories

Use `next-mdx-remote` or similar to render markdown from the repo at build time.

## 10. Blog

`/blog` and `/blog/[slug]`. MDX-based. Categories:

- **Detection engineering** — "How we detect X," "The window-sharing APIs and what they mean"
- **Threat landscape** — "State of interview-cheating tools Q2 2026"
- **Product updates** — feature releases
- **Field notes** — "Lessons from 100 flagged sessions"
- **Engineering** — "Why Rust for our helper," "Our reproducible build pipeline"

Cadence: 1 post / 2 weeks initially. Each post ≤ 1500 words with one illustrative diagram.

## 11. Company

`/about`: who we are, mission, team. Short.

`/contact`:

- Contact form → Postmark / Resend → support@sentinel.example
- security@sentinel.example highlighted
- press@sentinel.example

`/legal/*`: privacy policy, terms, subprocessors list, DPA template download.

## 12. Candidate install page — `/install/[token]`

This is the highest-stakes page on the site. Full wireframe in [`wireframes.md`](wireframes.md) §1.

Key elements:

- Interview details (company, time, interviewer name).
- Disclosure panel (scroll-gated).
- OS / browser detection.
- Two-step install flow: helper first, then verify.
- Permission grants explained in plain language.
- Decline option with note field.
- Verification details (SHA256, Rekor link, publisher).
- Support contact.

Copy tone: candidate-first, never accusatory. See [`brand.md`](brand.md) §10.

## 13. Candidate report page — `/report/[hmac]`

HMAC-authenticated URL emailed to candidate post-session. 30-day validity.

Full wireframe in [`wireframes.md`](wireframes.md) §6.

Key elements:

- Session details.
- Signals with plain-English explanations.
- Appeal button per signal.
- Full raw report download (JSON).
- GDPR / CCPA data-subject actions.

## 14. Shared patterns

### 14.1 Hero sections

Short. Two lines of text max in the hero itself. Primary CTA, optional secondary CTA. No illustration or stock image — whitespace.

### 14.2 Feature cards

Three-up or four-up. Each card:

- One-word heading (or 2-3 words).
- ~30 words of body copy.
- Optional inline icon (our icon set).
- Optional "Read more →" link.

No long lists of checkmarks.

### 14.3 Comparison tables

Used on `/pricing` and `/compare/*`. Style: zebra striping, sticky header, concrete values (no "✓" by itself).

### 14.4 Code snippets / evidence examples

Sparingly. When used, JetBrains Mono, 13 px, `neutral.100` background, 8 px radius, inline copy button.

### 14.5 CTAs

Primary button uses the accent color. One primary CTA per section maximum. Never "Get Started!!!" — the copy on CTAs is declarative: "Book a demo", "See the docs", "Read the schema".

## 15. SEO

### 15.1 Metadata

Per-page OpenGraph and Twitter card metadata. Dynamic per blog post. All pages have:

- `<title>` — unique
- `<meta description>` — ~155 chars
- `og:title`, `og:description`, `og:image` — 1200×630
- Canonical URL

### 15.2 Target keywords

Not keyword-stuffing, but SEO-targeted:

- "detect AI assistance in interviews"
- "interview integrity tool"
- "remote interview cheating detection"
- "overlay detection in proctoring"
- "screen-share evading AI tools"
- Named competitor tools (one blog post each, like Sherlock does)

### 15.3 Technical

- Sitemap auto-generated at `/sitemap.xml`.
- robots.txt permissive except `/install/*` and `/report/*`.
- Lighthouse performance ≥ 90.

## 16. Analytics

Privacy-friendly only:

- **Plausible** or **Umami** (self-hosted on Fly.io) — no cookies, no PII.
- Page views, referrers, UTM tags.
- No session recording, no heat maps, no third-party advertising pixels.
- No GA unless a specific campaign requires it.

Customer-facing pages that depend on cookies (dashboard) have a separate cookie banner policy; the marketing site is cookie-free.

## 17. Tech notes

### 17.1 Stack

- Next.js 14 App Router.
- Tailwind CSS with design tokens from [`brand.md`](brand.md) + [`design.md`](design.md).
- shadcn/ui for rich components (accordion, dialog, tabs).
- MDX for blog + docs syndication.
- `next-seo` for metadata.
- Deployed on Vercel.

### 17.2 Shared packages

- `packages/ui/` — React component library shared with dashboard.
- Design tokens in `packages/ui/src/tokens/`.

### 17.3 Content

Content lives in:

- `apps/marketing/content/pages/*.mdx` — long-form pages.
- `apps/marketing/content/blog/*.mdx` — blog posts.
- `apps/marketing/content/compare/*.mdx` — comparisons.

`/docs` content is synced from the repo's `docs/` directory at build time — a build script converts `.md` to `.mdx` and emits metadata.

### 17.4 Forms

Contact form → Next.js API route → Resend transactional email to `support@`.

Newsletter (if we add one) → ConvertKit or similar.

Book-a-demo → Calendly embed or Savvycal.

### 17.5 Accessibility

- Contrast: all text WCAG AA.
- Keyboard: fully navigable.
- Focus rings: always visible.
- Skip-to-content link.
- No autoplay.
- axe-core in CI; zero violations on every page.

### 17.6 Performance

- Static where possible.
- ISR for blog.
- Image optimization via Next.js `<Image>`.
- Font loading: preload Inter + JetBrains Mono; swap behavior.
- Target: LCP < 2s on 3G Fast.
