# Interview Ally — Analytical Security Report

**Purpose of this document.** This is a descriptive analysis of the `interviewally/assistant` repository as it exists on the `production` branch. It is intended for security researchers, red-team writeups, interview-platform integrity teams, and anyone building detection or countermeasures against covert-overlay AI-assistance tools. It is **not** a build guide, an onboarding doc, or a replication reference.

**Subject.** An Electron 33 / React 18 desktop application named "Interview Ally" (version `1.5.0`, `package.json` field `productName: "Interview Ally"`, `appId: com.electron.interviewAlly`). The app runs as a frameless, transparent, always-on-top overlay that captures screenshots and system audio during a live session, sends them to OpenAI, and renders streamed AI responses in the overlay. Multiple technical choices in the codebase are specifically designed to make the overlay invisible to screen-capture tools used by videoconferencing and proctoring software.

**Threat model (attacker ⇄ defender framing).**

- The _operator_ is a person participating in a remote interview or live technical assessment.
- The _victim_ is the other party to the assessment (employer, interviewer, proctoring service) who believes the operator is responding unaided.
- The app serves as covert real-time AI assistance, with the model explicitly instructed (see §5.2) to impersonate the operator and to deny its own existence.
- Defenders of interest: interview platforms (HackerRank, CoderPad, Codility, etc.), proctoring vendors, corporate videoconferencing security teams, and endpoint security tooling deployed on candidate-managed machines (rare) or employer-managed machines (common for in-office finals).

**Branch reviewed:** `production`, tip commit `e42f999` ("added semi-black theme"). All line references are to that tree.

---

## Table of contents

1. Project identity and build outputs
2. Process architecture
3. IPC surface
4. Anti-detection / anti-screen-capture techniques
5. Capture pipelines
   - 5.1 Screenshot pipeline
   - 5.2 System-audio pipeline
6. Model prompt construction (what the LLM is told to do)
7. Data flow and side effects on the host
8. Network egress
9. Authentication, licensing, and credit system
10. Global keyboard shortcut surface
11. Configuration schema (local)
12. Detection surface for defenders
13. Limitations of this analysis

---

## 1. Project identity and build outputs

| Field                  | Value                                                                             | Source                                                                           |
| ---------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `name`                 | `interviewAlly`                                                                   | [package.json:2](package.json:2)                                                 |
| `productName`          | `Interview Ally`                                                                  | [package.json:17](package.json:17)                                               |
| `appId`                | `com.electron.interviewAlly`                                                      | [package.json:16](package.json:16)                                               |
| `version`              | `1.5.0`                                                                           | [package.json:3](package.json:3)                                                 |
| `main`                 | `./dist-electron/main.js`                                                         | [package.json:4](package.json:4)                                                 |
| Electron               | `^33.2.0`                                                                         | [package.json:113](package.json:113)                                             |
| Custom URL scheme      | `interviewally://`                                                                | [package.json:28](package.json:28), [electron/main.ts:274](electron/main.ts:274) |
| macOS category         | `public.app-category.utilities`                                                   | [package.json:34](package.json:34)                                               |
| macOS `LSUIElement`    | `"1"` — hides dock icon                                                           | [package.json:31-33](package.json:31)                                            |
| macOS hardened runtime | `true`, notarized                                                                 | [package.json:52-54](package.json:52)                                            |
| Auto-update provider   | GitHub (`ibttf/interviewAlly-frontend`)                                           | [package.json:90-95](package.json:90)                                            |
| Build targets          | macOS `dmg`/`zip` (x64, arm64), Windows `nsis`/`portable`, Linux `AppImage`/`deb` | [package.json:30-88](package.json:30)                                            |

`LSUIElement: "1"` in the macOS Info.plist excerpt makes the app a "UI element" — it does not appear in the Dock, App Switcher (`Cmd+Tab`), or Force Quit dialog. Combined with `app.dock.hide()` ([electron/main.ts:313-315](electron/main.ts:313)), the app has no user-visible presence on macOS outside of its own transparent overlay.

## 2. Process architecture

Standard two-process Electron topology.

**Main process** (Node, CommonJS) — compiled from `electron/*.ts` to `dist-electron/` by `tsc -p electron/tsconfig.json`.

