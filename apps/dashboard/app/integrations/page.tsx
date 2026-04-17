import { createServerSupabaseClient } from '../../lib/supabase/server';
import { TopNav } from '../_components/nav';

/**
 * Admin page for connecting a calendar. Phase 5 scaffold — surfaces the
 * current list of calendar_integrations rows and a "Connect Google" button
 * that kicks off the OAuth grant flow (the full flow handler lands when a
 * Google OAuth client is provisioned).
 */
export default async function IntegrationsPage() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: rows } = await supabase
    .from('calendar_integrations')
    .select('id, provider, last_sync_at');

  return (
    <>
      <TopNav email={user?.email ?? ''} orgName={null} role={null} />
      <main className="mx-auto max-w-3xl px-6 py-6">
        <h1 className="text-lg font-semibold">Integrations</h1>
        <p className="text-xs text-neutral-500">
          Connect a calendar to let Sentinel detect upcoming interviews and email candidates their
          install link.
        </p>

        <section className="mt-6 space-y-2">
          <h2 className="text-sm font-medium">Connected calendars</h2>
          {!rows || rows.length === 0 ? (
            <p className="rounded border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600">
              No calendars connected. Connect one below to start syncing.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-100 rounded border border-neutral-200 bg-white text-sm">
              {(rows as Array<{ id: string; provider: string; last_sync_at: string | null }>).map(
                (r) => (
                  <li key={r.id} className="flex items-center justify-between p-3">
                    <span className="capitalize">{r.provider}</span>
                    <span className="text-xs text-neutral-500">
                      {r.last_sync_at
                        ? `synced ${new Date(r.last_sync_at).toLocaleString()}`
                        : 'never synced'}
                    </span>
                  </li>
                ),
              )}
            </ul>
          )}
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="text-sm font-medium">Connect a new calendar</h2>
          <a
            href="/api/integrations/google/start"
            className="inline-block rounded border border-neutral-300 bg-white px-4 py-2 text-sm hover:bg-neutral-50"
          >
            Connect Google Calendar
          </a>
          <p className="text-xs text-neutral-500">
            Microsoft Graph (Outlook): coming when a customer needs it.
          </p>
        </section>
      </main>
    </>
  );
}
