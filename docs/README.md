# Documentation Index

Sentinel documentation. Read in the order that fits your role.

## If you're new to the project

1. [`../README.md`](../README.md) — 5-minute overview.
2. [`product-design.md`](product-design.md) — full product design. **Start here.**
3. [`architecture.md`](architecture.md) — Supabase-backed system architecture.
4. [`development-plan.md`](development-plan.md) — phased build roadmap.
5. [`system-description.md`](system-description.md) — narrative of an interview through the system.

## If you're building a specific component

| Component               | Primary docs                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Supabase Edge Functions | [`technical.md`](technical.md), [`security.md`](security.md), [`workflows.md`](workflows.md)                                           |
| Dashboard (Next.js)     | [`design.md`](design.md), [`wireframes.md`](wireframes.md), [`technical.md`](technical.md), [`functional-spec.md`](functional-spec.md) |
| Marketing site          | [`website-design.md`](website-design.md), [`brand.md`](brand.md)                                                                       |
| Native helper           | [`detection-signals.md`](detection-signals.md), [`technical.md`](technical.md), [`security.md`](security.md)                           |
| Manifest worker         | [`technical.md`](technical.md) §10, [`security.md`](security.md)                                                                       |
| Stylometric service     | [`detection-signals.md`](detection-signals.md) §5.2, [`technical.md`](technical.md)                                                    |
| Infrastructure          | [`deployment.md`](deployment.md), [`security.md`](security.md)                                                                         |
| Product / UX            | [`design.md`](design.md), [`wireframes.md`](wireframes.md), [`workflows.md`](workflows.md), [`brand.md`](brand.md)                     |
| Extension (Phase 2)     | [`extension-design.md`](extension-design.md)                                                                                           |

## Full index

### Strategy & product

- [`product-design.md`](product-design.md) — product design, business model, roadmap
- [`development-plan.md`](development-plan.md) — 12-phase build roadmap with acceptance criteria
- [`functional-spec.md`](functional-spec.md) — feature-by-feature specs with acceptance criteria

### System design

- [`architecture.md`](architecture.md) — Supabase-backed architecture, ADRs
- [`system-description.md`](system-description.md) — narrative walkthrough
- [`technical.md`](technical.md) — Supabase schema, RLS, Edge Function APIs, helper protocol
- [`workflows.md`](workflows.md) — user/admin/system flows, state machines

### Detection domain

- [`threat-analysis.md`](threat-analysis.md) — analytical case study of the threat being detected
- [`detection-signals.md`](detection-signals.md) — per-signal detection logic with pseudocode

### Operational

- [`security.md`](security.md) — threat model for Sentinel, Supabase RLS, key management, compliance
- [`deployment.md`](deployment.md) — Supabase + Vercel + Fly.io deployment, CI/CD, runbooks

### Design

- [`brand.md`](brand.md) — logo, colors, typography, brand guidelines
- [`design.md`](design.md) — design system, components, accessibility
- [`website-design.md`](website-design.md) — marketing site sitemap, page-level content, SEO
- [`wireframes.md`](wireframes.md) — text wireframes of all screens

### Future

- [`extension-design.md`](extension-design.md) — Phase 2 browser extension (tab-linked delivery)

## Conventions

- **Line references**: `path:line` (e.g., `apps/helper/src/main.rs:42`).
- **Placeholders** in angle brackets: `<org_id>`, `<session_id>`.
- **"Helper"** = native Rust binary. **"Dashboard"** = Next.js app. **"Marketing site"** = Next.js public site.
- **"Signal"** = one detection observation. **"Session"** = one interview.

## Status

All docs written for the current pivot (Option B + Supabase). Implementation has not started.
