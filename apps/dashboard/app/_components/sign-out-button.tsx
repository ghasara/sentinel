'use client';

import { createBrowserSupabaseClient } from '../../lib/supabase/client';

export function SignOutButton({ email }: { email: string }) {
  const supabase = createBrowserSupabaseClient();

  async function onClick() {
    await supabase.auth.signOut();
    // Middleware will bounce the next navigation; we force a hard reload
    // so any in-flight RSC data is discarded.
    window.location.href = '/login';
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded border border-neutral-300 px-3 py-1 text-xs text-neutral-700 hover:bg-neutral-50"
      aria-label={`Sign out ${email}`}
    >
      Sign out
    </button>
  );
}
