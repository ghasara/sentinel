# ADR-002 — Helper in Rust

**Status:** Accepted
**Date:** 2026-04-17

## Context

The Sentinel helper is the candidate-installed native binary that collects OS-level signals during authenticated interview sessions. It is security-critical and runs in an adversarial context (candidate machines, possibly with attacker-controlled software running alongside). Product constraints from `docs/product-design.md` §6.1:

- Single statically-linked executable. No external runtime dependencies.
- Total binary size ≤ 5 MB per platform.
- Reproducible builds from pinned toolchain + pinned dependencies.
- Code-signed per platform (macOS Developer ID + notarization; Windows Authenticode).
- Open source. Candidates can audit it.
- No kernel driver. User-mode only.
- Cross-platform: macOS + Windows at launch; Linux best-effort.

We evaluated Rust, C++, and Go.

- **C++**: produces small native binaries and has full OS API access, but the toolchain is heavier to set up reproducibly across contributors, and memory safety is on the author. For a security-critical binary that touches OS APIs and parses network responses, this is a footgun.
- **Go**: ergonomic and cross-compiles well, but produces noticeably larger binaries (~8-15 MB baseline even with `-ldflags="-s -w"`) and the GC runtime is not ideal for a tiny tray-scoped process. FFI to `user32` / `CoreFoundation` is workable via cgo but brittle.
- **Rust**: memory-safe by construction, produces small static binaries (< 5 MB with `opt-level = "z"` + LTO), has first-class bindings for Windows (`windows` crate) and macOS (`core-foundation`, `core-graphics`), and reproducible builds are well-established. Smaller hiring pool than TS/Go but acceptable for a specialist helper role.

## Decision

Write the helper in Rust. Pin the toolchain via `rust-toolchain.toml` (currently 1.76.0). Release profile tuned for size: `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `strip = true`, `panic = "abort"` (already set in `apps/helper/Cargo.toml`).

Tray/menubar toolkit choice lives in ADR-019; does not change this ADR.

## Consequences

**Positive:**

- Memory safety reduces a whole class of exploit surface in a binary that parses signed manifests and untrusted local-system data.
- Ecosystem for reproducible builds is mature (`cargo`, deterministic linking, `cargo-auditable`).
- Static binary meets the 5 MB budget with room to spare.
- First-class bindings for the platform APIs we need on both Windows and macOS.
- `cargo-audit` + `cargo-deny` give us good supply-chain hygiene.

**Negative:**

- Smaller hiring pool than TypeScript or Go.
- Longer compile times than Go — mitigated by `sccache` / CI caching.
- Slight learning curve for contributors new to async Rust (the signal emitter uses `tokio`).

**Follow-ups:**

- CI must enforce `cargo fmt --check` and `cargo clippy -- -D warnings` (already configured in `.github/workflows/ci.yml`).
- Reproducible-build verification (two independent builders producing identical SHA256) is a Phase 3 acceptance criterion.
- CI must grep the compiled helper binary for forbidden screen-content symbols (`PrintWindow`, `BitBlt`, `CGWindowListCreateImage`, `AXObserver`) per product principle #1 — added in Phase 3 when the first collector ships.
