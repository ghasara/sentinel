import type { ReactNode } from 'react';
import { createServerSupabaseClient } from '../../lib/supabase/server';
import { TopNav } from '../_components/nav';

/**
 * Shared shell for all /sessions and sibling dashboard routes.
 * Loads the current user's org + role once and passes them to the top nav.
 */
export default async function SessionsLayout({ children }: { children: ReactNode }) {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let orgName: string | null = null;
  let role: string | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from('users')
      .select('role, organization_id')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (profile) {
      role = (profile as { role: string }).role;
      const { data: org } = await supabase
        .from('organizations')
        .select('name')
        .eq('id', (profile as { organization_id: string }).organization_id)
        .maybeSingle();
      orgName = (org as { name: string } | null)?.name ?? null;
    }
  }

  return (
    <>
      <TopNav email={user?.email ?? ''} orgName={orgName} role={role} />
      <main className="mx-auto max-w-6xl px-6 py-6">{children}</main>
    </>
  );
}
