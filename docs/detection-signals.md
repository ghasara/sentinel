# Covert AI-Assistance Overlay — Detection Tool Design

**Scope.** A buildable specification for a defensive tool that detects covert-overlay AI-assistance applications running on an endpoint during a live technical interview or remote assessment. The class of app being detected is characterized in [analysis.md](analysis.md) — the short version: a frameless, transparent, always-on-top window with OS-level content-protection flags that exclude it from the output of standard screen-capture APIs, plus a system-audio loopback pipeline that intercepts the interviewer's voice.

**Audience.** Interview platforms (CoderPad, HackerRank, Codility, etc.) integrating a candidate-side integrity agent; proctoring vendors extending detection; enterprise endpoint-security teams writing EDR rules for managed devices; red/blue teams validating interview-integrity posture.

**Non-goals.** This is not a surveillance tool, a keylogger, or a screen-recording agent. It inspects structural signals on the endpoint (window flags, process metadata, media-capture state) and emits a risk score plus evidence. It does not exfiltrate candidate work product or IDE contents.

**Deployment model assumed.** The candidate voluntarily runs a **detection agent** alongside the interview (either because the interview platform requires it, or because the hiring company provides a managed laptop). The agent either:

1. Runs as a candidate-installed binary that reports status to the interview platform over HTTPS, OR
2. Runs as a browser extension that drives a native-messaging host (for capability reasons — browsers alone cannot enumerate `SetWindowDisplayAffinity` flags), OR
3. Ships as part of the interview platform's proctor client (Electron or native), OR
4. Runs as an enterprise-managed EDR rule set (for in-office final rounds on company laptops).

This document is agent-neutral — the signals and logic apply to all four shapes.

---

## Table of contents

1. Threat model
2. Signal taxonomy
3. Platform-specific detection logic
   - 3.1 Windows
   - 3.2 macOS
   - 3.3 Linux
4. Cross-platform signals
5. Behavioral / temporal signals (during the assessment)
6. Scoring model
7. Architecture of the detection agent
8. Privacy and trust boundary
9. Evasion resistance and known bypasses
10. Pilot rollout and false-positive management
11. Open questions

---

## 1. Threat model

**Adversary.** The operator of a covert AI-assistance overlay. Capability level: can install unsigned or third-party-signed applications on their own machine; can rename executables; can disable startup services; cannot realistically patch OS-supplied APIs, install kernel drivers, or modify signed OS binaries without leaving obvious attestation failures.

**Adversary goals.**

- Keep the overlay invisible in the meeting/screen-share stream.
- Produce real-time AI-authored responses for the interviewer's questions.
- Avoid triggering the interview platform's integrity signals.

**Defender goals (this tool).**

- Detect presence of an overlay with content-protection flags during the interview session.
- Detect system-audio loopback capture by a non-meeting-client process.
- Produce high-confidence evidence a human reviewer can act on.
- Keep false-positive rate low (legitimate uses of these APIs exist — DRM video players, password managers, some banking apps).

**Out of scope.**

- Stopping the operator mid-interview. The tool reports; humans decide.
- Preventing all possible bypasses. §9 enumerates known limits.
- Inspecting IDE contents, keystrokes, or screen contents.

## 2. Signal taxonomy

Signals group into five buckets. Each signal has a **confidence level** (what false positives it tolerates) and a **platform scope**.

| Bucket                  | Example signals                                                                     | Confidence                                     | Action on match   |
| ----------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------- |
| **A. Window flags**     | `WDA_EXCLUDEFROMCAPTURE` set; `NSWindowSharingNone` set on non-whitelisted window   | High (single strong signal)                    | Alert             |
| **B. Media pipeline**   | `getDisplayMedia({audio:"loopback"})` active from non-meeting-client process        | High                                           | Alert             |
| **C. Process / bundle** | Known-covert bundle id; frameless+transparent+topmost+no-dock                       | Medium (patterns overlap with legit utilities) | Weight into score |
| **D. Hotkey / capture** | Global hotkeys on common combos; on-demand full-display screenshot during interview | Low-medium                                     | Weight into score |
| **E. Behavioral**       | Response latency bimodality; stylometric LLM signature in speech                    | Low per-instance, high in aggregate            | Weight into score |

Buckets A and B are the high-leverage detectors for this specific threat. Buckets C–E are corroborating.

## 3. Platform-specific detection logic

