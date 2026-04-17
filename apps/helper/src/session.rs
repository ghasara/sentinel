//! Session lifecycle.
//!
//! Phase 3: attach → active. Disk-backed queue, pre_flight, and session_end
//! arrive in later phases.

use anyhow::Result;

use crate::http::{Api, AttachRequest};
use crate::protocol::Signal;
use crate::signal::Emitter;

pub struct Session {
    id: String,
    #[allow(dead_code)]
    organization_id: String,
    emitter: Emitter,
    api: Api,
}

impl Session {
    pub async fn attach(api_base: &str, session_id: &str, candidate_token: &str) -> Result<Self> {
        let api = Api::new(api_base)?;
        let mut emitter = Emitter::generate();

        let os = if cfg!(target_os = "macos") {
            "macos"
        } else if cfg!(target_os = "windows") {
            "windows"
        } else {
            "linux"
        };

        let res = api
            .attach(&AttachRequest {
                session_id,
                candidate_session_token: candidate_token,
                helper_pubkey: emitter.public_key_base64(),
                helper_version: env!("CARGO_PKG_VERSION"),
                helper_os: os,
                helper_build_hash: option_env!("SENTINEL_BUILD_HASH").unwrap_or("dev"),
            })
            .await?;

        emitter.bind(res.session.id.clone(), res.helper_jwt.clone());

        Ok(Self {
            id: res.session.id,
            organization_id: res.session.organization_id,
            emitter,
            api,
        })
    }

    pub fn id(&self) -> &str {
        &self.id
    }

    pub async fn emit_signals(&mut self, signals: &[Signal]) -> Result<()> {
        if signals.is_empty() {
            return Ok(());
        }
        let inserted = self.emitter.emit(&self.api, signals).await?;
        tracing::info!(sent = signals.len(), inserted, "signals uploaded");
        Ok(())
    }

    pub async fn heartbeat(&mut self) -> Result<()> {
        self.api.heartbeat(&self.emitter_jwt()).await
    }

    fn emitter_jwt(&self) -> String {
        // Emitter owns the JWT; expose a copy for heartbeat.
        // Hide this with a getter on Emitter to avoid cloning — small JWT though.
        self.emitter.jwt_clone()
    }
}
