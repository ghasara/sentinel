# Wireframes

Text wireframes for every key screen in Sentinel. ASCII layout representations — meant to convey hierarchy, density, and control placement, not pixel-perfect fidelity. Design tokens in [`design.md`](design.md).

**Phase scope.** This doc was originally written with a browser extension in the launch. The extension is now Phase 2 (see [`extension-design.md`](extension-design.md)). The **launch** replacement for the extension UI is a native menubar/tray app on the helper and a Sentinel-hosted marketing-site page for install + candidate report. Wireframes §3–§5 in this doc (extension disclosure modal, extension status pill, extension post-session panel) describe Phase 2 functionality. Wireframes §1, §2, §6, §7, §8 describe marketing-site pages that are in launch scope. The remaining dashboard wireframes (§12 onward) are launch scope.

Add a tray-app wireframe (Phase 1 launch) — see §4a below.

Notation:

- `┌─┐ │ └─┘` — containers
- `[ Button ]` — primary button
- `[Button]` — secondary button
- `( ○ )` — radio unselected, `( ● )` — selected
- `[ x ]` — checkbox
- `▾` — dropdown
- `⌕` — search input
- `🟢 🟡 🔴` — status dots (but with text beside them in real UI; see P5 of design.md)

---

## Table of contents

### Candidate-facing

1. Install page — first time
2. Install page — repeat visit
3. Extension disclosure modal
4. Extension status pill
5. Post-session panel
6. Candidate report page
7. Candidate appeal modal
8. Decline flow

### Interviewer-facing

9. Interviewer live widget (during call)
10. Interviewer post-session email
11. Interviewer summary card

### Dashboard

12. Dashboard landing (reviewer)
13. Session list
14. Session detail
15. Evidence viewer
16. Appeal queue
17. Appeal detail
18. Manifest list
19. Manifest proposal
20. Manifest diff viewer
21. Team management
22. Integration management
23. Calendar integration setup
24. Settings — thresholds
25. Billing
26. Sign-in

### Ops

27. Ops console (internal)

---

## 1. Install page — first time

URL: `https://install.sentinel.example/s/<token>`. Responsive.

```
╔═══════════════════════════════════════════════════════════════════╗
║  Sentinel                                                         ║
║                                                                   ║
║  Interview Integrity check for Example Corp                       ║
║  Interview with Alex Rivera · Thu Apr 18, 2:00 PM PT              ║
║                                                                   ║
║  ┌───────────────────────────────────────────────────────────┐   ║
║  │  What Sentinel does                                       │   ║
║  │                                                           │   ║
║  │  Before your interview, install a small helper that runs  │   ║
║  │  only during your scheduled session. It checks for known  │   ║
║  │  third-party AI assistance tools. It does not record your │   ║
║  │  screen, audio, keystrokes, or files.                     │   ║
║  │                                                           │   ║
║  │  What we check                                            │   ║
║  │  • Active apps and services during the interview          │   ║
║  │  • Audio capture state (not audio itself)                 │   ║
║  │  • Known tool signatures                                  │   ║
║  │                                                           │   ║
║  │  What we don't                                            │   ║
║  │  • Your camera or microphone                              │   ║
║  │  • Your screen contents                                   │   ║
║  │  • Keystrokes or file contents                            │   ║
║  │  • Anything outside the session window                    │   ║
║  │                                                           │   ║
║  │  Privacy policy · Source code (open) · FAQ                │   ║
║  │                                                           │   ║
║  │  ↓ Please scroll to continue                              │   ║
║  └───────────────────────────────────────────────────────────┘   ║
║                                                                   ║
║  (install button disabled until scroll-gated)                     ║
║                                                                   ║
║      [ Install Sentinel (1 min)]    [Decline with note]          ║
║                                                                   ║
║  Having issues? Contact support@sentinel.example                  ║
╚═══════════════════════════════════════════════════════════════════╝
```

After clicking "Install":

```
╔═══════════════════════════════════════════════════════════════════╗
║  Step 1 of 2 · Install the browser extension                      ║
║                                                                   ║
║  ┌───────────────────────────────────────────────────────────┐   ║
║  │                                                           │   ║
║  │   ● ● ● Detecting your browser...    Chrome 128 detected  │   ║
║  │                                                           │   ║
║  │   [ Install Chrome extension → Chrome Web Store ]         │   ║
║  │                                                           │   ║
║  │   After clicking above, click "Add to Chrome" on the      │   ║
║  │   store page. We'll detect the install automatically.     │   ║
║  │                                                           │   ║
║  └───────────────────────────────────────────────────────────┘   ║
║                                                                   ║
║  Step 2 of 2 · Install the desktop helper (pending)               ║
║                                                                   ║
║  [ < Back ]                                                       ║
╚═══════════════════════════════════════════════════════════════════╝
```