### 3.1 Windows

**Primary signal — `GetWindowDisplayAffinity`.**

Windows 10 build 2004+ exposes `SetWindowDisplayAffinity(HWND, DWORD)` / `GetWindowDisplayAffinity(HWND, LPDWORD)` in `user32.dll`. Values: `WDA_NONE = 0x0`, `WDA_MONITOR = 0x1`, `WDA_EXCLUDEFROMCAPTURE = 0x11`.

The detector enumerates all top-level visible windows and checks which have affinity `!= WDA_NONE`.

```c
// Pseudocode — runs on the candidate machine as an elevated or user-level service.
// user32.GetWindowDisplayAffinity does not require admin.

BOOL CALLBACK EnumProc(HWND hwnd, LPARAM lparam) {
    if (!IsWindowVisible(hwnd)) return TRUE;
    DWORD affinity = 0;
    if (!GetWindowDisplayAffinity(hwnd, &affinity)) return TRUE;
    if (affinity == WDA_NONE) return TRUE;

    // Resolve process
    DWORD pid;
    GetWindowThreadProcessId(hwnd, &pid);
    HANDLE hProcess = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);

    wchar_t path[MAX_PATH]; DWORD sz = MAX_PATH;
    QueryFullProcessImageNameW(hProcess, 0, path, &sz);

    // Collect: hwnd, pid, process_path, affinity, window title, class, bounds
    report_protected_window(hwnd, pid, path, affinity, ...);
    return TRUE;
}
EnumWindows(EnumProc, 0);
```

**Allowlist.** Legitimate apps that use `WDA_EXCLUDEFROMCAPTURE`:

- Netflix / Prime Video / Apple TV (PlayReady/Widevine DRM).
- Password managers: 1Password, Bitwarden, KeePassXC (on password-entry windows).
- Remote-desktop clients (occasionally — on credential prompts).
- Banking / trading apps (rare, usually mobile).
- Microsoft's own PIN / credential prompts.

The allowlist is signature-based (Authenticode publisher + product name), **not** process-path-based — operators can rename EXEs but cannot forge code-signing without stolen certificates. Maintain the allowlist as a signed manifest shipped with the detection agent, updatable out of band.