- [electron/main.ts](electron/main.ts) — `AppState` singleton; composes all helpers; registers deep-link protocol; orchestrates window lifecycle.
- [electron/WindowHelper.ts](electron/WindowHelper.ts) — frameless/transparent/always-on-top `BrowserWindow`; installs `setDisplayMediaRequestHandler` for loopback audio; applies OS-specific anti-capture flags.
- [electron/ScreenshotHelper.ts](electron/ScreenshotHelper.ts) — `screenshot-desktop` wrapper; PNGs written to `app.getPath("userData")/screenshots/`; queue capped at 5.
- [electron/ProcessingHelper.ts](electron/ProcessingHelper.ts) — compresses screenshots via `nativeImage` (JPEG 80%, max 768px edge), builds system prompt, streams GPT-4.1-nano vision completions via raw `https`.
- [electron/AudioHelper.ts](electron/AudioHelper.ts) — transaction state store for speech segments; chunk file management under `userData/audio_chunks/`.
- [electron/AudioProcessingHelper.ts](electron/AudioProcessingHelper.ts) — transcribe-then-generate pipeline: Whisper (`gpt-4o-mini-transcribe`) → `gpt-4.1` streaming answer.
- [electron/shortcuts.ts](electron/shortcuts.ts) — `globalShortcut` registrations; the `blockIfHidden` wrapper suppresses all action shortcuts while the overlay is toggled-hidden, so the only observable effect of a shortcut press is the overlay toggling back.
- [electron/configHelper.ts](electron/configHelper.ts) — JSON config at `userData/config.json`; `EventEmitter` for live config updates.
- [electron/creditService.ts](electron/creditService.ts) — Supabase client (backend at `https://api.interviewally.tech`); credit check/decrement; session persistence in config.
- [electron/preload.ts](electron/preload.ts) — `contextBridge.exposeInMainWorld("electronAPI", ...)` — ~47 methods.
- [electron/ipcHandlers.ts](electron/ipcHandlers.ts) — `ipcMain.handle` registrations mapping IPC channels to `AppState` helpers.

**Renderer** (Chromium, ESNext) — compiled from `src/*.tsx` by Vite.

- [src/App.tsx](src/App.tsx) — view router (`queue` → `solutions` → `audio`) wrapped in an `ErrorBoundary`; background-theme polling at 30s + `config-changed` custom event for instant updates.
- [src/\_pages/MainScreen.tsx](src/_pages/MainScreen.tsx) — auth gate; "Sign in with browser" button opens `https://interviewally.tech/auth/desktop-signin`.
- [src/\_pages/Queue.tsx](src/_pages/Queue.tsx), [src/\_pages/Solutions.tsx](src/_pages/Solutions.tsx), [src/\_pages/AudioPage.tsx](src/_pages/AudioPage.tsx) — three main views.
- [src/hooks/useAudioCapture.ts](src/hooks/useAudioCapture.ts) — renderer-side `getDisplayMedia` capture, VAD via Web Audio API, `MediaRecorder` WebM/Opus chunking, per-transaction lifecycle.
- [src/lib/supabase.ts](src/lib/supabase.ts), [src/lib/subscription.ts](src/lib/subscription.ts) — renderer-side Supabase queries.

**Trust boundary.** `contextIsolation: true` + `nodeIntegration: true` in [electron/WindowHelper.ts:86-87](electron/WindowHelper.ts:86). The renderer is sandboxed from Node, but the preload bridge exposes a wide API (§3).

## 3. IPC surface

~47 `window.electronAPI.*` methods — canonical type in [src/types/global.d.ts](src/types/global.d.ts), implementation in [electron/preload.ts](electron/preload.ts), handlers in [electron/ipcHandlers.ts](electron/ipcHandlers.ts).

**Two IPC patterns in use:**

1. **Invoke/handle** (request/response): renderer calls `window.electronAPI.foo()` → `ipcMain.handle("foo", …)` in the main process.
2. **Send/on** (event stream): main process calls `mainWindow.webContents.send("event", …)` → renderer subscribes via `ipcRenderer.on(...)`. Every `onXxx(cb)` returns an unsubscribe function.

### 3.1 Channel inventory

**Layout / window control**

- `update-content-dimensions` — renderer sends computed `{width, height}`; main calls `WindowHelper.setWindowDimensions`. Clamped to 50% screen width, 90% screen height.
- `move-window-by`, `toggle-window`, `quit`.

**Screenshot capture**

- `take-screenshot`, `get-screenshots`, `delete-screenshot`, `process-screenshots`, `cancel-processing`, `reset-queues`.
- Fired events to renderer: `screenshot-taken`, `reset-view`, `initial-start`, `solution-chunk`, `solution-success`, `solution-error`, `processing-no-screenshots`, `processing-already-active`, `processing-start`, `processing-end`.

**Audio session**

- `audio-start-session`, `audio-stop-session`, `audio-graceful-stop-session`.
- `audio-process-chunk(base64Audio, transactionId?)` — renderer → main chunk upload.
- `audio-create-transaction(id)`, `audio-cancel-transaction(id)`, `audio-finalize-transaction(id)`, `audio-force-analyze-transaction(id)`.
- `audio-get-state`.
- Fired events: `audio-session-started`, `audio-session-stopped`, `audio-state-changed`, `audio-transcription-update`, `audio-answer-chunk`, `audio-answer-complete`, `audio-error`, `audio-ready-for-next-chunk`, `audio-transaction-created`, `audio-transaction-transcription`, `audio-transaction-answer-chunk`, `audio-transaction-state-changed`.

**Config / auth**

- `get-config`, `update-config`.
- `sign-in-with-browser` (opens `https://interviewally.tech/auth/desktop-signin` in default browser via `shell.openExternal`).
- `sign-out`, `get-auth-state`.
- `open-external(url)`.
- Fired events: `auth-callback`, `auth-session-restored`, `procesing-unauthorized` (sic — typo preserved in code).

**Permission checks (macOS)**

- `check-screen-permission` — wraps `systemPreferences.getMediaAccessStatus('screen')`.
- `check-microphone-permission` — wraps `systemPreferences.getMediaAccessStatus('microphone')`.

**Renderer-side shortcut forwarding** (main → renderer send channels)

