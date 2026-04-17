import type { ScoreTier } from '../../lib/types/database';

const STYLES: Record<ScoreTier, string> = {
  clean: 'bg-green-50 text-green-700 border-green-200',
  flag: 'bg-amber-50 text-amber-800 border-amber-200',
  alert: 'bg-orange-50 text-orange-800 border-orange-200',
  critical: 'bg-red-50 text-red-700 border-red-200',
};

const LABEL: Record<ScoreTier, string> = {
  clean: 'Clean',
  flag: 'Flag',
  alert: 'Alert',
  critical: 'Critical',
};

export function ScorePill({
  tier,
  score,
  className = '',
}: {
  tier: ScoreTier;
  score: number;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded border px-2 py-0.5 text-xs font-medium ${STYLES[tier]} ${className}`}
      aria-label={`${LABEL[tier]} tier, score ${score}`}
    >
      <span>{LABEL[tier]}</span>
      <span className="tabular-nums opacity-70">{score}</span>
    </span>
  );
}
