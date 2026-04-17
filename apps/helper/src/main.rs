//! Sentinel Helper — entry point.
//!
//! Phase 3 MVP: one collector (`protected_window` on macOS), ed25519-signed
//! uploads to the Supabase signals-ingest Edge Function, 2s collection
//! cadence, 10s heartbeat.
//!
//! Product principles (see CLAUDE.md):
//!  1. Metadata only — never read window contents, file contents, keystrokes.
//!  2. Scope-locked — runs only during authenticated sessions; exits on end.
//!  3. Human-in-the-loop — this process emits evidence, never decides.
//!  4. Candidate-transparent — tray UI surfaces everything being emitted.
//!  5. Open detection logic — this source is public.
//!  6. Reproducible builds — CI enforces.

use anyhow::{Context, Result};
use clap::Parser;
use std::time::Duration;
use tracing::{info, warn};

mod http;
mod platform;
mod protocol;
mod session;
mod signal;

use session::Session;

#[derive(Parser, Debug)]
#[command(
    name = "sentinel-helper",
    about = "Sentinel interview integrity helper. Collects metadata-only OS signals during \
             authenticated interview sessions.",
    long_about = None,
    version
)]
struct Cli {
    /// Base URL of the Supabase Edge Functions (e.g. http://127.0.0.1:54321/functions/v1).
    #[arg(long, env = "SENTINEL_API_BASE")]
    api_base: String,

    /// Session id (sess_...) issued by the session-create Edge Function.
    #[arg(long, env = "SENTINEL_SESSION_ID")]
    session_id: String,

    /// Candidate session token returned by session-create. Opaque; held by the
    /// candidate and forwarded by the platform's install UI.
    #[arg(long, env = "SENTINEL_SESSION_TOKEN")]
    session_token: String,

    /// Exit after a single collection tick. Useful for dev / CI smoke tests.
    #[arg(long, env = "SENTINEL_ONCE", default_value_t = false)]
    once: bool,
}

fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();

    let cli = Cli::parse();

    // Product principle #6: self-integrity check. Phase 3 scaffold: we only
    // log the pid/exe; real signature verification arrives in Phase 8 when
    // signed release artifacts ship.
    if let Ok(exe) = std::env::current_exe() {
        info!(pid = std::process::id(), exe = %exe.display(), "helper starting");
    }

    let rt = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .context("tokio runtime")?;

    rt.block_on(async move { run(cli).await })
}

async fn run(cli: Cli) -> Result<()> {
    let mut session = Session::attach(&cli.api_base, &cli.session_id, &cli.session_token)
        .await
        .context("session attach")?;

    info!(session_id = %session.id(), "session attached");

    let collect_interval = Duration::from_secs(2);
    let heartbeat_interval = Duration::from_secs(10);

    let mut last_heartbeat = std::time::Instant::now() - heartbeat_interval;

    loop {
        let tick = std::time::Instant::now();

        match platform::collect_signals() {
            Ok(signals) if !signals.is_empty() => {
                info!(count = signals.len(), "collected signals");
                if let Err(e) = session.emit_signals(&signals).await {
                    warn!(error = %e, "signal upload failed — will retry next tick");
                }
            }
            Ok(_) => {}
            Err(e) => warn!(error = %e, "platform collect_signals failed"),
        }

        if last_heartbeat.elapsed() >= heartbeat_interval {
            if let Err(e) = session.heartbeat().await {
                warn!(error = %e, "heartbeat failed");
            }
            last_heartbeat = std::time::Instant::now();
        }

        if cli.once {
            info!("--once specified; exiting");
            return Ok(());
        }

        let elapsed = tick.elapsed();
        if elapsed < collect_interval {
            tokio::time::sleep(collect_interval - elapsed).await;
        }
    }
}
