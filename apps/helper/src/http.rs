//! HTTP client wrapping Supabase Edge Function calls used by the helper.

use anyhow::{anyhow, Context, Result};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;

use crate::protocol::Envelope;

pub struct Api {
    http: Client,
    base: String,
}

impl Api {
    pub fn new(base: &str) -> Result<Self> {
        let http = Client::builder()
            .timeout(Duration::from_secs(10))
            .user_agent(concat!("sentinel-helper/", env!("CARGO_PKG_VERSION")))
            .build()
            .context("reqwest client")?;
        Ok(Self {
            http,
            base: base.trim_end_matches('/').to_string(),
        })
    }

    /// POST /session-attach — exchange candidate token + pubkey for a helper JWT.
    pub async fn attach(&self, req: &AttachRequest<'_>) -> Result<AttachResponse> {
        let res = self
            .http
            .post(format!("{}/session-attach", self.base))
            .json(req)
            .send()
            .await
            .context("POST session-attach")?;
        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            return Err(anyhow!("session-attach {}: {}", status, body));
        }
        res.json::<AttachResponse>()
            .await
            .context("decode attach response")
    }

    /// POST /signals-ingest — upload a signed envelope.
    pub async fn ingest(&self, jwt: &str, env: &Envelope) -> Result<IngestResponse> {
        let res = self
            .http
            .post(format!("{}/signals-ingest", self.base))
            .bearer_auth(jwt)
            .json(env)
            .send()
            .await
            .context("POST signals-ingest")?;
        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            return Err(anyhow!("signals-ingest {}: {}", status, body));
        }
        res.json::<IngestResponse>()
            .await
            .context("decode ingest response")
    }

    /// POST /heartbeat — liveness ping.
    pub async fn heartbeat(&self, jwt: &str) -> Result<()> {
        let res = self
            .http
            .post(format!("{}/heartbeat", self.base))
            .bearer_auth(jwt)
            .send()
            .await
            .context("POST heartbeat")?;
        if !res.status().is_success() {
            return Err(anyhow!(
                "heartbeat {}: {}",
                res.status(),
                res.text().await.unwrap_or_default()
            ));
        }
        Ok(())
    }
}

#[derive(Debug, Serialize)]
pub struct AttachRequest<'a> {
    pub session_id: &'a str,
    pub candidate_session_token: &'a str,
    pub helper_pubkey: String, // base64, 32 bytes
    pub helper_version: &'a str,
    pub helper_os: &'a str,
    pub helper_build_hash: &'a str,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)] // expires_in is surfaced via Debug logs.
pub struct AttachResponse {
    pub helper_jwt: String,
    pub expires_in: u64,
    pub session: AttachSession,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)] // state used in logs / debug; read via Debug.
pub struct AttachSession {
    pub id: String,
    pub organization_id: String,
    pub state: String,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)] // `accepted` is logged via Debug for diagnostics.
pub struct IngestResponse {
    pub accepted: usize,
    pub inserted: usize,
}
