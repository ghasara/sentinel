//! Wire types shared with the signals-ingest Edge Function.
//!
//! These mirror packages/signal-schema — we intentionally hand-maintain them
//! rather than auto-generate from the JSON Schema to keep the Rust side
//! dependency-light. envelope.test.ts on the TS side + this file drift is
//! caught at integration-test time.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    Info,
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SignalKind {
    ProtectedWindow,
    AudioLoopbackSession,
    DenylistedBundlePresent,
    ArchetypeOverlay,
    CustomUrlScheme,
    VirtualAudioDeviceActive,
    HelperIntegrityFailure,
    Heartbeat,
    SessionEnd,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Signal {
    pub id: String,
    pub kind: SignalKind,
    pub severity: Severity,
    pub first_seen: String, // ISO 8601
    pub last_seen: String,
    pub evidence: serde_json::Value,
    pub dedup_key: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub matched_allowlist: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub matched_denylist_entry: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Envelope {
    pub session_id: String,
    pub agent_time: String,
    pub signals: Vec<Signal>,
    pub sig: String,
}

// ---------------------------------------------------------------------------
// Canonical JSON — must match supabase/functions/_shared/signature.ts
// ---------------------------------------------------------------------------
// RFC 8785–style: sort object keys, compact separators, UTF-8.
pub fn canonical_json(value: &serde_json::Value) -> String {
    match value {
        serde_json::Value::Null => "null".into(),
        serde_json::Value::Bool(b) => {
            if *b {
                "true".into()
            } else {
                "false".into()
            }
        }
        serde_json::Value::Number(n) => n.to_string(),
        serde_json::Value::String(s) => serde_json::to_string(s).unwrap(),
        serde_json::Value::Array(a) => {
            let mut out = String::from("[");
            for (i, v) in a.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                out.push_str(&canonical_json(v));
            }
            out.push(']');
            out
        }
        serde_json::Value::Object(m) => {
            let mut keys: Vec<&String> = m.keys().collect();
            keys.sort();
            let mut out = String::from("{");
            for (i, k) in keys.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                out.push_str(&serde_json::to_string(k).unwrap());
                out.push(':');
                out.push_str(&canonical_json(&m[*k]));
            }
            out.push('}');
            out
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn canonical_sorts_keys() {
        let v = json!({"b": 1, "a": {"y": 2, "x": 1}});
        assert_eq!(canonical_json(&v), r#"{"a":{"x":1,"y":2},"b":1}"#);
    }

    #[test]
    fn canonical_preserves_array_order() {
        let v = json!([3, 1, 2]);
        assert_eq!(canonical_json(&v), "[3,1,2]");
    }

    #[test]
    fn canonical_handles_primitives() {
        assert_eq!(canonical_json(&json!(null)), "null");
        assert_eq!(canonical_json(&json!(true)), "true");
        assert_eq!(canonical_json(&json!("hi")), "\"hi\"");
    }
}