After extension detected:

```
╔═══════════════════════════════════════════════════════════════════╗
║  Step 2 of 2 · Install the desktop helper                         ║
║                                                                   ║
║  ┌───────────────────────────────────────────────────────────┐   ║
║  │                                                           │   ║
║  │   macOS 14.4 detected                                     │   ║
║  │                                                           │   ║
║  │   [ Download Sentinel-helper-1.0.3.pkg (3.2 MB) ]         │   ║
║  │                                                           │   ║
║  │   After download: double-click the .pkg to install. You   │   ║
║  │   may be asked to grant "Screen Recording" permission —   │   ║
║  │   this is how macOS gates window metadata access. The     │   ║
║  │   helper reads window flags only; it does not record.     │   ║
║  │                                                           │   ║
║  │   Verify (optional):                                      │   ║
║  │   SHA256: 8f2c... · Rekor log · Developer ID: XXXXXXXXXX  │   ║
║  │                                                           │   ║
║  └───────────────────────────────────────────────────────────┘   ║
║                                                                   ║
║   ↻ Checking for install... (refreshes every 2s)                  ║
║                                                                   ║
╚═══════════════════════════════════════════════════════════════════╝
```

Final success:

```
╔═══════════════════════════════════════════════════════════════════╗
║                                                                   ║
║           ✓  Sentinel is ready                                    ║
║                                                                   ║
║           Your interview starts Thu Apr 18 at 2:00 PM PT.         ║
║           Join the Meet link from your calendar invite at that    ║
║           time. You don't need to do anything else.               ║
║                                                                   ║
║           [ Close this page ]                                     ║
║                                                                   ║
║           You can come back to this page anytime to re-check      ║
║           your install.                                           ║
║                                                                   ║
╚═══════════════════════════════════════════════════════════════════╝
```

## 2. Install page — repeat visit

```
╔═══════════════════════════════════════════════════════════════════╗
║                                                                   ║
║           ✓  You're all set                                       ║
║                                                                   ║
║           Interview with Alex Rivera on Thu Apr 18, 2:00 PM PT.   ║
║           Sentinel helper version 1.0.3 installed and ready.      ║
║                                                                   ║
║           [ Close this page ]  [ Re-check install ]               ║
║                                                                   ║
╚═══════════════════════════════════════════════════════════════════╝
```

## 3. Extension disclosure modal

Injected into the interview tab when URL matches.

```
 ╭─ Sentinel ─────────────────────────────────────────╮
 │                                                    │
 │   Before you join this interview                   │
 │                                                    │
 │   Sentinel will check for third-party AI tools     │
 │   during your session with Example Corp.           │
 │                                                    │
 │   • Helper runs only during this interview         │
 │   • Metadata only — no screen, audio, keystrokes   │
 │   • You can see everything we record, afterwards   │
 │                                                    │
 │   What we check  ·  Privacy policy  ·  Source code │
 │                                                    │
 │   ┌──────────────────────────────────────────────┐ │
 │   │ Scroll to confirm you've read this ↓         │ │
 │   │                                              │ │
 │   │   (full disclosure text as in §1)            │ │
 │   │                                              │ │
 │   └──────────────────────────────────────────────┘ │
 │                                                    │
 │   [Decline]              [ Start interview ]       │
 │                                                    │
 ╰────────────────────────────────────────────────────╯
```

## 4a. Helper tray / menubar app (LAUNCH)

Persistent tray icon on macOS menubar / Windows systray. Clicking it reveals a compact popover.

### Idle (no upcoming session)

```
 ┌ Sentinel ──────────────────────────────────╮
 │                                             │
 │  No interview scheduled soon.               │
 │                                             │
 │  Version 1.0.3 · Installed 3 days ago       │
 │                                             │
 │  [Open report] [Preferences] [Quit]         │
 ╰─────────────────────────────────────────────╯
```

### Pre-session (interview in < 15 min)

```
 ┌ Sentinel ──────────────────────────────────╮
 │                                             │
 │  Interview with Example Corp in 8 min.      │
 │  Join from your calendar invite at 2:00 PM. │
 │                                             │
 │  ●  Ready                                    │
 │                                             │
 │  [Preferences] [Quit]                       │
 ╰─────────────────────────────────────────────╯
```

### Active (in session)

