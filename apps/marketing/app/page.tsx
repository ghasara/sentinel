import Link from 'next/link';

export default function Home() {
  return (
    <>
      <section className="mx-auto max-w-5xl px-6 py-24">
        <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
          Interview integrity
        </p>
        <h1 className="mt-2 text-4xl font-semibold leading-tight tracking-tight md:text-5xl">
          Catch covert AI-assistance in real interviews <br className="hidden md:inline" />
          without reading a single keystroke.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-neutral-600">
          Sentinel runs during scheduled remote interviews, reads only OS-level metadata, and feeds
          a risk score to your reviewers. Candidates see exactly what we collect.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/how-it-works"
            className="rounded bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800"
          >
            How it works
          </Link>
          <Link
            href="/security"
            className="rounded border border-neutral-300 px-5 py-2.5 text-sm font-medium hover:bg-neutral-50"
          >
            Read the security model
          </Link>
        </div>
      </section>

      <section className="border-t border-neutral-200 bg-neutral-50">
        <div className="mx-auto grid max-w-5xl gap-6 px-6 py-16 md:grid-cols-3">
          <Feature
            title="Metadata only"
            body="The helper reads window flags, audio-session ownership, URL-scheme registrations. Never window contents, keystrokes, audio, or screenshots."
          />
          <Feature
            title="Scope-locked"
            body="The helper runs only during authenticated, scheduled sessions. It exits when the interview ends. It is not a background service."
          />
          <Feature
            title="Human-in-the-loop"
            body="Scores feed reviewers. Sentinel never rejects a candidate. Every signal has an appeal; successful appeals recompute the score."
          />
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-16">
        <h2 className="text-2xl font-semibold">What reviewers see</h2>
        <p className="mt-2 max-w-2xl text-sm text-neutral-600">
          A per-session timeline of signals with severity, evidence, and suggested action. Every
          signal explains itself in plain English — the same view is shown to the candidate.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Example
            score={145}
            tier="critical"
            line="Protected window flagged (com.electron.interviewAlly) — +80"
          />
          <Example score={30} tier="flag" line="Response latency bimodality (p=0.003) — +30" />
        </div>
      </section>

      <section className="border-t border-neutral-200">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <h2 className="text-2xl font-semibold">Candidate-transparent by default</h2>
          <p className="mt-2 max-w-2xl text-sm text-neutral-600">
            Candidates see the same timeline the reviewer sees, can download the raw JSON of every
            signal, and can appeal any of them. The detection rules and source code are public.
          </p>
        </div>
      </section>
    </>
  );
}

function Feature({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <h3 className="text-base font-medium">{title}</h3>
      <p className="mt-2 text-sm text-neutral-600">{body}</p>
    </div>
  );
}

function Example({
  score,
  tier,
  line,
}: {
  score: number;
  tier: 'flag' | 'critical';
  line: string;
}) {
  const style =
    tier === 'critical'
      ? 'border-red-200 bg-red-50 text-red-800'
      : 'border-amber-200 bg-amber-50 text-amber-800';
  return (
    <div className={`rounded border p-4 text-sm ${style}`}>
      <div className="mb-1 text-xs uppercase tracking-wide opacity-70">Session score {score}</div>
      <div>{line}</div>
    </div>
  );
}