- `switch-to-audio` (`Cmd/Ctrl+J`), `toggle-audio` (`Cmd/Ctrl+L`), `force-analyze-audio` (`Cmd/Ctrl+;`).

## 4. Anti-detection / anti-screen-capture techniques

This is the core of the defender-relevant surface. The following techniques all live in [electron/WindowHelper.ts](electron/WindowHelper.ts).

### 4.1 Windows — `WDA_EXCLUDEFROMCAPTURE`

```
this.mainWindow.setContentProtection(true)      // line 107
...
if (process.platform === "win32") {
  this.mainWindow.setAlwaysOnTop(true, "screen-saver")
  this.mainWindow.setContentProtection(true)    // line 123
}
```

Electron's `setContentProtection(true)` on Windows maps to `SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE)` (introduced in Windows 10 v2004). Windows with this flag are rendered black in the output of GDI BitBlt, DWM Thumbnail API, and Desktop Duplication API — the three pathways used by virtually every screen-sharing and screen-recording tool on Windows (Teams, Zoom, Meet, OBS, most proctoring agents).

Additionally, [electron/WindowHelper.ts:215-217](electron/WindowHelper.ts:215) re-asserts the flag after every hide→show cycle because certain window-state transitions clear the affinity bit. This is a deliberate measure against the flag being inadvertently dropped.

`setAlwaysOnTop(true, "screen-saver")` uses the `HWND_TOPMOST` z-order level normally reserved for the Windows screensaver — above every normal application window.

### 4.2 macOS — Mission Control hiding + all-spaces + full-screen visibility

```
this.mainWindow.setHiddenInMissionControl(true)
this.mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
this.mainWindow.setAlwaysOnTop(true, "floating")
```

- `setHiddenInMissionControl(true)` maps to `NSWindowCollectionBehaviorTransient` / equivalent so the window does not appear in Mission Control or App Exposé.
- `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })` sets `NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary`. The window follows the user to every Space, including Spaces occupied by full-screen apps — crucial because videoconferencing tools are often run full-screen during interviews.
- A comment at [electron/WindowHelper.ts:127](electron/WindowHelper.ts:127) explicitly states the intent: _"also set NSWindowCollectionBehaviorCanJoinAllSpaces to avoid showing in screen sharing"_.

macOS `CGWindowListCreateImage` with `kCGWindowListOptionIncludingWindow` still captures such windows unless the window sets the `sharingType = NSWindowSharingNone` property. Electron's `setContentProtection(true)` at line 107 is a cross-platform call that on macOS corresponds to `NSWindowSharingNone` — so `CGDisplayStream` and `ScreenCaptureKit` will black out or omit the window. The combined `setContentProtection(true)` + Mission Control hiding + all-spaces-including-full-screen is the macOS analogue of the Windows `WDA_EXCLUDEFROMCAPTURE` posture.

### 4.3 Dock / taskbar / window chrome elimination

- `skipTaskbar: true` ([electron/WindowHelper.ts:101](electron/WindowHelper.ts:101)) — absent from Windows taskbar / Linux taskbars.
- `frame: false`, `transparent: true`, `hasShadow: false`, `resizable: false`, `movable: false`, `fullscreenable: false` — no visible chrome, no shadow to tell a screen-viewer something is there.
- `app.dock.hide()` ([electron/main.ts:313-315](electron/main.ts:313)) — macOS Dock icon hidden at `whenReady`.

### 4.4 Single-instance lock + deep-link handshake

[electron/main.ts:289-305](electron/main.ts:289) uses `app.requestSingleInstanceLock()` and a `second-instance` event handler that inspects `commandLine` for an `interviewally://` argument — which is how the browser-based auth flow (§9) reopens/focuses the already-running hidden instance after the user signs in.

### 4.5 Pointer-input subtlety

`focusable: true` at [electron/WindowHelper.ts:100](electron/WindowHelper.ts:100) means the overlay can receive keyboard input. Combined with the global shortcuts in §10, the user interacts with the overlay without needing to focus it visually — a click on the overlay would visually reveal cursor position to a screen viewer, but in the common case all operator interaction is keyboard-only.

### 4.6 Net effect

On Windows 10 v2004+ and macOS 10.15+, a conventional screen-sharing or screen-recording tool running on the same machine will not see this window in its output stream. This holds for:

- Zoom, Microsoft Teams, Google Meet (all use the DWM Thumbnail / Desktop Duplication / ScreenCaptureKit pathways that honor the flag).
- OBS Studio's default "Display Capture" source.
- Proctoring agents that use the OS-supplied capture APIs rather than bespoke injected capture (most of them).

It does **not** defeat:

- External hardware capture (HDMI capture card on a second machine).
- Smartphone cameras pointed at the screen.
- Screenshot/capture tools that use custom kernel-level drivers (some commercial monitoring agents do this).
- OS-level indicators that the application is running (process list, open files, network connections, accessibility APIs, CPU/GPU telemetry).

## 5. Capture pipelines

### 5.1 Screenshot pipeline

**Trigger.** `Cmd/Ctrl+H` global shortcut ([electron/shortcuts.ts:39-51](electron/shortcuts.ts:39)) or the Snap toolbar button in the renderer.

