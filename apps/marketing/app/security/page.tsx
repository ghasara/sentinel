import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Security',
  description:
    'Sentinel security model: metadata only, scope-locked, ed25519-signed uploads, RLS-enforced tenant isolation, open detection.',
};

export default function SecurityPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold">Security</h1>
      <p className="mt-4 text-neutral-700">
        Everything Sentinel does is constrained by six non-negotiable product principles. These
        shape every implementation decision.
      </p>

      <dl className="mt-10 space-y-6">
        <Principle title="Metadata only">
          The helper never reads window contents, titles, screenshots, audio payload, or keystrokes.
          Evidence fields are a strict enum. CI verifies the compiled binary doesn&apos;t link any
          screen-content-reading symbol (CGWindowListCreateImage, BitBlt, PrintWindow, AXObserver,
          CGEventTapCreate).
        </Principle>
        <Principle title="Scope-locked helper">
          The helper only runs when a server-signed session token says it can. It exits when the
          interview ends. It is not a background service. No auto-updates. No startup launch.
        </Principle>
        <Principle title="Human-in-the-loop">
          Sentinel never rejects a candidate. Scores feed humans. There is no action-on-threshold
          handler anywhere in the system.
        </Principle>
        <Principle title="Candidate-transparent">
          Everything the reviewer sees, the candidate can see. The pre-interview disclosure lists
          every field collected. The post-interview report includes the raw JSON of every signal.
        </Principle>
        <Principle title="Open detection logic">
          Detection rules, signal schema, and scoring weights are public. Only the proprietary
          stylometric model weights are closed. The helper source is on GitHub under Apache 2.0.
        </Principle>
        <Principle title="Reproducible builds">
          Helper releases are built from a locked toolchain + pinned dependencies. Two independent
          builders produce the same SHA-256. Releases are code-signed (macOS Developer ID, Windows
          Authenticode) and the signatures are logged to Sigstore / Rekor.
        </Principle>
      </dl>

      <section className="mt-16 border-t border-neutral-200 pt-10">
        <h2 className="text-2xl font-semibold">Tenant isolation</h2>
        <p className="mt-2 text-neutral-700">
          Every tenant table in Postgres has row-level security enabled. Dashboard users only ever
          see rows belonging to their organization. Helpers only see and write rows for their single
          authenticated session. The service role is used only in audited Edge Function paths.
        </p>

        <h2 className="mt-10 text-2xl font-semibold">Signal integrity</h2>
        <p className="mt-2 text-neutral-700">
          The helper generates a per-session ed25519 keypair. At session start it registers the
          public key with the server; every signal upload is signed with the private key and
          verified on the server against the registered public key. Replays are caught by the
          canonical-JSON signature binding.
        </p>

        <h2 className="mt-10 text-2xl font-semibold">Compliance</h2>
        <p className="mt-2 text-neutral-700">
          SOC 2 Type II targeted in year 1. GDPR-compliant data-subject rights for candidates in the
          EU. Data residency — EU customers get an EU-region deployment. Signed DPA available on
          request.
        </p>
      </section>
    </main>
  );
}

function Principle({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-base font-medium">{title}</dt>
      <dd className="mt-1 text-sm text-neutral-700">{children}</dd>
    </div>
  );
}
