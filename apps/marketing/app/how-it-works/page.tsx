import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'How Sentinel works',
  description:
    'Walkthrough of the Sentinel interview-integrity flow: calendar sync → install email → helper → signals → reviewer dashboard.',
};

export default function HowItWorks() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold">How it works</h1>
      <p className="mt-4 text-neutral-700">
        Sentinel is a thin slice of infrastructure you drop between your interview calendar and your
        hiring dashboard. Here is the end-to-end flow.
      </p>

      <ol className="mt-8 space-y-6">
        <Step n={1} title="Calendar sync">
          Connect Google Calendar or Microsoft Graph. Sentinel polls every 5 minutes for interviews
          on consenting interviewers&apos; calendars and creates a pending session per candidate.
        </Step>
        <Step n={2} title="Install email">
          Before the interview, the candidate receives a single email linking to the helper
          installer. The email discloses in plain English exactly what the helper collects — and
          what it never reads.
        </Step>
        <Step n={3} title="Helper runs during the session">
          The helper starts when the session window opens and exits when it ends. Every 2 seconds it
          enumerates OS-level metadata (window capture flags, audio session owners, URL-scheme
          registrations). It signs every upload with a per-session ed25519 key.
        </Step>
        <Step n={4} title="Scoring">
          The server combines signals with latency-pattern and stylometric server-side scores. The
          scoring weights live in an open config — not an opaque model. Threshold crossings emit
          live events.
        </Step>
        <Step n={5} title="Reviewer dashboard">
          Your integrity reviewer opens the session detail page, sees the full timeline with
          evidence, and marks the outcome. No automated rejection — Sentinel feeds the judgment, you
          make it.
        </Step>
        <Step n={6} title="Candidate transparency">
          The candidate sees the same timeline and can appeal any signal. Successful appeals zero
          that signal&apos;s weight and recompute the score.
        </Step>
      </ol>
    </main>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-xs font-semibold text-white">
        {n}
      </div>
      <div>
        <h2 className="text-lg font-medium">{title}</h2>
        <p className="mt-1 text-sm text-neutral-700">{children}</p>
      </div>
    </li>
  );
}