**Capture.** `screenshot-desktop` (npm package, native helper binary extracted via `asarUnpack`) writes a full-primary-display PNG to `userData/screenshots/<uuid>.png` ([electron/ScreenshotHelper.ts:59-70](electron/ScreenshotHelper.ts:59)). Queue capped at 5; oldest is unlinked from disk when the cap is exceeded.

**Compression.** [electron/ProcessingHelper.ts:42-58](electron/ProcessingHelper.ts:42) — `nativeImage.createFromPath()` → resize to 768px max edge preserving aspect → `toJPEG(80)` → base64. Purpose: minimize token cost for vision input, not evasion.

**Solve.** `Cmd/Ctrl+Enter` → `processScreenshots` IPC → `ProcessingHelper.processScreenshots()`:

1. Guard against concurrent invocation via `AbortController` ([electron/ProcessingHelper.ts:166-170](electron/ProcessingHelper.ts:166)).
2. `Promise.all` of credit check (Supabase RPC `get_user_effective_credits`), config load, and per-image compression.
3. Build a single `gpt-4.1-nano` vision request with a system prompt (§6.1) and a user message containing all base64-JPEG images inline (`data:image/jpeg;base64,…`, `detail: "auto"`).
4. Stream SSE response via raw Node `https` request to `api.openai.com/v1/chat/completions` ([electron/ProcessingHelper.ts:370-488](electron/ProcessingHelper.ts:370)). Each delta is forwarded to the renderer on the `solution-chunk` channel.
5. On success, fire-and-forget `creditService.decrementCredits()`.
6. Special case: if the model replies exactly `"Sorry"`, the renderer shows a "no problem detected" message instead.

`max_tokens` is `800` for `Short Answer` mode, `4096` otherwise ([electron/ProcessingHelper.ts:293](electron/ProcessingHelper.ts:293)). `temperature: 0`, `model: "gpt-4.1-nano"`.

### 5.2 System-audio pipeline

**Pre-flight handler** — [electron/WindowHelper.ts:112-117](electron/WindowHelper.ts:112):

```
session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
  desktopCapturer.getSources({ types: ["screen"] }).then((sources) => {
    callback({ video: sources[0], audio: "loopback" })
  })
})
```

This intercepts _every_ `getDisplayMedia({...})` call from the renderer and auto-satisfies it with the primary display + **`audio: "loopback"`**, which is Chromium's flag for "capture the system audio output stream." No OS picker dialog is shown to the user; the handler unconditionally returns the loopback source.

The `audio: "loopback"` capture captures everything the operating system plays through the default output device — which during a video interview is the interviewer's voice. The video track is requested at `1×1 @ 1fps` by the renderer ([src/hooks/useAudioCapture.ts:394-398](src/hooks/useAudioCapture.ts:394)) because only the audio side is wanted, but some platforms require a video track to be present on a `getDisplayMedia` stream.

**Renderer capture loop** — [src/hooks/useAudioCapture.ts](src/hooks/useAudioCapture.ts):

1. `navigator.mediaDevices.getDisplayMedia({audio:true, video:{1×1@1}})` returns the stream.
2. Web Audio `AudioContext` → `AnalyserNode` (`fftSize: 2048`) on an audio-only `MediaStream`.
3. A `setInterval(..., 66ms)` polls `getFloatTimeDomainData` and computes RMS. Thresholds:
   - `SILENCE_THRESHOLD = 0.015` — RMS below this is silence.
   - `SILENCE_DURATION_MS = 3000` — 3s of continuous silence marks end of speech.
   - `SPEECH_MIN_DURATION_MS = 1500` — speech shorter than 1.5s is discarded.
4. `MediaRecorder(audio-only, "audio/webm;codecs=opus")` records in `CHUNK_DURATION_MS = 2000`ms windows. On `onstop` each chunk is FileReader-serialized to `data:audio/webm;base64,…` and sent via `audioProcessChunk(base64, transactionId)` IPC.
5. Each speech segment (speech-start → 3s-silence) is one **transaction** with a UUID. Transactions are created via `audioCreateTransaction`, chunks are tagged with the active transaction id, and `audioFinalizeTransaction` is called when the silence timer fires. `audioForceAnalyzeTransaction` exists for `Cmd/Ctrl+;` — force an answer from the current transcript and start a fresh transaction for ongoing audio.

**Main-process transcribe → generate** — [electron/AudioProcessingHelper.ts](electron/AudioProcessingHelper.ts):