```
 ┌ Sentinel · active ─────────────────────────╮
 │                                             │
 │  Session running · 15 min                   │
 │  ●  No concerns                             │
 │                                             │
 │  Last report: 2 seconds ago                 │
 │                                             │
 │  [View live session report]                 │
 │  [Disconnect (ends session)]                │
 ╰─────────────────────────────────────────────╯
```

### Active with flag

```
 ┌ Sentinel · active ─────────────────────────╮
 │                                             │
 │  ⚠  Signal flagged: protected_window        │
 │                                             │
 │  You may want to close the flagged          │
 │  application before continuing, or note     │
 │  it to the interviewer.                     │
 │                                             │
 │  [View details] [Appeal after call]         │
 ╰─────────────────────────────────────────────╯
```

## 4. Extension status pill (PHASE 2)

Small persistent element in bottom-right of interview tab.

### During active session (no signals)

```
 ╭─────────────────────────────╮
 │  ●  Sentinel active          │
 ╰─────────────────────────────╯
```

### With signals

```
 ╭─────────────────────────────╮
 │  ⚠  Signal flagged  ·  more  │
 ╰─────────────────────────────╯
```

Click expands to:

```
 ╭─ Sentinel — this session ──────────────────────╮
 │                                                │
 │  Current score: 80 (alert)                     │
 │                                                │
 │  Signals so far                                │
 │  • 13:42 · protected_window                +80 │
 │                                                │
 │  [View details]   [What does this mean?]       │
 │                                                │
 ╰────────────────────────────────────────────────╯
```

### Helper disconnected

```
 ╭─────────────────────────────────────────╮
 │  ⚡ Helper disconnected · reconnect      │
 ╰─────────────────────────────────────────╯
```

## 5. Post-session panel

Appears in the tab after the interview ends.

### Clean session

```
╔═══════════════════════════════════════════════════════════════════╗
║                                                                   ║
║    ✓  Session complete                                            ║
║                                                                   ║
║    No concerns flagged. Nothing was recorded.                     ║
║                                                                   ║
║    You'll receive an email summary within a few minutes.          ║
║                                                                   ║
║    [ Download your report (JSON) ]    [ Close ]                   ║
║                                                                   ║
╚═══════════════════════════════════════════════════════════════════╝
```

### Flagged session

```
╔═══════════════════════════════════════════════════════════════════╗
║                                                                   ║
║    ⚠  Session complete — 2 signals flagged                        ║
║                                                                   ║
║    The hiring team will review these signals alongside your       ║
║    interview performance.                                         ║
║                                                                   ║
║    What was flagged                                               ║
║    • 13:42 · protected_window                                     ║
║    • 14:02 · audio_loopback_session                               ║
║                                                                   ║
║    [ View full report ]    [ Start an appeal ]    [ Close ]       ║
║                                                                   ║
╚═══════════════════════════════════════════════════════════════════╝
```

## 6. Candidate report page

URL: `https://report.sentinel.example/c/<hmac-token>`. 30-day validity.

```
╔═══════════════════════════════════════════════════════════════════╗
║  Sentinel · Your session report                                   ║
║                                                                   ║
║  Interview with Example Corp · Thu Apr 18, 2:00 PM PT             ║
║  Session duration: 52 minutes                                     ║
║  Overall: 2 signals flagged                                       ║
║                                                                   ║
║  [ Download raw report (JSON) ]   [ Start an appeal ]             ║
║                                                                   ║
║  ─────────────── Signal timeline ───────────────                  ║
║                                                                   ║
║  14:02  audio_loopback_session                       severity: high│
║  ┌──────────────────────────────────────────────────────────────┐ ║
║  │ A process other than your meeting client was reading your    │ ║
║  │ system audio output.                                         │ ║
║  │                                                              │ ║
║  │ Evidence                                                     │ ║
║  │   process: Example Tool.app                                  │ ║
║  │   signer:  Developer ID - Example Company                    │ ║
║  │                                                              │ ║
║  │ What this usually means                                      │ ║
║  │ Loopback audio capture is used by podcasting software,       │ ║
║  │ streaming tools, and transcription apps. It's also used by   │ ║
║  │ third-party AI assistance tools.                             │ ║
║  │                                                              │ ║
║  │   [ Appeal this signal ]                                     │ ║
║  └──────────────────────────────────────────────────────────────┘ ║
║                                                                   ║
║  13:42  protected_window                             severity: high│
║  ┌──────────────────────────────────────────────────────────────┐ ║
║  │ A window with OS-level content protection was active.        │ ║
║  │ ...                                                          │ ║
║  └──────────────────────────────────────────────────────────────┘ ║
║                                                                   ║
║  ─────────────── Your data ───────────────                        ║
║                                                                   ║
║  Under GDPR / CCPA, you can request:                              ║
║    • Export all your data         [ Request export ]              ║
║    • Delete all your data         [ Request deletion ]            ║
║                                                                   ║
╚═══════════════════════════════════════════════════════════════════╝
```

