import { createServerSupabaseClient } from '../../lib/supabase/server';
import { TopNav } from '../_components/nav';

export const dynamic = 'force-dynamic';

export default async function BillingPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: sub } = await supabase
    .from('billing_subscriptions')
    .select('plan, status, current_period_start, current_period_end')
    .maybeSingle();

  const subscription = sub as {
    plan: string;
    status: string;
    current_period_start: string | null;
    current_period_end: string | null;
  } | null;

  const { data: usage } = await supabase
    .from('usage_counters')
    .select('day, sessions_count, signals_count')
    .order('day', { ascending: false })
    .limit(30);

  return (
    <>
      <TopNav email={user?.email ?? ''} orgName={null} role={null} />
      <main className="mx-auto max-w-4xl px-6 py-6">
        <h1 className="text-lg font-semibold">Billing &amp; usage</h1>

        <section className="mt-6 rounded border border-neutral-200 bg-white p-4">
          <h2 className="text-sm font-medium">Subscription</h2>
          {subscription ? (
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <dt className="text-neutral-500">Plan</dt>
              <dd className="capitalize">{subscription.plan}</dd>
              <dt className="text-neutral-500">Status</dt>
              <dd>{subscription.status}</dd>
              <dt className="text-neutral-500">Current period</dt>
              <dd>
                {subscription.current_period_start
                  ? `${new Date(subscription.current_period_start).toLocaleDateString()} →
                     ${subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString() : '?'}`
                  : '—'}
              </dd>
            </dl>
          ) : (
            <p className="mt-2 text-sm text-neutral-600">
              No subscription yet. Self-serve checkout lands when the Stripe client is provisioned.
              Meanwhile,{' '}
              <a href="mailto:sales@sentinel.example" className="underline">
                contact sales
              </a>
              .
            </p>
          )}
        </section>

        <section className="mt-6 rounded border border-neutral-200 bg-white p-4">
          <h2 className="text-sm font-medium">Usage (last 30 days)</h2>
          {!usage || usage.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-600">No usage yet.</p>
          ) : (
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-neutral-500">
                  <th className="py-1 text-left">Day</th>
                  <th className="py-1 text-right">Sessions</th>
                  <th className="py-1 text-right">Signals</th>
                </tr>
              </thead>
              <tbody>
                {(
                  usage as Array<{ day: string; sessions_count: number; signals_count: number }>
                ).map((u) => (
                  <tr key={u.day}>
                    <td className="py-1">{u.day}</td>
                    <td className="py-1 text-right tabular-nums">{u.sessions_count}</td>
                    <td className="py-1 text-right tabular-nums">{u.signals_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="mt-8 rounded border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-600">
          <p>
            <strong>Data rights.</strong> Candidate PII is redacted from sessions after 90 days.
            Request earlier deletion at{' '}
            <a href="mailto:privacy@sentinel.example" className="underline">
              privacy@sentinel.example
            </a>
            . Admins of this organization can also call the
            <code className="mx-1 rounded bg-white px-1">dsar-delete</code> Edge Function to redact
            a specific candidate by email.
          </p>
        </section>
      </main>
    </>
  );
}
