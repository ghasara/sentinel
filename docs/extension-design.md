# Extension Design (Phase 2)

A browser extension is **not in the launch scope** (see [`architecture.md`](architecture.md) ADR-016). This document sketches the Phase 2 extension for when it becomes worth building — typically when a customer on CoderPad, HackerRank, or a similar web-first interview platform asks for tab-linked delivery.

Companion: [`architecture.md`](architecture.md), [`technical.md`](technical.md).

---

## 1. When to build it

The extension adds value only when:

1. A paying customer uses a web-based interview platform (not just Meet/Teams/Zoom).
2. That customer wants the session-binding to happen automatically when the candidate lands on the interview tab, instead of via calendar event.
3. The candidate install flow would benefit from an in-tab disclosure instead of the pre-interview email.

Until one or more of those is true, the native helper with calendar-linked delivery covers the market.

## 2. What it adds

Marginal value over helper-only:

- **Automatic session pairing.** The extension detects the interview tab via URL pattern and hands the session token to the helper over native messaging. Candidate doesn't click a link in an email.
- **In-tab disclosure modal.** Candidate sees the consent flow in the same tab they're about to interview in, not a separate browser page.
- **In-tab status indicator.** A pill in the corner of the interview tab shows helper state.
- **Post-session panel in-tab.** Shows summary + report link without context-switching.

What it does **not** add:

- Any new detection capability. All detection lives in the helper.
- Any standalone value — the extension without the helper would be a UX-only tool that cannot detect anything meaningful (see main docs: extension-only is a different, weaker product).

## 3. Architecture

```
┌─ Interview tab (CoderPad, HackerRank, …) ─────┐
│                                               │
│   content.ts — matches URL pattern            │
│        │                                      │
│        ▼                                      │
│   service worker (sw.ts)                      │
│        │                                      │
│        │ connectNative("com.sentinel.helper") │
│        ▼                                      │
│   ┌───────────────────────────────────┐       │
│   │  Native messaging bridge          │       │
│   │  (stdio, length-prefixed JSON)    │       │
│   └──────────────┬────────────────────┘       │
│                  │                            │
└──────────────────┼────────────────────────────┘
                   │
                   ▼
        ┌──────────────────────┐
        │   Sentinel helper    │
        │   (existing binary)  │
        └──────────────────────┘
```

The helper is unchanged. The extension is a **delivery vehicle** for the same session token it would otherwise receive via the calendar-linked email + URL handler flow.

## 4. Extension responsibilities

**Yes:**

- Detect interview tab via URL patterns (configured per-customer).
- Mint or read the candidate session token for the session.
- Launch the helper via `chrome.runtime.connectNative`.
- Forward session state messages between helper and page.
- Render the disclosure modal, status pill, and post-session panel.

**No:**

- Run any detection logic.
- Read page DOM content.
- Capture audio, video, or screenshots.
- Store or transmit any user data beyond session-id and status.

This is the same strict separation as the existing helper — detection capability doesn't move into the extension. If the extension is compromised (malicious Chrome Web Store update, supply chain issue), signal integrity is still protected by the helper's direct-to-backend ed25519-signed uploads.

## 5. Manifest v3

```json
{
  "manifest_version": 3,
  "name": "Sentinel",
  "version": "1.0.0",
  "description": "Interview integrity checks — browser bridge for the Sentinel helper.",
  "permissions": ["nativeMessaging", "storage", "alarms"],
  "host_permissions": ["https://api.sentinel.example/*", "https://app.sentinel.example/*"],
  "optional_host_permissions": [
    "https://*.coderpad.io/*",
    "https://*.hackerrank.com/*",
    "https://*.codility.com/*"
  ],
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content.js"],
      "run_at": "document_idle"
    }
  ],
  "background": { "service_worker": "sw.js" },
  "action": { "default_popup": "popup.html" }
}
```

Narrow permissions. Host permissions on `*.coderpad.io` etc. are _optional_ and requested when the user grants access to a specific platform — never blanket-installed.

## 6. Native messaging protocol

Same as defined earlier in [`technical.md`](technical.md). The helper already supports native messaging (though it isn't used in the Phase 1 flow).

Messages:

```ts
type ExtToHelper =
  | { type: 'start_session'; session_token: string; api_base: string }
  | { type: 'stop_session' }
  | { type: 'ping' }
  | { type: 'request_status' };

type HelperToExt =
  | { type: 'session_started'; helper_version: string; build_hash: string; os: string }
  | { type: 'session_stopped'; reason: string }
  | { type: 'status'; state: string; last_report_ts?: string; signals_emitted: number }
  | { type: 'error'; code: string; message: string }
  | { type: 'pong' };
```

## 7. UI surfaces

### 7.1 Disclosure modal

Injected into interview tab on first match. Same copy and scroll-gating as the install page. Calls `start_session` on "Start interview".

### 7.2 Status pill

Bottom-right corner of the interview tab. Same states as the tray app:

- 🟢 active
- 🟡 signal flagged
- 🔴 helper disconnected

### 7.3 Post-session panel

Injected into the tab after the helper reports `session_stopped`. Shows summary and links to the report.

### 7.4 Popup

Clicking the extension toolbar icon opens a popup with the same state information as the tray app. This is the "check in from outside the interview tab" surface.

## 8. Installation

Two steps, same as the calendar-linked flow but reversed order:

1. Install the extension from the Chrome Web Store.
2. The extension detects the helper is missing and prompts: "Install Sentinel helper (one-time, 1 minute)."
3. On click, opens the same install page as the calendar-linked flow.

For customers with a tab-linked deployment, the order inverts (extension first, then helper). Otherwise unchanged.

## 9. Browsers supported

Phase 2.a: Chrome, Edge (Chromium).

Phase 2.b (later): Firefox.

Phase 2.c (much later or not at all): Safari. Safari's native-messaging is limited; may require a macOS helper to register differently.

## 10. Build and ship

When the extension is built:

- Lives in `apps/extension/` in the monorepo.
- Built with standard MV3 toolchain (e.g., Vite + `@crxjs/vite-plugin`).
- Published to Chrome Web Store, Microsoft Edge Add-ons, Firefox Add-ons.
- Store listing updated per each quarterly release.

## 11. Security considerations

Specific to the extension:

- **No detection logic in the extension.** Detection lives in the helper; this is unchanged.
- **Narrow scope of origin access.** Only explicit interview-platform origins are granted; `<all_urls>` is used for the content-script matcher but the content script is a no-op on unmatched URLs.
- **No data exfiltration.** The extension never reads page content, cookies, or localStorage beyond its own.
- **Store-listing review hygiene.** Extension permissions and description must be precise to pass Chrome Web Store review.
- **Compromise-proof signal path.** If the extension is compromised or the Chrome Web Store serves a tampered update, signals still flow helper → backend directly. The extension cannot manufacture signals, forge signatures, or alter what the helper emits.

## 12. Development estimate

Once customer-demand for Phase 2 arrives:

- Engineering: ~3 weeks for Chrome + Edge MVP.
- Store review: 3-7 days per platform.
- QA across Chrome stable / beta / dev: ~1 week.

Total: ~4-5 weeks from start to live in Chrome Web Store.

## 13. Explicit deferral

Until the extension is live:

- Customer-facing materials should not promise tab-linked integration.
- The SDK for interview platforms (embedding a session-token in their page HTML) is the substitute — it's simpler and requires no extension. That is Phase 7+ in [`development-plan.md`](development-plan.md); out of scope of this doc.
