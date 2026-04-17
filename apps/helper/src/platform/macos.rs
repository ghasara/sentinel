//! macOS signal collection.
//!
//! Phase 3 scope:
//!   - `protected_window` via `CGWindowListCopyWindowInfo` + `kCGWindowSharingState`.
//!
//! Phase 8 scope:
//!   - `audio_loopback_session` via CoreAudio.
//!   - `custom_url_scheme` via LaunchServices.
//!   - `virtual_audio_device_active`.
//!
//! Phase 0 scaffold — no collectors yet. Kept as a placeholder so the
//! platform module graph in `mod.rs` compiles on macOS.