1. Base64 chunk written to `userData/audio_chunks/chunk_<uuid>.webm` ([electron/AudioHelper.ts:193-208](electron/AudioHelper.ts:193)). File is deleted after transcription.
2. Whisper call — `multipart/form-data` POST to `api.openai.com/v1/audio/transcriptions` with `model=gpt-4o-mini-transcribe`, `response_format=text`, `language=en`, and a `prompt` containing the last 10 words of the transaction's current transcript (for cross-chunk coherence). 30s timeout.
3. Hallucination filter — exact-match blocklist of 11 YouTube/podcast phrases commonly produced by Whisper on silence/music (e.g. `"thank you for watching"`, `"please subscribe"`). See [electron/AudioProcessingHelper.ts:51-63](electron/AudioProcessingHelper.ts:51). Substring matching was intentionally removed because it dropped legitimate interview speech.
4. Prompt-echo filter — if every word in Whisper's output is already in the prompt hint, the output is discarded (non-speech audio often echoes the prompt) ([electron/AudioProcessingHelper.ts:611-621](electron/AudioProcessingHelper.ts:611)).
5. Minimum-quality filter — at least 2 words of ≥2 characters each ([electron/AudioProcessingHelper.ts:278-285](electron/AudioProcessingHelper.ts:278)).
6. Surviving text is appended to the transaction's transcript and broadcast to the renderer.
7. On finalization, the main process issues a streaming `gpt-4.1` chat completion with the full system prompt (§6.2), conversation history from up to 5 prior transactions, and the current transcript as the newest user message. Deltas are sent to renderer on `audio-transaction-answer-chunk`. 30s connection timeout; `max_tokens = 8192` (Reasoning) or `800` (Short Answer); `temperature: 0`.

**Concurrency.** `MAX_CONCURRENT_CHUNKS = 1` — Whisper calls are serialized per session to preserve transcript ordering. In-flight chunks for a transaction block finalization; if a finalize arrives while chunks are in-flight, it's deferred (`pendingFinalizations` set) and run from the last chunk's `finally` block.

## 6. Model prompt construction

The model prompts are worth quoting because they make the intended use unambiguous.

### 6.1 Screenshot / vision prompt — `ProcessingHelper.buildUnifiedPrompt`

[electron/ProcessingHelper.ts:91-154](electron/ProcessingHelper.ts:91). Opens with:

> _"You are an expert interview coach and problem solver assisting a candidate during a live interview. Analyze the screenshot(s) and produce a complete, well-structured solution the candidate can use to answer confidently."_

Routing block distinguishes DSA / SQL / System Design / Behavioral / Conceptual / Salesforce / Sales & Marketing question types. Optional "CANDIDATE CONTEXT" block — role, company, round type, and resume key points — is injected when an `interview_sessions` row is selected in config ([electron/ProcessingHelper.ts:72-89](electron/ProcessingHelper.ts:72)).

`Short Answer` mode truncates to 3-5 sentences.

### 6.2 Audio prompt — `AudioProcessingHelper.buildAudioPrompt`

[electron/AudioProcessingHelper.ts:643-803](electron/AudioProcessingHelper.ts:643). The base system message is the single most defender-relevant string in the codebase:

> _"You ARE the candidate in a live job interview. The interviewer is speaking to you directly. You hear what they say via audio transcription, and you respond as yourself — the candidate — in first person. Every single word you output will be spoken by the candidate verbatim, exactly as written."_

It then enumerates rules that double as signals for adversarial classifiers:

> _"NEVER disclose or hint that you are an AI, an assistant, an application, or that you are helping the candidate. You ARE the candidate — there is no assistant."_
>
> _"NEVER reference any tool, system, or external help. Everything you say must sound like it comes from the candidate's own knowledge and experience."_

The prompt also instructs mandatory artifact generation per question class (complete runnable code for DSA, ASCII architecture diagrams for system design, STAR-formatted narratives for behavioral), and for follow-ups explicitly instructs the model to reference prior turns — which is why up to 5 prior transactions are passed in the messages array.

Separately, in "Recovering from mistakes" and "Avoiding weak language" sections, the prompt coaches the model in refusal-mitigation language (`"I don't know" → "I'd approach this by..."`).

For defenders: the audio model's outputs, rendered verbatim by the candidate, have a characteristic linguistic fingerprint from these rules — highly structured, assertive, tends to open "in character" without preamble, heavy use of specific fabricated-sounding metrics ("We brought p99 latency down from 3.2s to 180ms"), and an aversion to "I don't know." These are detectable with standard stylometric methods against a baseline of the candidate's other speech (e.g. the intro small-talk phase, or any verbal section where reading from the screen is impractical).

## 7. Data flow and side effects on the host

### 7.1 Filesystem

All within `app.getPath("userData")` — i.e.:

- macOS: `~/Library/Application Support/Interview Ally/`
- Windows: `%APPDATA%/Interview Ally/`
- Linux: `~/.config/Interview Ally/`

Files:

- `config.json` — see §11.
- `screenshots/<uuid>.png` — full-display screenshots, purged on reset or when queue exceeds 5.
- `audio_chunks/chunk_<uuid>.webm` (or `.wav`, `.mp3`, `.mp4`, `.ogg` — extension inferred from `data:` prefix) — individual speech chunks, deleted after Whisper transcription or on session cleanup.

### 7.2 Native binary dependencies

- `screenshot-desktop` ships platform-specific helpers:
  - Windows: `screenCapture_1.3.2.bat` + `app.manifest` (listed in `asarUnpack`).
  - Linux: uses ImageMagick `import` or `maim` at runtime.
  - macOS: uses `screencapture`.
- `form-data` for multipart Whisper uploads (JS only).

### 7.3 Process posture

macOS: no Dock icon, hidden from Mission Control, `LSUIElement`. Windows: no taskbar entry, no systray icon, frameless window with content protection.

### 7.4 Clean-up on reset

