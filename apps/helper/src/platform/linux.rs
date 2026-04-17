//! Linux: best-effort, not a launch target. Stub so the crate builds on
//! GitHub-hosted Ubuntu runners and anyone running dev on Linux.

use crate::protocol::Signal;

pub fn collect() -> anyhow::Result<Vec<Signal>> {
    Ok(Vec::new())
}