## 7. Candidate appeal modal

```
 ╭─ Appeal signal: audio_loopback_session ─────────────╮
 │                                                     │
 │  Your explanation                                   │
 │  ┌───────────────────────────────────────────────┐ │
 │  │ (textarea)                                    │ │
 │  │ Please tell us what this process was and why  │ │
 │  │ it was running. Be specific — helpful appeals │ │
 │  │ reference the app name, its purpose, and any  │ │
 │  │ link to vendor documentation.                 │ │
 │  │                                               │ │
 │  └───────────────────────────────────────────────┘ │
 │                                                     │
 │  Attach evidence (optional)                         │
 │  [ + Attach screenshot, receipt, etc ]              │
 │                                                     │
 │  Review SLA: typically resolved within 2 business   │
 │  days. You'll get an email.                         │
 │                                                     │
 │  [Cancel]              [ Submit appeal ]            │
 ╰─────────────────────────────────────────────────────╯
```

## 8. Decline flow

```
 ╭─ Decline install ──────────────────────────────────╮
 │                                                    │
 │   Declining means Sentinel won't run during this   │
 │   interview. The hiring team will be notified.     │
 │                                                    │
 │   Different companies have different policies;     │
 │   declining may affect whether the interview       │
 │   proceeds. You should let your interviewer know.  │
 │                                                    │
 │   Optional note                                    │
 │   ┌─────────────────────────────────────────────┐  │
 │   │                                             │  │
 │   └─────────────────────────────────────────────┘  │
 │                                                    │
 │   [Cancel]                  [ Confirm decline ]    │
 ╰────────────────────────────────────────────────────╯
```

## 9. Interviewer live widget

Optional embedded widget (iframe or extension) in the interviewer's browser during the call.

```
 ╭─ Sentinel · live ──────────────────────────╮
 │                                             │
 │  ●  active · score 0                        │
 │                                             │
 │  No signals.                                │
 │                                             │
 │  [hide]                                     │
 ╰─────────────────────────────────────────────╯
```

Flagged mid-call:

```
 ╭─ Sentinel · live ──────────────────────────╮
 │                                             │
 │  ⚠  alert · score 80                        │
 │                                             │
 │  New: protected_window at 13:42             │
 │                                             │
 │  [view details (after call)]     [hide]     │
 ╰─────────────────────────────────────────────╯
```

## 10. Interviewer post-session email

Plain text / minimal HTML email.

```
 Subject: Sentinel report — Alex Rivera interview (Apr 18)

 Your session with Alex Rivera is complete.

 Risk tier: alert (score 80)
 Signals: 2

   • 13:42  protected_window
   • 14:02  audio_loopback_session

 The integrity team has been notified and will review.

 → Full report: https://dashboard.sentinel.example/sessions/sess_01HW...

 You can continue with your normal rubric evaluation.
```

## 11. Interviewer summary card

Shown in their dashboard home.

```
 ┌──────────────────────────────────────────────────────────┐
 │ Alex Rivera · Senior SWE · 52 min                        │
 │ Thu Apr 18 2:00 PM                         ⚠ alert  80   │
 │                                                          │
 │ 2 signals · 0 appeals                  [View full report]│
 └──────────────────────────────────────────────────────────┘
```

