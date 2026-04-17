/**
 * Renders a signal's evidence JSON safely.
 *
 * Product principle #4 (candidate-transparent): the same representation is
 * shown to reviewers and candidates in their post-session report. The shape
 * is constrained by the per-kind evidence enum in docs/technical.md §11;
 * this component doesn't try to prettify unknown kinds — it pretty-prints
 * the raw JSON instead.
 *
 * Never renders through innerHTML. Arbitrary user input in evidence values
 * is rendered as text only.
 */

export function EvidenceView({ evidence }: { evidence: Record<string, unknown> }) {
  const entries = Object.entries(evidence);
  if (!entries.length) return <span className="text-xs text-neutral-400">(no evidence)</span>;

  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-xs">
      {entries.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-mono text-neutral-500">{k}</dt>
          <dd className="break-all font-mono text-neutral-800">{formatValue(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function formatValue(v: unknown): string {
  if (v === null) return 'null';
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'string') return v;
  return String(v);
}
