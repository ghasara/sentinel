'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabaseClient } from '../../lib/supabase/client';

/**
 * Subscribes to `sessions` row updates for the current org (RLS-scoped on
 * the server via the user's JWT) and triggers a router refresh whenever any
 * session row changes. Cheap: Next's RSC cache invalidates and the table
 * re-renders with the latest data. For high traffic we'd do targeted local
 * state mutation; this is fine for Phase 4 volumes.
 */
export function SessionListRealtime() {
  const router = useRouter();
  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel('sessions-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions' }, () => {
        router.refresh();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'score_events' }, () => {
        router.refresh();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [router]);
  return null;
}
