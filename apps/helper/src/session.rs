//! Session lifecycle.
//!
//! Phase 3 will implement the full state machine from docs/workflows.md §3.5:
//!   cold → idle → pre_flight → active → stopping → exit.
//!
//! Placeholder.

#[allow(dead_code)]
pub enum State {
    Idle,
    PreFlight,
    Active,
    Stopping,
}
