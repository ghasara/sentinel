//! Signal emission: canonicalize → ed25519-sign → POST.
//!
//! Phase 3: synchronous per-tick upload; no batching or persistent queue.
//! Phase 11: disk-backed queue for offline robustness (docs/product-design.md §7.3).

pub mod emitter;

pub use emitter::Emitter;