## 12. Dashboard landing (reviewer)

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Sentinel · Example Corp          ⌕ search   🔔 3    👤 You ▾                 ║
║ ┌────────────────────────────────────────────────────────────────────────┐   ║
║ │  Sessions   Appeals (3)   Manifests   Team   Integrations   Settings   │   ║
║ └────────────────────────────────────────────────────────────────────────┘   ║
║                                                                              ║
║  Flagged sessions                                                            ║
║  ─────────────────────────────────────────────────                           ║
║  Filter:  tier: all ▾  · date: last 7 days ▾  · reviewer: any ▾              ║
║                                                                              ║
║  ┌──────────────────────────────────────────────────────────────────────┐   ║
║  │ ⚠ critical  145  Alex Rivera · Senior SWE             Thu 2:00 PM    │   ║
║  │             2 signals · appeal submitted              [ Review ]     │   ║
║  ├──────────────────────────────────────────────────────────────────────┤   ║
║  │ ⚠ alert     95   Jordan Chen · Staff ML Eng           Thu 11:00 AM   │   ║
║  │             3 signals · no appeal                     [ Review ]     │   ║
║  ├──────────────────────────────────────────────────────────────────────┤   ║
║  │ ⚠ alert     80   Sam Park · Senior BE                 Wed 3:00 PM    │   ║
║  │             2 signals · appeal submitted              [ Review ]     │   ║
║  ├──────────────────────────────────────────────────────────────────────┤   ║
║  │ · flag      45   Pat Kim · Senior FE                  Wed 2:00 PM    │   ║
║  │             1 signal · no appeal                      [ Review ]     │   ║
║  └──────────────────────────────────────────────────────────────────────┘   ║
║                                                                              ║
║                                              [ Load more ]                   ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 13. Session list

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Sessions                                                                     ║
║ ─────────────                                                                ║
║                                                                              ║
║ Filter:   tier: all ▾   state: all ▾   date: any ▾   ⌕ search                ║
║                                                                              ║
║ ┌──────────────────────────────────────────────────────────────────────────┐ ║
║ │ Tier  Score  Candidate        Role              Interviewer    Started  │ ║
║ ├──────┼──────┼────────────────┼─────────────────┼───────────────┼────────┤ ║
║ │ ⚠150 critical Alex R.        Senior SWE        Sam J.         2h ago   │ ║
║ │ ⚠80 alert    Jordan C.       Staff ML Eng     Pat L.         5h ago   │ ║
║ │ · 45 flag    Sam P.          Senior BE        Alex N.        yesterday│ ║
║ │ ✓ 0 clean    Morgan K.       Senior FE        Jamie H.       yesterday│ ║
║ │ ...                                                                   │ ║
║ └──────────────────────────────────────────────────────────────────────────┘ ║
║                                                                              ║
║ [ < Previous ]           Page 1 of 12              [ Next > ]                ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 14. Session detail

```
╔═══════════════════════════════════════════════════════════════════════════════════╗
║  < Back to sessions                                                               ║
║                                                                                   ║
║  Session sess_01HW8ZC2XYAB...                                                     ║
║  Alex Rivera · Senior SWE · Example Corp                                          ║
║  Thu Apr 18, 2:00 PM – 2:52 PM PT                                                 ║
║                                                                                   ║
║                                        ⚠ critical  145                            ║
║                                                                                   ║
║  ─────────────────────────────────────────────────────────────────────            ║
║  Signal timeline                                                                  ║
║                                                                                   ║
║   13:42  ●  protected_window                                           +80        ║
║          │  bundle_id: com.example.cheatingapp                                    ║
║          │  signer:    Developer ID — XYZ Corp                                    ║
║          │  [View evidence]  [Mark as false positive]                             ║
║          │                                                                        ║
║   14:02  ●  audio_loopback_session                                     +70        ║
║          │  process:   Example Tool.app                                           ║
║          │  signer:    Developer ID — XYZ Corp                                    ║
║          │  [View evidence]  [Mark as false positive]                             ║
║          │                                                                        ║
║   14:23  ·  heartbeat OK (× 42 during session)                                    ║
║          │                                                                        ║
║   14:52  ·  session_end (reason: expected_end reached)                            ║
║                                                                                   ║
║  ─────────────────────────────────────────────────────────────────────            ║
║  Candidate appeal                                                                 ║
║                                                                                   ║
║  Submitted 14:58. 1 attachment.                                                   ║
║  > "The 'protected window' was 1Password unlocking for my IDE login. The        ║
║  > attached receipt confirms my 1Password subscription."                          ║
║  [Open attachment]                                                                ║
║                                                                                   ║
║  ─────────────────────────────────────────────────────────────────────            ║
║  Your decision                                                                    ║
║                                                                                   ║
║   ( ○ ) Confirmed integrity concern                                               ║
║   ( ○ ) False positive — propose allowlist update                                 ║
║   ( ● ) Inconclusive                                                              ║
║                                                                                   ║
║   Notes                                                                           ║
║   ┌───────────────────────────────────────────────────────────────────┐           ║
║   │ The 1Password explanation is plausible but the audio loopback     │           ║
║   │ signal is not explained. Escalating to hiring manager for         │           ║
║   │ discussion with candidate.                                        │           ║
║   └───────────────────────────────────────────────────────────────────┘           ║
║                                                                                   ║
║   [ Submit decision ]                                                             ║
║                                                                                   ║
╚═══════════════════════════════════════════════════════════════════════════════════╝
```

## 15. Evidence viewer

Modal opened from "View evidence" button.

