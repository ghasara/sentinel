//! Platform-specific signal collection.
//!
//! `collect_signals()` is the single entry point called by `main::run()`
//! every 2 seconds. Each OS module returns `Vec<Signal>` — already shaped
//! with ULID ids, ISO timestamps, and dedup keys.
//!
//! Phase 3: macOS `protected_window` only.
//! Phase 8: Windows parity and the rest of the signal kinds.
//!
//! See docs/detection-signals.md for the full signal spec.

use crate::protocol::Signal;

#[cfg(target_os = "macos")]
pub mod macos;

#[cfg(target_os = "windows")]
pub mod windows;

#[cfg(target_os = "linux")]
pub mod linux;

#[cfg(target_os = "macos")]
pub fn collect_signals() -> anyhow::Result<Vec<Signal>> {
    macos::collect()
}

#[cfg(target_os = "windows")]
pub fn collect_signals() -> anyhow::Result<Vec<Signal>> {
    windows::collect()
}

#[cfg(target_os = "linux")]
pub fn collect_signals() -> anyhow::Result<Vec<Signal>> {
    linux::collect()
}
