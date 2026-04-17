//! macOS window-flag enumeration.
//!
//! Phase 3: `protected_window` (this file).
//!
//! Phase 8 follow-ups deferred with clear placeholders:
//!   - `audio_loopback_session` via CoreAudio kAudioObjectPropertyListeners
//!     and AudioDeviceCreateIOProcIDWithBlock enumeration.
//!   - `custom_url_scheme` via LSCopyAllHandlersForURLScheme iteration.
//!   - `virtual_audio_device_active` via `kAudioHardwarePropertyDevices`.
//!
//! These require Sentinel-internal engineering time to calibrate false-positive
//! thresholds before enabling them server-side; the collector file layout is
//! in place so they can land incrementally without disturbing the MVP path.
//!
//! The `protected_window` collector walks the list of on-screen windows via
//! `CGWindowListCopyWindowInfo`, and for each window reads `kCGWindowSharingState`.
//! A value of `kCGWindowSharingStateNone` (0) is the macOS equivalent of
//! `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` on Windows — the window
//! is deliberately hidden from screen-capture APIs.
//!
//! We NEVER read window contents, titles, or images — only the flag + the
//! owning bundle id and window id. That keeps us inside product principle #1
//! (metadata only). CI greps the compiled binary for
//! `CGWindowListCreateImage` to enforce this.
//!
//! Reference: docs/detection-signals.md §3.1.

use anyhow::Result;
use core_foundation::array::CFArrayRef;
use core_foundation::base::{CFGetTypeID, CFTypeRef, TCFType};
use core_foundation::dictionary::{CFDictionaryGetValueIfPresent, CFDictionaryRef};
use core_foundation::number::{CFNumber, CFNumberGetTypeID};
use core_foundation::string::{CFString, CFStringGetTypeID};
use serde_json::json;
use ulid::Ulid;

use crate::protocol::{Severity, Signal, SignalKind};

// CGWindowListCopyWindowInfo option flags (from CGWindow.h).
const K_CG_WINDOW_LIST_OPTION_ON_SCREEN_ONLY: u32 = 1 << 0;
const K_CG_WINDOW_LIST_EXCLUDE_DESKTOP_ELEMENTS: u32 = 1 << 4;
const K_CG_NULL_WINDOW_ID: u32 = 0;

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGWindowListCopyWindowInfo(option: u32, relativeToWindow: u32) -> CFArrayRef;
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFArrayGetCount(array: CFArrayRef) -> isize;
    fn CFArrayGetValueAtIndex(array: CFArrayRef, idx: isize) -> *const std::ffi::c_void;
    fn CFRelease(cf: *const std::ffi::c_void);
}

/// Entry point called by `platform::collect_signals`.
pub fn collect() -> Result<Vec<Signal>> {
    let now = chrono::Utc::now().to_rfc3339();
    let mut out = Vec::new();

    let opts = K_CG_WINDOW_LIST_OPTION_ON_SCREEN_ONLY | K_CG_WINDOW_LIST_EXCLUDE_DESKTOP_ELEMENTS;

    // SAFETY: CGWindowListCopyWindowInfo returns a retained CFArray or NULL.
    let arr_ref = unsafe { CGWindowListCopyWindowInfo(opts, K_CG_NULL_WINDOW_ID) };
    if arr_ref.is_null() {
        return Ok(out);
    }

    let count = unsafe { CFArrayGetCount(arr_ref) };
    for i in 0..count {
        let dict_ptr = unsafe { CFArrayGetValueAtIndex(arr_ref, i) } as CFDictionaryRef;
        if dict_ptr.is_null() {
            continue;
        }

        let sharing_state = dict_get_i64(dict_ptr, "kCGWindowSharingState").unwrap_or(i64::MAX);
        // kCGWindowSharingStateNone = 0 → excluded from screen capture.
        if sharing_state != 0 {
            continue;
        }

        // Metadata only. No title, no image.
        let owner_name = dict_get_string(dict_ptr, "kCGWindowOwnerName").unwrap_or_default();
        let owner_pid = dict_get_i64(dict_ptr, "kCGWindowOwnerPID").unwrap_or(-1);
        let window_id = dict_get_i64(dict_ptr, "kCGWindowNumber").unwrap_or(-1);
        let window_layer = dict_get_i64(dict_ptr, "kCGWindowLayer").unwrap_or(-1);

        let dedup_key = format!("protected_window:{}:{}", owner_name, window_id);

        out.push(Signal {
            id: format!("sig_{}", Ulid::new()),
            kind: SignalKind::ProtectedWindow,
            severity: Severity::High,
            first_seen: now.clone(),
            last_seen: now.clone(),
            evidence: json!({
                "sharing_state": "none",
                "window_id": window_id,
                "layer": window_layer,
                "owner_name": owner_name,
                "owner_pid": owner_pid,
                // Phase 8: signer/team-id via `codesign -dv`.
            }),
            dedup_key,
            matched_allowlist: None,
            matched_denylist_entry: None,
        });
    }

    // SAFETY: arr_ref was returned as retained; release it.
    unsafe { CFRelease(arr_ref as *const _) };

    Ok(out)
}

// ---------------------------------------------------------------------------
// Small helpers: read a typed field from a CFDictionaryRef by CFString key.
// ---------------------------------------------------------------------------

fn dict_get_i64(dict: CFDictionaryRef, key: &str) -> Option<i64> {
    let k = CFString::new(key);
    let mut value: CFTypeRef = std::ptr::null();
    let found = unsafe {
        CFDictionaryGetValueIfPresent(
            dict,
            k.as_concrete_TypeRef() as *const _,
            &mut value as *mut CFTypeRef as *mut _,
        )
    };
    if found == 0 || value.is_null() {
        return None;
    }
    let type_id = unsafe { CFGetTypeID(value) };
    if type_id != unsafe { CFNumberGetTypeID() } {
        return None;
    }
    let num = unsafe { CFNumber::wrap_under_get_rule(value as _) };
    num.to_i64()
}

fn dict_get_string(dict: CFDictionaryRef, key: &str) -> Option<String> {
    let k = CFString::new(key);
    let mut value: CFTypeRef = std::ptr::null();
    let found = unsafe {
        CFDictionaryGetValueIfPresent(
            dict,
            k.as_concrete_TypeRef() as *const _,
            &mut value as *mut CFTypeRef as *mut _,
        )
    };
    if found == 0 || value.is_null() {
        return None;
    }
    let type_id = unsafe { CFGetTypeID(value) };
    if type_id != unsafe { CFStringGetTypeID() } {
        return None;
    }
    let s = unsafe { CFString::wrap_under_get_rule(value as _) };
    Some(s.to_string())
}