**Enumeration cadence.** Once on agent start, then every 2s during an active interview session, plus event-driven on new window creation (CBT hook or UIAutomation's `WindowOpenedEvent`).

**Secondary signals (Windows).**

- `WS_EX_TOOLWINDOW` + `WS_EX_TOPMOST` + `WS_EX_LAYERED` combined — matches "tool palette" category; common for overlay-style apps. Low-confidence on its own.
- `WS_EX_NOACTIVATE` — window takes input but never steals focus. Uncommon outside legitimate overlays.
- Per-window DWM cloaking state via `DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, ...)` — cloaked windows are invisible to user but can still be enumerated. Useful for detecting stealthier variants.
- `RegisterHotKey` enumeration is not directly supported by user32; indirect signal via `GetLastInputInfo` correlation and hotkey-probe (see §5).

**Audio loopback detection (Windows).**

- WASAPI loopback capture uses `IAudioClient::Initialize` with `AUDCLNT_STREAMFLAGS_LOOPBACK`. Enumerate active audio sessions via `IAudioSessionManager2::GetSessionEnumerator` and inspect each `IAudioSessionControl2`:
  - `GetProcessId` → process performing the capture.
  - `IsSystemSoundsSession` → filter.
  - Render endpoint check: if the session is on the default render endpoint with loopback flag, and the owning process is **not** the active meeting client (Zoom, Teams, Meet's host process, etc.), that is the core high-confidence signal.
- Meeting-client allowlist is maintained the same way as the window allowlist — signature-based.

**Implementation shape (Windows).**

- Agent is a user-mode Win32 service or a lightweight GUI-less process launched by the browser extension via native messaging.
- No kernel driver required; all APIs above are user-level.
- Requires: `user32`, `dwmapi`, `audiosessionapi` (`Mmdeviceapi.h`, `Audioclient.h`, `Audiopolicy.h`).

### 3.2 macOS

**Primary signal — `kCGWindowSharingType`.**

macOS windows expose a `NSWindow.sharingType` property with three values:

- `NSWindowSharingNone` (`0`) — window is excluded from screenshots and screen captures.
- `NSWindowSharingReadOnly` (`1`) — default.
- `NSWindowSharingReadWrite` (`2`).

Electron's `setContentProtection(true)` maps to `sharingType = NSWindowSharingNone` on macOS.

The detector uses `CGWindowListCopyWindowInfo(kCGWindowListOptionAll, kCGNullWindowID)` and inspects each entry's `kCGWindowSharingState` key. Value of `0` (`kCGWindowSharingNone`) on a non-minimized, on-screen window is the flag.

```objc
CFArrayRef windows = CGWindowListCopyWindowInfo(
    kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements,
    kCGNullWindowID
);
CFIndex count = CFArrayGetCount(windows);
for (CFIndex i = 0; i < count; i++) {
    CFDictionaryRef info = CFArrayGetValueAtIndex(windows, i);
    CFNumberRef sharing = CFDictionaryGetValue(info, kCGWindowSharingState);
    int shareVal; CFNumberGetValue(sharing, kCFNumberIntType, &shareVal);
    if (shareVal == 0) {
        // Protected window. Resolve:
        // - kCGWindowOwnerPID     → owning process
        // - kCGWindowOwnerName    → process short name
        // - kCGWindowName         → window title (if any)
        // - kCGWindowBounds       → CGRect
        // - kCGWindowLayer        → z-order layer (NSFloatingWindowLevel = 3, NSScreenSaverWindowLevel = 1000)
        report_protected_window(...);
    }
}
CFRelease(windows);
```

**Allowlist.** Legitimate `NSWindowSharingNone` users — same shape as Windows but signature via `codesign -dv --verbose=4` team identifier + bundle id:

- Apple's own TCC prompts, PIN dialogs, FaceTime call-overlay, QuickTime DRM content.
- 1Password (`com.1password.1password`), Bitwarden, Dashlane.
- Netflix, Apple TV+, Hulu native macOS clients.
- Some enterprise VDI clients.

**Secondary signals (macOS).**

- `LSUIElement = YES` (or `LSBackgroundOnly = YES`) in Info.plist — hides the app from Dock and App Switcher. `CGWindowListCopyWindowInfo` still shows windows; cross-reference with `NSRunningApplication.activationPolicy == NSApplicationActivationPolicyAccessory` for the accessory category.
- `collectionBehavior & NSWindowCollectionBehaviorCanJoinAllSpaces` + `NSWindowCollectionBehaviorFullScreenAuxiliary` — window follows user across Spaces including into full-screen-app Spaces. Unusual combination; very high signal when paired with `NSWindowSharingNone`.
- `collectionBehavior & NSWindowCollectionBehaviorTransient` — window hidden from Mission Control.
- Window level (`kCGWindowLayer`): values in `NSFloatingWindowLevel` (3) through `NSStatusWindowLevel` (25) are common for overlays; `NSScreenSaverWindowLevel` (1000) is the `"screen-saver"` level Electron sets and is a strong signal for this class of app.
- Bundle-id denylist (see §4).

**Audio loopback detection (macOS).**

- macOS does **not** expose a system-audio loopback API by default. The Chromium implementation that backs Electron's `getDisplayMedia({audio:"loopback"})` uses one of:
  - `ScreenCaptureKit` (macOS 13+) with `SCStreamConfiguration.capturesAudio = true`,
  - Or a bundled kernel extension (older versions — requires user permission and is signed by Electron's vendor),
  - Or the `BlackHole` / `Loopback` virtual audio devices (if installed).
- Detection paths:
  - `SCShareableContent` / `ScreenCaptureKit` session enumeration — as of macOS 14, there is limited per-process introspection. The TCC database at `/Library/Application Support/com.apple.TCC/TCC.db` records which apps have been granted `kTCCServiceScreenCapture`; presence of an interview-adjacent app in that list with an active capture session is a signal. Requires Full Disk Access to read TCC — typically only managed-device scenario.
  - Virtual audio device enumeration: `AudioObjectGetPropertyData(kAudioObjectSystemObject, kAudioHardwarePropertyDevices, ...)` and inspect each device's `kAudioDevicePropertyTransportType`. Values of `kAudioDeviceTransportTypeVirtual` are loopback drivers (BlackHole = `kAudioDeviceTransportTypeVirtual`). Presence of a virtual audio device active as the default output while a meeting client is running is a signal — doesn't prove cheating by itself (legitimate uses: podcast recording, OBS setups) but raises the aggregate score.
  - `lsof -i` — not applicable, audio is not socket-based.
  - `mediaremoted` / `coreaudiod` client listing: `/usr/bin/audit` + Endpoint Security framework can log `AudioUnit` instantiation if the detector is an ES client (requires `com.apple.developer.endpoint-security.client` entitlement — managed-device only).

**Implementation shape (macOS).**

- User-level helper tool signed with developer-id.
- Requires `NSAppleEventsUsageDescription` for enumerating some window properties? **No** — `CGWindowListCopyWindowInfo` works without TCC grants on macOS ≤ 14.3. On macOS 14.4+, Apple introduced tightening that requires Screen Recording permission for window titles and window bounds of windows owned by other apps. **But**: the `kCGWindowSharingState` field is still readable without permission.
- On macOS 14.4+, if full window title isn't accessible, the detector reports the protected-window signal with just the owning PID / bundle id — which is enough.

### 3.3 Linux

X11: there is no equivalent content-protection flag. Covert overlays on X11 are trivially captured by standard screen-capture tools (`XGetImage`, XDamage). Detection shape:

- `_NET_WM_STATE_ABOVE` + `_NET_WM_WINDOW_TYPE_UTILITY` + override-redirect windows — low-specificity signal. Enumerate via `XQueryTree` and inspect `_NET_WM_*` properties.
- Transparent argb visual (RGBA, 32-bit) on an override-redirect window — overlay signature.

Wayland: compositor-dependent. GNOME Mutter and KDE KWin implement window protection in limited forms (per-client capture allowlists). There is no portable Wayland API to enumerate "protected" windows from an unprivileged client — detection on Wayland requires compositor cooperation. Most interview platforms do not need to support Linux candidates, so this branch is typically deprioritized.

System audio on Linux: PulseAudio / PipeWire. `pw-cli list-objects | grep "link-output"` or `pactl list source-outputs` shows every process consuming audio from a monitor source (`monitor_of_*` = loopback). A non-meeting-client process on a monitor source is the same signal as the Windows WASAPI-loopback check.

## 4. Cross-platform signals

### 4.1 Bundle / application identity

Maintain a denylist of known-covert-overlay bundle identifiers, product names, and signing certificates. For the subject of this analysis:

- macOS bundle id: `com.electron.interviewAlly`
- macOS/Windows product name: `Interview Ally`
- Windows: registry key `HKCU\Software\Classes\interviewally\shell\open\command` (custom URL scheme registration).
- Custom URL schemes are a strong identifier for this class of app (they register to receive auth callbacks from their license server). Enumerate:
  - Windows: `HKCR`/`HKCU\Software\Classes\*\shell\open\command` scheme-level keys; filter known browsers / known legitimate apps.
  - macOS: `/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework` handlers — query via `lsregister -dump` or the `LSCopyDefaultHandlerForURLScheme` API.

Signature-based denylists work better than name-based — renaming an executable is cheap, re-signing is not. The Electron auto-update channel disclosed in `package.json` (`github.com/ibttf/interviewAlly-frontend`) identifies the publisher.

Maintain the denylist as a signed, TUF-style-distributed manifest. Refresh on agent start and on interview-session start.

### 4.2 Suspicious combination patterns

No single signal below is high-confidence; combinations are.

| Pattern                                                                                                                                                           | Interpretation                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Frameless + transparent + always-on-top + `skipTaskbar` + `LSUIElement`/`WS_EX_TOOLWINDOW` + content-protection flag                                              | Overlay archetype. Very high signal.                                                                                           |
| Electron runtime (process has `electron.exe` / `Electron Framework`) + content-protection flag + not in allowlist                                                 | High signal — Electron apps with this flag are almost always either password managers, banking clients, or this class of tool. |
| Process with active audio-loopback + not a recording/streaming app (OBS, Audacity) + meeting client also running + no visible microphone use on the user's camera | Very high signal.                                                                                                              |
| Global hotkey registrations on `Cmd/Ctrl+H`, `Cmd/Ctrl+Enter` concurrent with assessment                                                                          | Medium signal (common hotkeys used legitimately), high when combined with the above.                                           |

### 4.3 Custom URL scheme and deep-link flow

Covert-overlay tools almost universally use a `foo://` custom URL scheme to receive auth callbacks from their license server (their licensing/credit system requires it). Enumerating registered URL schemes at the OS level and diffing against a known-good baseline is cheap and catches new variants before denylists are updated.

## 5. Behavioral / temporal signals (during the assessment)

These signals live on the interview platform side (server + meeting recording), not on the endpoint. Useful because they work even if the endpoint agent is absent or defeated.

### 5.1 Response latency heuristics

For each interviewer-question → candidate-first-token interval (verbal) and → candidate-first-keystroke interval (in editor), record duration and correlate.

Baseline acquisition: measure these intervals during the pre-interview warm-up (small-talk, tell-me-about-yourself). Build a per-candidate baseline distribution.

During the assessment, flag:

- **Bimodal response times** — trivial questions answered in normal time, hard questions preceded by a 5-15s gap of silence. An unaided strong candidate verbalizes thinking ("let me think about this") or starts sketching immediately.
- **Suspicious silence before verbal answer** — the operator's tool needs Whisper transcription (≥ 2s) + answer generation (2-8s) before any text appears. Candidate silence of ≥ 5s before a verbally fluent answer to a technical question is a signal.
- **Editor-first vs. voice-first pattern inversion** — operators often type answers into their IDE first (reading off the overlay) and then verbalize. Unaided candidates more often think aloud first.

### 5.2 Stylometric signals in verbal answers

Run speech-to-text on the meeting recording, then score verbal answers with an LLM-vs-human classifier. The prompts used by this class of tool produce characteristic output patterns:

- Heavy structural scaffolding: STAR framework framing for behavioral, "Clarify → Approach → Trade-offs → Code → Complexity" for coding, "HLD → LLD → Trade-offs" for system design.
- Specific-sounding metrics the candidate cannot defend ("We brought p99 latency from 3.2s to 180ms", "2.3× throughput improvement"). Probe-follow-up: ask what tool measured the baseline, what the raw query was, what the hardware was. LLM-generated metrics are brittle under follow-up.
- Avoidance of "I don't know," "I'm not sure," and all hedging. Real candidates under time pressure hedge.
- First-person assertive opening with no preamble — tools are prompted to skip "Sure" / "Great question" / "Certainly". Real candidates almost always use at least one of these conversational fillers in a 45-minute interview.

Ship these as a scoring model trained on a labeled corpus. Per-answer scores aggregated to a session risk score.

### 5.3 Probe-follow-up protocol (rubric-level, not automated)

Not a tool signal but a platform policy. Require interviewers to ask ≥ 2 unpredictable follow-ups on each quantified claim, each architectural decision, and each edge-case argument. Unaided candidates defend their own reasoning; tool-aided candidates tend to restate generically or fabricate.

### 5.4 Eye-gaze and screen-overlay correlation

If the platform records candidate webcam, estimate gaze direction. An overlay on the candidate's screen draws their eyes off-center (typically upper or lower) repeatedly during technical answers. Gaze-off-screen-center during technical answers, correlated with typing silence, is a medium-confidence signal.

Privacy: this requires explicit candidate consent. Many platforms don't want to ship this.

## 6. Scoring model

Each signal emits a weighted score. Session total crosses thresholds to trigger actions.

| Signal                                                                                 | Weight   | Notes                                                  |
| -------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------ |
| `WDA_EXCLUDEFROMCAPTURE` / `NSWindowSharingNone` on non-allowlisted process            | **+80**  | Single-signal alert threshold.                         |
| Same flag on known-denylisted bundle id                                                | **+100** | Block / immediate escalation.                          |
| Audio loopback capture by non-meeting-client during active interview                   | **+70**  | Single-signal alert threshold.                         |
| Custom URL scheme matching known covert-overlay tool                                   | **+40**  | Even if the tool isn't currently running.              |
| Electron runtime + frameless + transparent + topmost + no-taskbar + content-protection | **+60**  | Archetype pattern.                                     |
| Virtual audio device active as default output during interview                         | **+20**  | Many legitimate reasons; weight is corroborating only. |
| Response latency bimodality (p-value < 0.01 vs. baseline)                              | **+30**  | Server-side.                                           |
| Stylometric classifier score > threshold                                               | **+30**  | Server-side.                                           |
| Eye-gaze off-screen-center during technical answer, correlated with typing silence     | **+15**  | Requires webcam consent.                               |

**Thresholds.**

- < 40: clean.
- 40-79: flag for interviewer attention, no automated action.
- 80-99: alert integrity team, notify interviewer post-session.
- ≥ 100: immediate session integrity alert; may pause the assessment depending on platform policy.

Scoring is multiplicative for independent strong signals within the same session: a window flag hit **and** a loopback capture hit produces score `80 + 70 + 40 = 190`, not `max(80, 70)`.

## 7. Architecture of the detection agent

```
┌──────────────────────────────────────────────────────────────────┐
│  Interview platform (server)                                     │
│                                                                  │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────────────┐  │
│  │ Session mgmt │   │ Risk scorer  │   │ Integrity dashboard  │  │
│  └──────┬───────┘   └──────▲───────┘   └──────────────────────┘  │
│         │                   │                                    │
│         │  session_id       │  signed signal reports             │
└─────────┼───────────────────┼────────────────────────────────────┘
          │                   │
          │ HTTPS (mTLS / signed session token)
          │                   │
┌─────────▼───────────────────┴────────────────────────────────────┐
│  Candidate endpoint                                              │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │  Detection agent (user-mode, signed)                       │  │
│  │                                                            │  │
│  │   ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐    │  │
│  │   │Window       │  │Audio        │  │Process /        │    │  │
│  │   │enumerator   │  │session      │  │bundle / URL     │    │  │
│  │   │(platform-   │  │enumerator   │  │scheme           │    │  │
│  │   │ specific)   │  │             │  │enumerator       │    │  │
│  │   └─────┬───────┘  └─────┬───────┘  └────────┬────────┘    │  │
│  │         │                │                   │             │  │
│  │         └────────┬───────┴───────────────────┘             │  │
│  │                  │                                         │  │
│  │         ┌────────▼─────────┐                               │  │
│  │         │  Signal emitter  │  — normalize → sign → upload  │  │
│  │         └────────┬─────────┘                               │  │
│  └──────────────────┼─────────────────────────────────────────┘  │
│                     │                                            │
│  (Optional) browser extension ─┤ native messaging bridge         │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 7.1 Agent modules

1. **Platform enumerator (platform-specific).** Queries window flags, audio sessions, bundle/process info, URL scheme registrations. Emits raw signals every 2s during session + on event.
2. **Allowlist / denylist manager.** Loads signed manifests on start. Caches, refreshes at session start and every 30 min.
3. **Meeting-client identifier.** Determines which process is the "active meeting client" — by signature + listening for active camera/mic capture. Used to exclude the meeting client from loopback-capture alerts.
4. **Signal emitter.** Batches signals, signs with session token, uploads to platform over HTTPS (mTLS recommended for managed deployments).
5. **Local buffer.** Disk-backed queue for offline robustness. If the agent can't reach the server, buffer up to 10 minutes of signals and flush when connectivity returns.
6. **Self-integrity.** Agent verifies its own binary signature on start, refuses to run if tampered. Reports presence-heartbeat every 10s — absence of heartbeats during a session is itself a signal.

### 7.2 Browser-extension variant

If the platform can't require a native agent, a browser extension can do a significant fraction of the detection:

- WebRTC `getDisplayMedia` in the interview tab: the extension observes whether the meeting client's audio track includes system-loopback signatures (hard — usually not directly observable).
- `chrome.system.display.getInfo` — limited.
- Native messaging bridge to a small helper binary that does the heavy lifting (window enumeration). The helper is installed once per endpoint.
- The extension's main advantage: it sees the candidate's session-id and can pair signals to it without any extra user step.

### 7.3 Server-side scoring

Receive signal reports, apply scoring model, feed into dashboard. Retain raw signals for 90 days for audit; aggregate scores indefinitely. Every automated action (flag, pause) must be reviewable by a human before it becomes a hiring decision.

### 7.4 Data flow

Signal report schema (all uploads):

```json
{
  "session_id": "uuid",
  "agent_version": "1.0.3",
  "timestamp": "2026-04-17T13:42:07.213Z",
  "platform": "darwin|win32|linux",
  "os_version": "14.4.1",
  "signals": [
    {
      "kind": "protected_window",
      "severity": "high",
      "evidence": {
        "window_id": "0x3f21ab",
        "bundle_id": "com.electron.interviewAlly",
        "process_signer": "Developer ID Application: XXX",
        "bounds": [100, 100, 800, 600],
        "layer": 1000,
        "sharing_state": 0
      }
    }
  ]
}
```

No screenshots, no window contents, no keystrokes. The agent's reports are metadata only.

## 8. Privacy and trust boundary

The detection agent accesses potentially sensitive endpoint data. Constrain it:

- **No content inspection.** No screenshots, no reading of other apps' memory, no file contents, no keystroke logging, no network-packet inspection beyond its own uploads.
- **Metadata only.** Window flags, process signatures, bundle ids, audio session metadata.
- **Candidate disclosure.** Before the interview, the candidate sees a plain-English description of what the agent collects and why. Explicit opt-in.
- **Scope-locked runtime.** Agent runs only during active interview sessions (bounded by server-issued tokens with expiry). Auto-exits when the session ends.
- **Code-signed + reproducible.** Agent binary is code-signed; build is reproducible and publishable. Candidate can verify the signature before installing.
- **Open source preferred.** Detection logic published; denylist manifest published in redacted form. Security through obscurity is not the primary defense.
- **Candidate right to review.** Candidate can request their own raw signal reports post-session.

## 9. Evasion resistance and known bypasses

This tool is not uncircumventable. Known bypasses and their treatment:

1. **Rename the executable.** Defeats name-based matching. Defeated by signature-based denylist; operator would need to strip signing (which then triggers "unsigned binary with content-protection" — itself a higher-confidence signal than a known-signed match).
2. **Remove the content-protection flag from the tool.** Then it's visible on the screen-share — the operator lost their anti-capture posture. Detection on the meeting-side (black rectangle or overlay visible in recording) is the fallback.
3. **Use a second device.** Operator reads AI output on a phone or second laptop off-screen. Defeated by camera-based room checks; the endpoint agent cannot see other devices. This is a known limitation.
4. **Run the tool on a separate machine sharing the same video conference.** Operator has a second machine capturing the call's audio via line-out → mic-in chain; answers appear on the second machine's screen. Same as #3 — endpoint agent on the interview machine sees nothing.
5. **Kernel-mode rootkit.** Hides the tool from all user-mode enumeration. Requires signed kernel driver or exploitation. Detectable by attestation-based EDR; outside scope of a user-mode agent.
6. **Disable the agent before the interview.** Handled by server-side presence check: absence of heartbeat during a session is a signal.

The tool's ceiling is the "single-machine cheater without kernel privileges" — which is the majority of this threat class.

## 10. Pilot rollout and false-positive management

**Phase 1 — shadow mode.** Agent collects signals, ships to server, but no candidate impact. Calibrate allowlist against real-world interview traffic for 4-8 weeks. Measure false-positive rate on a known-clean population (interns, internal mock interviews).

**Phase 2 — flag mode.** Score ≥ 80 shows up on the interviewer dashboard post-session. Human review before any hiring impact.

**Phase 3 — live mode.** Real-time flagging to interviewer. Still no automated rejection — the human stays in the loop.

**False-positive classes to watch:**

- Password managers auto-popping during the interview (the candidate fills a login for their IDE's auth). Allowlist + temporal gate (ignore protected windows that appear < 2s).
- DRM video in a second tab (rare in interview context).
- Corporate VDI clients (1Password-for-Teams equivalents) with content protection on credential panels.
- Remote-desktop sessions — if the candidate is interviewing through a jumphost, the jumphost client may flag. Allowlist the top remote-desktop clients.

**Appeal process.** A flagged candidate can request review of the specific signals. Integrity team opens the raw report, determines whether the flag was justified, and corrects the record. Patterns of false positives feed back into allowlist updates.

## 11. Open questions

- **Virtual audio devices on Mac.** BlackHole and Loopback are common legitimate tools for podcasters. The agent reports presence but does not flag by itself. Is there a stronger signal that distinguishes "using BlackHole for loopback-to-cheat-tool" from "using BlackHole for the podcast I record in the evenings"?
- **macOS 14.4+ window-info tightening.** Apple is narrowing what a non-privileged app can learn about other apps' windows. How durable is `kCGWindowSharingState` as a read-without-permission field?
- **Windows `WDA_GRAPHICS_CAPTURE_ENABLED` (future API).** Windows may introduce finer-grained capture-scope APIs. Need to track.
- **Electron-specific detection.** Electron apps have predictable process tree and `node_modules` signatures. Worth a dedicated Electron detector?
- **Mobile candidates.** Some candidates interview from an iPad or phone (rarely in technical rounds but increasing). Same threat model, different APIs. Out of scope of this document.
