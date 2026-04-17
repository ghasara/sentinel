//! Windows signal collection.
//!
//! Phase 8:
//!   - `protected_window` via EnumWindows + GetWindowDisplayAffinity.
//!     A window with WDA_EXCLUDEFROMCAPTURE (0x11) or WDA_MONITOR (0x1) set
//!     deliberately opts out of screen capture — the Windows analogue of
//!     kCGWindowSharingStateNone on macOS.
//!
//! Metadata only. We read:
//!   - The window handle (HWND) as an integer id.
//!   - The owning process id (GetWindowThreadProcessId).
//!   - The owning process executable path (QueryFullProcessImageNameW).
//!   - The display-affinity flag value.
//! We never read window text/content.

use crate::protocol::{Severity, Signal, SignalKind};
use serde_json::json;
use ulid::Ulid;
use windows::{
    core::BOOL,
    Win32::Foundation::{CloseHandle, HWND, LPARAM},
    Win32::System::ProcessStatus::K32QueryFullProcessImageNameW,
    Win32::System::Threading::{
        OpenProcess, PROCESS_NAME_FORMAT, PROCESS_QUERY_LIMITED_INFORMATION,
    },
    Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowDisplayAffinity, GetWindowThreadProcessId, IsWindowVisible,
    },
};

pub fn collect() -> anyhow::Result<Vec<Signal>> {
    let mut signals = Vec::new();
    let lparam = LPARAM(&mut signals as *mut _ as isize);
    unsafe {
        // SAFETY: EnumWindows invokes our callback synchronously on each
        // top-level window. The callback writes into `signals` via the
        // LPARAM pointer, which stays valid for the duration of the call.
        let _ = EnumWindows(Some(enum_proc), lparam);
    }
    Ok(signals)
}

extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
    // SAFETY: the caller of EnumWindows passed a &mut Vec<Signal> as lparam.
    let signals = unsafe { &mut *(lparam.0 as *mut Vec<Signal>) };

    if unsafe { !IsWindowVisible(hwnd).as_bool() } {
        return BOOL(1); // continue enumeration
    }

    let mut affinity: u32 = 0;
    let ok = unsafe { GetWindowDisplayAffinity(hwnd, &mut affinity).is_ok() };
    if !ok {
        return BOOL(1);
    }
    // WDA_NONE = 0. Anything non-zero means the window opted out of capture.
    if affinity == 0 {
        return BOOL(1);
    }

    let mut pid: u32 = 0;
    unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };

    let exe_path = process_image_path(pid).unwrap_or_default();

    let now = chrono::Utc::now().to_rfc3339();
    let dedup_key = format!("protected_window:{}:{}", exe_path, hwnd.0 as usize);

    signals.push(Signal {
        id: format!("sig_{}", Ulid::new()),
        kind: SignalKind::ProtectedWindow,
        severity: Severity::High,
        first_seen: now.clone(),
        last_seen: now,
        evidence: json!({
            "sharing_state": "excluded_from_capture",
            "affinity": affinity,
            "window_handle": hwnd.0 as usize,
            "owner_pid": pid,
            "exe_path": exe_path,
        }),
        dedup_key,
        matched_allowlist: None,
        matched_denylist_entry: None,
    });

    BOOL(1) // continue
}

fn process_image_path(pid: u32) -> Option<String> {
    if pid == 0 {
        return None;
    }
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = vec![0u16; 1024];
        let mut size = buf.len() as u32;
        let ok = K32QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_FORMAT(0),
            windows::core::PWSTR(buf.as_mut_ptr()),
            &mut size,
        )
        .as_bool();
        let _ = CloseHandle(handle);
        if !ok {
            return None;
        }
        Some(String::from_utf16_lossy(&buf[..size as usize]))
    }
}