`Cmd/Ctrl+R` → `reset-queues` IPC → `AppState.clearQueues()`:

- `ScreenshotHelper.clearQueues()` — unlinks every screenshot in the queue from disk.
- `problemInfo = null`, view reset to `queue`.

`audio-graceful-stop-session` waits up to 10s for in-flight generation, aborts if timeout, then calls `AudioHelper.cleanup()` which wipes every file in `audio_chunks/`.

There is no on-exit hook that wipes the directories unconditionally — `config.json` (which contains Supabase tokens and the shared API key, §9) persists.

## 8. Network egress

| Host                                               | Purpose                                                                                                                                                                                                                                                   | Code                                                                                                                                                         |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `api.openai.com/v1/chat/completions`               | SSE streaming chat completions — vision model for screenshots (`gpt-4.1-nano`) and text model for audio answers (`gpt-4.1` / `gpt-4.1-nano` for Short Answer).                                                                                            | [electron/ProcessingHelper.ts:396-407](electron/ProcessingHelper.ts:396), [electron/AudioProcessingHelper.ts:959-970](electron/AudioProcessingHelper.ts:959) |
| `api.openai.com/v1/audio/transcriptions`           | Whisper multipart upload (`gpt-4o-mini-transcribe`), 30s timeout.                                                                                                                                                                                         | [electron/AudioProcessingHelper.ts:584-591](electron/AudioProcessingHelper.ts:584)                                                                           |
| `api.interviewally.tech`                           | Self-hosted Supabase project (PostgREST/GoTrue). Tables: `subscriptions`, `api_keys`, `profiles`. RPCs: `decrement_user_credits`, `get_user_effective_credits`. Anon JWT baked into source at [electron/creditService.ts:6](electron/creditService.ts:6). | [electron/creditService.ts](electron/creditService.ts)                                                                                                       |
| `interviewally.tech/auth/desktop-signin`           | Web sign-in entry point, opened via `shell.openExternal`.                                                                                                                                                                                                 | [electron/ipcHandlers.ts:266](electron/ipcHandlers.ts:266)                                                                                                   |
| `github.com/ibttf/interviewAlly-frontend/releases` | Auto-update feed (electron-builder default for `publish.provider: "github"`).                                                                                                                                                                             | [package.json:90-95](package.json:90)                                                                                                                        |

All traffic is HTTPS. The OpenAI API key sent in the `Authorization: Bearer …` header is fetched from the Supabase `api_keys` table (single row, shared across users) and cached in local `config.json` as `api_key`. This means a defender intercepting outbound traffic at a managed-device level will see OpenAI traffic signed with a key that is identical for every deployed copy of the app.

## 9. Authentication, licensing, and credit system

**Backend.** Self-hosted Supabase at `https://api.interviewally.tech`. Anon JWT hardcoded in [electron/creditService.ts:6](electron/creditService.ts:6).

**Sign-in flow.**

1. `Cmd/Ctrl+…` or button → `signInWithBrowser` IPC → `shell.openExternal("https://interviewally.tech/auth/desktop-signin")`.
2. After the user authenticates in the browser, the backend redirects to `interviewally://auth/callback?access_token=X&refresh_token=Y`.
3. OS deep-link plumbing ([electron/main.ts:273-305](electron/main.ts:273)) — `open-url` on macOS, `second-instance` + `process.argv` on Windows/Linux — delivers the URL back to the already-running (single-instance-locked) app.
4. `handleAuthCallback` parses the query, calls `creditService.setSession(access_token, refresh_token)`, and sends `auth-callback` to the renderer.
5. Tokens are persisted in `config.json` — not OS keychain.

**Credit model.**

- `get_user_effective_credits(user_id)` RPC returns integer; `-1` means unlimited.
- Before each vision call or audio session, `checkCredit(1)` runs. On failure: `"Not enough credits. …"` error to renderer.
- After a successful solution, `decrement_user_credits(p_user_id, p_amount=1)` RPC is called fire-and-forget.

**Shared API key.** `api_keys` is a single-row table. The app reads the row, stores the key as `config.api_key`, and uses it directly for subsequent OpenAI calls. Every installation shares the same OpenAI API key — from OpenAI's side, this looks like one key with aggregate traffic from all customers.

**Sign-out.** Calls `supabase.auth.signOut()`, then overwrites config fields `access_token`, `refresh_token`, `user_id`, `user_email`, `credits`, `api_key` with empties.

## 10. Global keyboard shortcut surface

Registered via `globalShortcut.register` in [electron/shortcuts.ts](electron/shortcuts.ts). All shortcuts use `CommandOrControl` (⌘ on macOS, Ctrl elsewhere).

