# Sentinel Helper

The candidate-installed native binary. Rust, statically linked, ≤ 5 MB per OS target.

**Status:** Phase 0 scaffold. First collector (`protected_window` on macOS) ships in Phase 3.

## Dev

```bash
cd apps/helper
cargo build                          # debug build
cargo build --release                # release build (optimized for size)
cargo fmt
cargo clippy -- -D warnings
cargo test
```

## Cross-compilation

Once cross-compilation is set up (Phase 3), release artifacts are built in CI via a locked-down runner with HSM signing.

## Security invariants

Enforced by CI; failing any of these is a build failure:

1. Binary does not link any screen-content-reading symbol (`PrintWindow`, `BitBlt`, `CGWindowListCreateImage`, `AXObserver`). A `nm`/`dumpbin` check runs on the release binary.
2. All network egress is to a compile-time-pinned Sentinel API host.
3. Reproducible build: two clean checkouts on different machines produce the same SHA256.
4. Helper's own signature is verified on launch.

## Docs

- Collector specs: [../../docs/detection-signals.md](../../docs/detection-signals.md)
- Architecture: [../../docs/architecture.md](../../docs/architecture.md) §4.1
- Technical reference: [../../docs/technical.md](../../docs/technical.md)
- Security: [../../docs/security.md](../../docs/security.md) §11