```
 ╭─ Evidence: protected_window ────────────────────────────────╮
 │                                                             │
 │  Raw evidence                                               │
 │  ┌─────────────────────────────────────────────────────┐   │
 │  │ {                                                   │   │
 │  │   "window_id": "0x3f21ab",                          │   │
 │  │   "bundle_id": "com.example.cheatingapp",           │   │
 │  │   "exe_path": "/Applications/Example.app",          │   │
 │  │   "process_signer": "Developer ID — XYZ Corp",      │   │
 │  │   "layer": 1000,                                    │   │
 │  │   "bounds": [100, 200, 800, 600],                   │   │
 │  │   "sharing_state": 0,                               │   │
 │  │   "os_specific": {                                  │   │
 │  │     "macos": {                                      │   │
 │  │       "team_id": "XYZ1234567"                       │   │
 │  │     }                                               │   │
 │  │   }                                                 │   │
 │  │ }                                                   │   │
 │  └─────────────────────────────────────────────────────┘   │
 │                                                             │
 │  Matched against                                            │
 │   • denylist entry bundle-deny-042                          │
 │   • archetype pattern arch-macos-001                        │
 │                                                             │
 │  [ Copy JSON ]              [ Close ]                       │
 ╰─────────────────────────────────────────────────────────────╯
```

## 16. Appeal queue

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Appeals                                                                      ║
║ ────────                                                                     ║
║                                                                              ║
║ Filter:  status: pending ▾  · signal kind: any ▾                             ║
║                                                                              ║
║ ┌──────────────────────────────────────────────────────────────────────────┐ ║
║ │ Alex R. · protected_window · submitted 2h ago             [ Review ]     │ ║
║ │ "The 'protected window' was 1Password unlocking for my IDE login..."     │ ║
║ ├──────────────────────────────────────────────────────────────────────────┤ ║
║ │ Jordan C. · audio_loopback_session · submitted 5h ago     [ Review ]     │ ║
║ │ "I was running OBS to record a personal project; it uses loopback..."    │ ║
║ ├──────────────────────────────────────────────────────────────────────────┤ ║
║ │ ...                                                                      │ ║
║ └──────────────────────────────────────────────────────────────────────────┘ ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 17. Appeal detail

```
╔═══════════════════════════════════════════════════════════════════════════════╗
║  < Back to appeals                                                            ║
║                                                                               ║
║  Appeal from Alex Rivera                                                      ║
║  Signal: protected_window  ·  Session: sess_01HW... ·  Submitted 14:58        ║
║                                                                               ║
║  ─────────────────────────────────────────────────────────────────            ║
║  Candidate explanation                                                        ║
║                                                                               ║
║  > The 'protected window' was 1Password unlocking for my IDE login. The      ║
║  > attached receipt confirms my 1Password subscription.                       ║
║                                                                               ║
║  Attachment: 1password-receipt.pdf  [Open]                                    ║
║                                                                               ║
║  ─────────────────────────────────────────────────────────────────            ║
║  Original signal evidence                                                     ║
║                                                                               ║
║  bundle_id: com.1password.1password                                           ║
║  signer:    Developer ID — AgileBits Inc.                                     ║
║  layer:     3                                                                 ║
║                                                                               ║
║  ⚠ Notice: bundle_id matches 1Password. This bundle is on the draft           ║
║    allowlist but hasn't been published yet. Granting this appeal will also    ║
║    propose publishing the allowlist update.                                   ║
║                                                                               ║
║  ─────────────────────────────────────────────────────────────────            ║
║  Your decision                                                                ║
║                                                                               ║
║   ( ● ) Grant — this was a false positive                                     ║
║   ( ○ ) Deny                                                                  ║
║                                                                               ║
║   [x] Also propose allowlist update for com.1password.1password               ║
║                                                                               ║
║   Notes for candidate (optional)                                              ║
║   ┌─────────────────────────────────────────────────────────────────┐         ║
║   │ Thanks for the clarification. The signal has been removed from  │         ║
║   │ your session.                                                   │         ║
║   └─────────────────────────────────────────────────────────────────┘         ║
║                                                                               ║
║   [ Submit decision ]                                                         ║
║                                                                               ║
╚═══════════════════════════════════════════════════════════════════════════════╝
```

