//! Sentinel Helper — entry point.
//!
//! Phase 0 scaffold. See docs/development-plan.md Phase 3 for the MVP scope:
//! one collector (`protected_window` on macOS), session lifecycle, ed25519-
//! signed uploads to the Supabase signals-ingest Edge Function.
//!
//! Product principles (see CLAUDE.md):
//! 1. Metadata only — never read window contents, file contents, keystrokes.
//! 2. Scope-locked — runs only during authenticated sessions; exits on session end.
//! 3. Human-in-the-loop — this process only emits evidence.
//! 4. Candidate-transparent — tray UI surfaces everything being emitted.
//! 5. Open detection logic — this source is public.
//! 6. Reproducible builds — CI enforces.

use anyhow::Result;
use tracing::info;

mod platform;
mod session;

fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();

    info!("Sentinel helper starting — scaffold, no detection yet");
    info!("Phase 3 will add the first collector. See docs/development-plan.md.");

    // Phase 3: verify own signature, parse CLI / env for session token,
    // enter session state machine. For now, exit cleanly.
    Ok(())
}
