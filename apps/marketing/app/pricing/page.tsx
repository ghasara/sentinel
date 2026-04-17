import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Sentinel pricing — Starter, Team, and Enterprise plans.',
};

export default function PricingPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-3xl font-semibold">Pricing</h1>
      <p className="mt-2 text-neutral-600">
        Simple tiers. Per-interview billing on Starter, per-seat + usage on Team, annual on
        Enterprise. 10 interviews per month free on Starter.
      </p>

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        <Tier
          name="Starter"
          tagline="Small teams, occasional interviews."
          price="pay as you go"
          features={[
            '10 free interviews / month',
            '$5 per additional interview',
            '30-day retention',
            'Dashboard + post-session reports',
          ]}
        />
        <Tier
          name="Team"
          tagline="Hiring teams with steady volume."
          price="from $299/mo"
          highlight
          features={[
            'Unlimited interviews',
            'Per-seat dashboard access',
            'Calendar integrations (Google + Microsoft)',
            '90-day retention',
            'Slack / Teams alerts',
          ]}
        />
        <Tier
          name="Enterprise"
          tagline="Regulated or large-scale hiring."
          price="custom"
          features={[
            'MDM-pushable helper',
            'SSO (Okta, Azure AD)',
            '2-year retention',
            'Regional deployment (US / EU)',
            'Signed DPA, SOC 2 Type II report',
            'Dedicated onboarding',
          ]}
        />
      </div>

      <p className="mt-10 text-sm text-neutral-600">
        Volume discounts on interview processing after 1,000 interviews/month. Contact{' '}
        <a href="mailto:sales@sentinel.example" className="underline">
          sales@sentinel.example
        </a>
        .
      </p>
    </main>
  );
}

function Tier({
  name,
  tagline,
  price,
  features,
  highlight,
}: {
  name: string;
  tagline: string;
  price: string;
  features: string[];
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded border p-5 ${
        highlight ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-white'
      }`}
    >
      <h3 className="text-lg font-semibold">{name}</h3>
      <p className={`mt-1 text-sm ${highlight ? 'text-neutral-300' : 'text-neutral-600'}`}>
        {tagline}
      </p>
      <p className="mt-4 text-xl font-semibold tabular-nums">{price}</p>
      <ul className="mt-4 space-y-1 text-sm">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2">
            <span aria-hidden="true">·</span>
            <span>{f}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
