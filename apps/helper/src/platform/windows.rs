//! Windows signal collection.
//!
//! Phase 8 scope:
//!   - `protected_window` via `EnumWindows` + `GetWindowDisplayAffinity`.
//!   - `audio_loopback_session` via WASAPI `IAudioSessionManager2`.
//!   - `denylisted_bundle_present` via process enumeration.
//!   - `custom_url_scheme` via registry walk.
//!
//! Phase 0 scaffold — no collectors yet.