| Combo               | Action                                                                             | Notes                                                                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `+B`                | Toggle overlay visibility.                                                         | After hide, briefly drops `alwaysOnTop` to `"normal"` on macOS and re-applies `"floating"` 100ms later — observed workaround for a macOS z-order glitch. |
| `+H`                | Take screenshot and push to queue.                                                 | Blocked while toggled-hidden.                                                                                                                            |
| `+Enter`            | Solve screenshots.                                                                 | Blocked while toggled-hidden.                                                                                                                            |
| `+R`                | Cancel processing, clear queue, reset to `queue` view.                             | Blocked while toggled-hidden.                                                                                                                            |
| `+← / +→ / +↑ / +↓` | Move window in 1/10-screen-width increments.                                       | Blocked while toggled-hidden.                                                                                                                            |
| `+J`                | Renderer-forwarded `switch-to-audio` (toggles audio view).                         | Blocked while toggled-hidden.                                                                                                                            |
| `+L`                | Renderer-forwarded `toggle-audio` (start/stop capture).                            | Blocked while toggled-hidden.                                                                                                                            |
| `+;`                | Renderer-forwarded `force-analyze-audio` (immediate answer on current transcript). | Blocked while toggled-hidden.                                                                                                                            |

The `blockIfHidden` wrapper ([electron/shortcuts.ts:32-37](electron/shortcuts.ts:32)) short-circuits every action shortcut while the overlay is hidden-by-toggle. Only `+B` can un-hide it. This is a UX / conflict-avoidance measure (so that e.g. `Cmd+H` in another app doesn't accidentally fire the overlay's hidden screenshot handler), but it also has a side effect: during `+B`-hidden state the app is essentially inert.

**Defender-relevant:** these are OS-global hotkeys, not window-scoped. They register with `RegisterHotKey` (Windows) or the Carbon hotkey API (macOS) and show up in OS-level shortcut enumeration if any is performed (e.g. via `CGEventSource`/`CGEventTapCreate` observation or `GetHotKey` Windows API introspection).

## 11. Configuration schema (local)

`config.json` at `userData/config.json`. Full interface in [electron/configHelper.ts:41-57](electron/configHelper.ts:41):

| Field                     | Type                    | Default        | Notes                                                                                                                                                                 |
| ------------------------- | ----------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `credits`                 | number                  | 0              | Cached effective credits; `-1` = unlimited.                                                                                                                           |
| `api_key`                 | string                  | `""`           | OpenAI API key, fetched from Supabase `api_keys` (shared row).                                                                                                        |
| `access_token`            | string?                 | —              | Supabase session access token.                                                                                                                                        |
| `refresh_token`           | string?                 | —              | Supabase session refresh token.                                                                                                                                       |
| `user_id`                 | string?                 | —              | Supabase user id.                                                                                                                                                     |
| `user_email`              | string?                 | —              |                                                                                                                                                                       |
| `problem_type`            | enum                    | `"Coding"`     | `Coding \| SQL \| Behavioral \| Machine Coding Round \| Sales & Marketing \| Salesforce`                                                                              |
| `programming_language`    | enum                    | `"javascript"` | `javascript \| python \| java \| cpp \| typescript \| go` (Coding) or React/Angular/Nest/Node/etc. (Machine Coding).                                                  |
| `machine_coding_language` | enum?                   | `"javascript"` |                                                                                                                                                                       |
| `custom_prompt_enabled`   | boolean                 | `false`        |                                                                                                                                                                       |
| `custom_prompt`           | string?                 | `""`           |                                                                                                                                                                       |
| `background_theme`        | enum?                   | `"semi-black"` | `pure-black \| semi-black \| charcoal \| midnight \| deep-purple \| forest \| frosted \| transparent`                                                                 |
| `problem_sub_type`        | enum?                   | `"Reasoning"`  | `Reasoning \| Short Answer` — affects max tokens and prompt branch.                                                                                                   |
| `selected_session_id`     | string?                 | —              | FK to Supabase `interview_sessions`.                                                                                                                                  |
| `selected_session_data`   | `InterviewSessionData?` | —              | Denormalized snapshot of the session row (role, company, round, resume_key_points summary/skills/experience). Injected into both prompt types as "CANDIDATE CONTEXT". |

The file is plain JSON, world-readable with default permissions. `access_token` / `refresh_token` / shared `api_key` are all exposed to any process running as the same user.

## 12. Detection surface for defenders

This section enumerates observable signals a defender can use. It is structured by vantage point.

### 12.1 Host-based signals (endpoint, on the machine running the app)

1. **Process name.** Packaged binary is `Interview Ally.app` / `Interview Ally.exe` per `productName` in `package.json`. Running process can be trivially renamed by the operator, so this is a low-confidence signal.
2. **Installed application identity.** macOS bundle id `com.electron.interviewAlly`, Windows registry under `InterviewAlly` (NSIS default). `LSApplicationCategoryType` set to utilities.
3. **`LSUIElement: "1"` Info.plist + hidden-from-Mission-Control window** — uncommon combination that a macOS EDR can enumerate by walking running app bundles and checking `CGWindowListCopyWindowInfo` for windows with `kCGWindowSharingType = 0` (`NSWindowSharingNone`).
4. **`SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)`** — Windows EDRs can enumerate HWNDs and call `GetWindowDisplayAffinity` to find windows that are excluded from capture. This is a very high-signal check: legitimate uses of this API (Netflix, banking apps, password managers) are a finite, knowable list.
5. **Custom URL scheme `interviewally://`** registered at `LSHandlers` (macOS) or `HKCR\interviewally\shell\open\command` (Windows). Stable string across installations.
6. **File paths.** `userData/screenshots/*.png` and `userData/audio_chunks/*.webm` — mere presence of the `audio_chunks` directory with fresh files during an active video call is a strong signal on its own.
7. **Global hotkey registrations.** `Cmd/Ctrl+H`, `+Enter`, `+B`, `+L`, `+J`, `+;` all registered at once. Enumeration is platform-specific (macOS: Carbon hotkey list; Windows: requires driver or hook).
8. **Default-session `setDisplayMediaRequestHandler`.** Any Electron app that auto-accepts every `getDisplayMedia` call with `audio: "loopback"` is unusual. From a kernel-audit standpoint, the signal is: Electron process calling `AVAudioEngine`/`WASAPI` loopback during a video call where the meeting client is also using audio.
9. **Outbound connections during assessment.** TLS SNI to `api.openai.com` and `api.interviewally.tech` originating from a process other than a browser, while a meeting client is active, is a workable behavioral signal on managed endpoints.