## 18. Manifest list

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Manifests                                         [ + Propose new version ]  ║
║ ─────────                                                                    ║
║                                                                              ║
║ Version 47  published   2026-04-12  by Sam J.  · 3 changes from v46          ║
║ Version 46  superseded  2026-04-05  by Alex R. · 7 changes                   ║
║ Version 45  superseded  2026-03-22  by Sam J.  · 2 changes                   ║
║                                                                              ║
║ Current (proposed)                                                           ║
║ Version 48  proposed    by Alex R. · 1 approval required · [ Review diff ]   ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 19. Manifest proposal (new)

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Propose manifest v48 (base: v47)                                             ║
║                                                                              ║
║ Rationale (shown to reviewer #2)                                             ║
║ ┌──────────────────────────────────────────────────────────────────────────┐ ║
║ │ Adding 1Password to macOS allowlist based on 4 accepted appeals.         │ ║
║ └──────────────────────────────────────────────────────────────────────────┘ ║
║                                                                              ║
║ Changes                                                                      ║
║                                                                              ║
║ [+] Allowlist (macOS)                                                        ║
║     team_id:   3PVCC58TNH                                                    ║
║     bundle_id: com.1password.1password                                       ║
║     reason:    Password manager                                              ║
║     [ Remove ]                                                               ║
║                                                                              ║
║ [+] Add another change ▾                                                     ║
║                                                                              ║
║ [ Discard ]                                         [ Submit for review ]    ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 20. Manifest diff viewer

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Manifest v48 (proposed) diff from v47                                        ║
║                                                                              ║
║ Proposed by Alex R.  ·  awaiting 1 approval                                  ║
║                                                                              ║
║ ─────────────────────────────────────────────────────────────────            ║
║ + Allowlist                                                                  ║
║   +   macos:                                                                 ║
║   +     - team_id:   3PVCC58TNH                                              ║
║   +       bundle_id: com.1password.1password                                 ║
║   +       reason:    Password manager                                        ║
║                                                                              ║
║ ─────────────────────────────────────────────────────────────────            ║
║ Signature posture                                                            ║
║                                                                              ║
║ ✓ Proposal signed by Alex R. at 2026-04-17T04:00:00Z                         ║
║ · Awaiting second reviewer approval                                          ║
║                                                                              ║
║ [ Reject ]                                          [ Approve & publish ]    ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 21. Team management

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Team                                                   [ + Invite member ]   ║
║                                                                              ║
║ ┌──────────────────────────────────────────────────────────────────────────┐ ║
║ │ Name            Email                  Role         Last seen    Actions │ ║
║ ├─────────────────┼──────────────────────┼────────────┼───────────┼────────┤ ║
║ │ Alex Rivera     alex@example.com      admin       active      ▾         │ ║
║ │ Sam Jordan      sam@example.com       reviewer    2h ago      ▾         │ ║
║ │ Pat Li          pat@example.com       interviewer yesterday   ▾         │ ║
║ │ ...                                                                     │ ║
║ └──────────────────────────────────────────────────────────────────────────┘ ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 22. Integration management

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Integrations                                       [ + New integration ]     ║
║                                                                              ║
║ ┌──────────────────────────────────────────────────────────────────────────┐ ║
║ │ CoderPad                                                         active  │ ║
║ │ Created Mar 2, 2026 · 847 sessions this month                            │ ║
║ │ SDK token: sk_live_****...***abc   [ Rotate ]                            │ ║
║ │ URL patterns:                                                            │ ║
║ │   https://app.coderpad.io/sandboxes/*                                    │ ║
║ │   https://app.coderpad.io/interview/*                                    │ ║
║ │   [ Edit patterns ]                                                      │ ║
║ ├──────────────────────────────────────────────────────────────────────────┤ ║
║ │ HackerRank                                                       active  │ ║
║ │ ...                                                                      │ ║
║ └──────────────────────────────────────────────────────────────────────────┘ ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 23. Calendar integration setup

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Connect a calendar                                                           ║
║                                                                              ║
║  ┌───────────────────────────────────────────────────────────────────────┐   ║
║  │ Google Workspace                                                      │   ║
║  │                                                                       │   ║
║  │ Sentinel reads calendar events from users you select. We only read    │   ║
║  │ events (no write access). We only see events that include an          │   ║
║  │ external attendee (i.e., likely interviews).                          │   ║
║  │                                                                       │   ║
║  │ [ Connect Google Workspace ]                                          │   ║
║  │                                                                       │   ║
║  ├───────────────────────────────────────────────────────────────────────┤   ║
║  │ Microsoft 365                                                         │   ║
║  │ [ Connect ]                                                           │   ║
║  │                                                                       │   ║
║  ├───────────────────────────────────────────────────────────────────────┤   ║
║  │ Apple / iCal (advanced)                                               │   ║
║  │ Provide a signed iCal URL.                                            │   ║
║  │ [ Configure ]                                                         │   ║
║  └───────────────────────────────────────────────────────────────────────┘   ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 24. Settings — thresholds

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Score thresholds                                                             ║
║                                                                              ║
║ Adjust when a session moves between tiers.                                   ║
║                                                                              ║
║   clean → flag     at score  [ 40   ]                                        ║
║   flag  → alert    at score  [ 80   ]                                        ║
║   alert → critical at score  [ 100  ]                                        ║
║                                                                              ║
║ ⚠  Lowering thresholds increases false-positive rate. See docs.              ║
║                                                                              ║
║ Notifications                                                                ║
║                                                                              ║
║ Notify me on ...                                                             ║
║   [x] session ended with score ≥ flag                                        ║
║   [x] session crossed into alert mid-call                                    ║
║   [ ] every appeal submitted                                                 ║
║                                                                              ║
║ Channels                                                                     ║
║   [x] email                                                                  ║
║   [x] Slack (configured: #interviews-integrity)    [ Edit ]                  ║
║   [ ] custom webhook                                                         ║
║                                                                              ║
║ [ Save changes ]                                                             ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 25. Billing

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Billing                                                                      ║
║                                                                              ║
║ Current plan: Team · $1,500/month                                            ║
║                                                                              ║
║ ┌──────────────────────────────────────────────────────────────────────────┐ ║
║ │ Usage this period (Apr 1 - Apr 30)                                       │ ║
║ │                                                                          │ ║
║ │ Sessions:    847 / 1,000  ███████████████▒▒▒▒  85%                       │ ║
║ │                                                                          │ ║
║ │ Signals:     2,341                                                       │ ║
║ └──────────────────────────────────────────────────────────────────────────┘ ║
║                                                                              ║
║ Invoices                                                                     ║
║ ┌──────────────────────────────────────────────────────────────────────────┐ ║
║ │ Apr 1      $1,500.00   paid     [ Invoice ] [ Receipt ]                  │ ║
║ │ Mar 1      $1,500.00   paid     [ Invoice ] [ Receipt ]                  │ ║
║ │ Feb 1      $1,500.00   paid     [ Invoice ] [ Receipt ]                  │ ║
║ └──────────────────────────────────────────────────────────────────────────┘ ║
║                                                                              ║
║ [ Change plan ]   [ Manage payment method ]   [ Contact sales ]              ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## 26. Sign-in

```
 ┌──────────────────────────────────────────────┐
 │                                              │
 │    Sentinel                                  │
 │    Interview integrity                       │
 │                                              │
 │    Sign in with...                           │
 │                                              │
 │    [ Continue with Google Workspace ]        │
 │    [ Continue with Microsoft ]               │
 │    [ Continue with Okta ]                    │
 │    [ Continue with SSO (other) ]             │
 │                                              │
 │    Or: [ Send a sign-in link to my email ]   │
 │                                              │
 │    New to Sentinel?   [ Start a trial ]      │
 │                                              │
 └──────────────────────────────────────────────┘
```

## 27. Ops console (internal)

Separate subdomain: `ops.sentinel.example`. Only accessible to Sentinel staff.

```
╔══════════════════════════════════════════════════════════════════════════════╗
║ Ops · Sentinel                                                               ║
║ ──────                                                                       ║
║                                                                              ║
║  Customers (42)     Manifests     Fleet health     Key ceremonies            ║
║                                                                              ║
║  Customers                                                                   ║
║  ┌──────────────────────────────────────────────────────────────────────┐    ║
║  │ Org                         Plan       MAU       Sessions/mo  Flags  │    ║
║  ├─────────────────────────────┼──────────┼─────────┼──────────────┼────┤    ║
║  │ Example Corp                team      127       847           12   │    ║
║  │ Other Inc                   starter   12        87            2    │    ║
║  │ ...                                                                  │    ║
║  └──────────────────────────────────────────────────────────────────────┘    ║
║                                                                              ║
║  Fleet health                                                                ║
║  ┌──────────────────────────────────────────────────────────────────────┐    ║
║  │ Helper versions distribution                                         │    ║
║  │  v1.0.3  ████████████████████ 78%                                    │    ║
║  │  v1.0.2  ████                 15%                                    │    ║
║  │  v1.0.1  ██                    7%                                    │    ║
║  │                                                                      │    ║
║  │ Signal ingest: 42 signals/sec (p99 138ms)                           │    ║
║  │ Manifest fetch errors: 0.01% last 24h                               │    ║
║  └──────────────────────────────────────────────────────────────────────┘    ║
║                                                                              ║
║  Alerts                                                                      ║
║  ✓ All systems nominal.                                                      ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```
