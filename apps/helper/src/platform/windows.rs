//! Windows signal collection. Stub for Phase 8.

use crate::protocol::Signal;

pub fn collect() -> anyhow::Result<Vec<Signal>> {
    // Phase 8: EnumWindows + GetWindowDisplayAffinity for protected_window,
    // WASAPI for audio_loopback_session, registry for custom_url_scheme.
    Ok(Vec::new())
}
