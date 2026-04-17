# ADR-019 — Helper tray / menubar toolkit: Tauri

**Status:** Accepted
**Date:** 2026-04-17
**Supersedes:** the "deferred" disposition in `docs/architecture.md` §10 ADR-019.

## Context

The helper ships with a minimal menubar (macOS) / system tray (Windows) UI. Its job is tiny and strictly scoped by the product principles:

- Show idle state when no session is active.
- Show active-session state (session id, elapsed time, signal-count summary).
- Provide a "Stop session" control.
- Surface integrity / update notifications via the extension bridge.
- Open the candidate report in the default browser.

It does **not** render live signal detail, timelines, evidence blobs, or anything that would require a heavy UI framework. The UI is a status surface, not an app.

Candidate toolkits considered:

- **Tauri** — Rust core, WebView-rendered UI written in TS/HTML/CSS, single-binary per target. Good macOS/Windows tray support. Integrates with the rest of our TypeScript design system (we can share a few tokens with `packages/ui/` without rebuilding them in Rust). Widespread adoption; active maintenance. Cost: bundles a WebView (tied to OS-provided WebKit/WebView2), which adds some runtime surface and platform quirks. Binary size is small because the WebView is system-provided.
- **egui** — pure-Rust immediate-mode GUI. Tiny binaries, no WebView, no HTML. Cost: we'd rebuild tokens/components from scratch; immediate-mode style doesn't match our existing design system; fewer out-of-the-box tray/menubar behaviors.
- **Native AppKit / Win32 directly** — smallest possible footprint, zero dependencies beyond OS APIs. Cost: we'd write and maintain two disjoint UI codebases.

## Decision

**Use Tauri** for the helper's tray/menubar UI.

Phase 0 commits only the decision; no Tauri crate is added to `apps/helper/Cargo.toml` yet. The tray binding is a Phase 3 deliverable per `docs/development-plan.md` Phase 3 scope. At that point we wire `tauri` + `tauri-build` into the helper crate and scope the WebView to a single pinned internal HTML bundle.

## Consequences

**Positive:**

- One UI toolkit shared between the helper tray and any future desktop surfaces.
- We can reuse design tokens from `packages/ui/` (colors, spacing, typography) in the tray HTML — brand consistency at minimal cost.
- Tauri's signing and packaging story for macOS `.pkg` + Windows `.msi` integrates with the release pipeline we need for Phase 3 anyway.
- Tray UI work can be done by a frontend engineer without deep Rust knowledge; Rust-side commands are narrow.

**Negative:**

- WebView brings a slightly larger attack surface than pure-Rust immediate-mode. Mitigated by:
  - Bundled UI is a single pinned HTML file; CSP disallows remote scripts.
  - No `dangerousDisableAssetCspModification` or equivalent.
  - No `http`/`shell` allowlist in `tauri.conf.json` beyond opening the candidate report URL.
- Binary size ceiling (5 MB) is tighter with Tauri than with a headless CLI; we'll verify during the Phase 3 prototype. **Fallback:** if Tauri pushes us over 5 MB even after compression, switch to `egui`. This ADR is accepted with that explicit fallback.

**Follow-ups (Phase 3):**

- Add `tauri` to `apps/helper/Cargo.toml` and scaffold `apps/helper/tauri.conf.json`.
- Lock CSP to `default-src 'self'; script-src 'self'`.
- Measure signed + notarized binary size on both platforms before accepting the tray implementation; if > 5 MB, escalate back to this ADR and revisit egui.
- Document the tray UI bundle build step in `apps/helper/README.md`.
