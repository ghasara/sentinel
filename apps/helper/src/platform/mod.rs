//! Platform-specific signal collection.
//!
//! Phase 3: implement `protected_window` for macOS.
//! Phase 8: Windows parity + additional signal kinds.
//!
//! Each platform module implements the `Platform` trait — a single entry point
//! `collect_signals(&AllowlistCache) -> Vec<Signal>`.
//!
//! See docs/detection-signals.md for the full signal spec.

#[cfg(target_os = "macos")]
pub mod macos;

#[cfg(target_os = "windows")]
pub mod windows;

#[cfg(target_os = "linux")]
pub mod linux;
