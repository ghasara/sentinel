import { createServerSupabaseClient } from '../lib/supabase/server';
import { SignOutButton } from './_components/sign-out-button';

/**
 * Dashboard landing.
 *
 * Phase 1: empty "no sessions yet" state with sign-out. Middleware bounces
 * unauth users to /login before they reach this component; by the time we
 * render, we know a user exists.
 *
 * Phase 4 replaces this with the real sessions queue.
 */
export default async function Home() {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Load the linked public.users row. If the trigger didn't create one (e.g.
  // email domain didn't match any org's sso_domain), we still render — with
  // the "no org yet" message.
  //
  // We use two queries rather than a join so the hand-written Database type
  // stays narrow; Phase 4 replaces this with generated types + a single select.
  type Profile = {
    id: string;
    email: string;
    role: 'admin' | 'reviewer' | 'interviewer';
    organization_id: string;
  };
  const profileRes = await supabase
    .from('users')
    .select('id, email, role, organization_id')
    .eq('auth_user_id', user!.id)
    .maybeSingle();
  const profile = profileRes.data as Profile | null;

  let orgName: string | null = null;
  if (profile) {
    const orgRes = await supabase
      .from('organizations')
      .select('name')
      .eq('id', profile.organization_id)
      .maybeSingle();
    orgName = (orgRes.data as { name: string } | null)?.name ?? null;
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      <header className="flex items-center justify-between border-b border-neutral-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold">Sentinel</h1>
          <p className="text-sm text-neutral-500">
            {profile
              ? `${orgName ?? 'Unknown org'} · ${profile.role}`
              : 'Not yet linked to an organization'}
          </p>
        </div>
        <SignOutButton email={user!.email ?? ''} />
      </header>

      {!profile ? (
        <section className="mt-8 rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">No organization yet.</p>
          <p className="mt-1">
            Your email domain doesn&apos;t match any organization&apos;s SSO domain, so the sign-up
            trigger didn&apos;t link you. Ask your admin to configure{' '}
            <code className="font-mono">sso_domain</code> on your organization, then sign out and
            back in.
          </p>
        </section>
      ) : (
        <section className="mt-8 rounded border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700">
          <p className="font-medium">No sessions yet.</p>
          <p className="mt-1">
            Sessions appear here once interviews are scheduled via the calendar integration (Phase
            5) or created via the SDK integration. See{' '}
            <a href="/docs/development-plan.md" className="underline">
              development plan
            </a>
            .
          </p>
        </section>
      )}
    </main>
  );
}
