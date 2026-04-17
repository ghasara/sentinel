//! Per-session signal emitter. Holds the ephemeral ed25519 keypair and signs
//! outbound envelopes.

use anyhow::{Context, Result};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use chrono::Utc;
use ed25519_dalek::{Signer, SigningKey};
use rand_core::OsRng;

use crate::http::Api;
use crate::protocol::{canonical_json, Envelope, Signal};

pub struct Emitter {
    signing_key: SigningKey,
    session_id: String,
    jwt: String,
}

impl Emitter {
    /// Generate a new per-session ephemeral keypair.
    pub fn generate() -> Self {
        let signing_key = SigningKey::generate(&mut OsRng);
        Self {
            signing_key,
            session_id: String::new(),
            jwt: String::new(),
        }
    }

    pub fn public_key_base64(&self) -> String {
        STANDARD.encode(self.signing_key.verifying_key().to_bytes())
    }

    pub fn bind(&mut self, session_id: String, jwt: String) {
        self.session_id = session_id;
        self.jwt = jwt;
    }

    pub fn jwt_clone(&self) -> String {
        self.jwt.clone()
    }

    /// Canonicalize body-sans-sig, sign, upload.
    pub async fn emit(&self, api: &Api, signals: &[Signal]) -> Result<usize> {
        // Build the unsigned body as a JSON value so canonicalize sees what
        // the server sees.
        let body_val = serde_json::json!({
            "session_id": self.session_id,
            "agent_time": Utc::now().to_rfc3339(),
            "signals": signals,
        });

        let canonical = canonical_json(&body_val);
        let sig = self.signing_key.sign(canonical.as_bytes());
        let sig_b64 = STANDARD.encode(sig.to_bytes());

        let envelope = Envelope {
            session_id: body_val["session_id"].as_str().unwrap().to_string(),
            agent_time: body_val["agent_time"].as_str().unwrap().to_string(),
            signals: signals.to_vec(),
            sig: sig_b64,
        };

        let res = api.ingest(&self.jwt, &envelope).await.context("ingest")?;
        Ok(res.inserted)
    }

    #[cfg(test)]
    pub fn verifying_key(&self) -> ed25519_dalek::VerifyingKey {
        self.signing_key.verifying_key()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::Verifier;

    #[test]
    fn sign_and_verify_canonical() {
        let em = Emitter::generate();
        let body = serde_json::json!({"session_id":"sess_x","agent_time":"t","signals":[]});
        let canonical = canonical_json(&body);
        let sig = em.signing_key.sign(canonical.as_bytes());
        assert!(em
            .verifying_key()
            .verify(canonical.as_bytes(), &sig)
            .is_ok());
    }
}
