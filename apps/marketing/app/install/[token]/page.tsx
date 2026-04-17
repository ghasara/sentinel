import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Install Sentinel',
  robots: { index: false, follow: false },
};

type Params = { token: string };

/**
 * Candidate-facing install page. Linked from the install email
 * (calendar-sync Edge Function). Shows the disclosure modal content
 * (full transparency — principle #4) and the per-OS install CTA.
 *
 * Phase 5 scaffold: renders the static disclosure. The OS-specific
 * installer binary endpoint lands when helper releases are automated
 * (Phase 8 / release pipeline).
 */
export default function InstallPage({ params }: { params: Params }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-semibold">Install the Sentinel helper</h1>
      <p className="mt-2 text-sm text-neutral-600">
        You&apos;re about to install an integrity helper used during your interview. This page is
        the full disclosure of what the helper does on your computer. Everything it collects is
        listed below; the helper source code is open and you can audit it yourself.
      </p>

      <section className="mt-8 rounded border border-neutral-200 bg-white p-5 text-sm">
        <h2 className="text-base font-medium">What the helper collects</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-700">
          <li>
            Which windows have explicit screen-capture-exclusion flags set (e.g. DRM players,
            password managers).
          </li>
          <li>Which processes have an active audio-loopback session.</li>
          <li>Which custom URL schemes are registered on your system.</li>
          <li>The helper&apos;s own version and a liveness heartbeat.</li>
        </ul>

        <h2 className="mt-4 text-base font-medium">What the helper never reads</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-700">
          <li>Window titles, contents, or screenshots.</li>
          <li>Keystrokes, the clipboard, or files.</li>
          <li>Microphone or camera input.</li>
          <li>Other browser tabs or app internals.</li>
        </ul>

        <h2 className="mt-4 text-base font-medium">When it runs</h2>
        <p className="mt-2 text-neutral-700">
          Only during your scheduled interview. The helper exits automatically when the interview
          ends. It is not a background service; it will not run outside your session.
        </p>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-base font-medium">Install</h2>
        <p className="text-xs text-neutral-500">
          Installer for your OS (scaffold — Phase 8 wires signed releases). Session token:{' '}
          <code className="font-mono text-[10px]">{params.token}</code>
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href="#"
            className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
            aria-disabled="true"
          >
            Download for macOS (coming Phase 8)
          </a>
          <a
            href="#"
            className="rounded border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50"
            aria-disabled="true"
          >
            Download for Windows (coming Phase 8)
          </a>
        </div>
      </section>

      <footer className="mt-10 text-xs text-neutral-500">
        Questions?{' '}
        <a href="/security" className="underline">
          Read the security page
        </a>{' '}
        or email{' '}
        <a href="mailto:security@sentinel.example" className="underline">
          security@sentinel.example
        </a>
        .
      </footer>
    </main>
  );
}