### 12.2 Network signals (observable at the meeting platform / proctoring service)

- The overlay does not communicate with the meeting platform, so a meeting-platform SDK cannot see it directly. Detection must go through the candidate's rendered audio/video stream or side-channels.
- **Candidate audio latency jitter.** The candidate reads answers off a screen after a ≥ 2s chunk + Whisper round-trip + generation delay. Mean response time is distinctly bimodal compared to an unaided candidate (trivial questions: normal; code/system-design: ~5-15s before any speech begins, even for a strong candidate).
- **Screen-share blind spots.** On Windows WDA_EXCLUDEFROMCAPTURE, the overlay region is rendered as solid black in the shared stream. If a candidate is screen-sharing and the overlay is visible to them, a sharp black rectangle persisting through window moves, desktop switches, and app z-order changes is visually distinctive. Zoom/Teams/Meet do not flag this automatically, but a human reviewer replaying the recording can spot it.
- **Keyboard cadence vs. verbal content.** Operators alternate between typing (in the IDE) and reading (from the overlay) — the typing pauses correlate with the overlay appearing and the candidate's eye direction shifting. Detection requires candidate camera stream analysis (eye-gaze tracking).

### 12.3 Stylometric / content signals (observable at the interview platform)

- The audio system prompt (§6.2) drives highly structured output: rigid STAR framing for behavioral, mandatory ASCII architecture diagrams for system design, "core answer → real-world application → personal experience → trade-offs → edge cases" layering for conceptual questions. An interviewer with a rubric sensitive to "suspiciously structured" delivery will notice.
- The prompt also includes explicit anti-weakness instructions — "never say I don't know," "never apologize," "always pivot confidently." Real candidates sometimes say "I don't know" or "I'm not sure." Candidates who never do across 60 minutes of questions are a statistical outlier.
- Fabricated metrics. The prompt encourages mentioning "specific numbers, metrics, and concrete examples." Under pressure the model frequently produces oddly specific numbers ("180ms p99", "2.3× throughput improvement") that the candidate cannot defend when asked follow-ups ("What was the baseline latency? What tool measured it?"). Follow-up probing on any quantified claim is a cheap, rubric-friendly detection method.

### 12.4 Detection-strategy summary for interview platforms

Practical detection ladder, cheapest to most invasive:

1. **Server-side timing heuristics.** Measure time from question-end to first-keystroke-in-editor, and question-end to first-verbal-token. Flag bimodality and outliers against a baseline distribution of the candidate's own pre-interview warm-up.
2. **Stylometric scoring of verbal answers.** If the platform records audio, run a classifier trained on LLM-generated vs. human-generated technical explanations, on the transcribed answers.
3. **Probe-follow-up protocol in the rubric.** Require interviewers to ask ≥ 2 unpredictable follow-ups on any quantified claim, any architectural decision, and any edge-case argument. Cheating tools have weak memory of their own fabrications — a candidate defending their own claim does not.
4. **Endpoint attestation (managed devices only).** For in-office finals or corporate-device assessments, standard MDM checks (`GetWindowDisplayAffinity`, bundle-id denylist, hotkey registration enumeration) will find this class of tool reliably.
5. **Interview client with trusted-path UI.** If the platform's own client runs in a trusted-path modal and draws its own prompt pane in a way that the candidate must read aloud (or transcribe live), the overlay's utility collapses because the candidate needs to pull their eyes off the overlay to prove comprehension.

Detection using the meeting client's screen-share alone is unreliable: WDA_EXCLUDEFROMCAPTURE and `NSWindowSharingNone` are working as designed, and the whole point of this class of app is to be invisible in that channel.

## 13. Limitations of this analysis

- This report describes the `production` branch as of commit `e42f999`. Other branches (including `main`) may differ.
- Native dependencies (`screenshot-desktop` helper binaries, Electron's own `SetWindowDisplayAffinity` wiring) were not reverse-engineered; behavior is inferred from call sites and documented Electron/Chromium behavior.
- The Supabase backend (`api.interviewally.tech`) is not in this repo. Server-side logic (RPC definitions, auth flow internals, web sign-in page behavior, rate limits) is inferred from client call shape only.
- The analysis does not cover any detection evasion that could be added after this snapshot.
- Stylometric claims in §12.3 are based on the prompt content, not on a measured corpus of outputs from this specific tool.
- No dynamic analysis (running the app under observation) was performed for this report; all findings are from static reading.
