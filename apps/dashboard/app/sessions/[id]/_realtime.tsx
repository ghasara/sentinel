'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabaseClient } from '../../../lib/supabase/client';

/**
 * Realtime subscription for a single session detail page.
 * Subscribes to:
 *   - signals inserts (scoped to this session_id on the server via RLS)
 *   - this session's row updates (score + tier changes)
 *
 * Any change triggers a server-component refresh. Simple; correct.
 */
export function SessionDetailRealtime({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`session-detail-${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'signals',
          filter: `session_id=eq.${sessionId}`,
        },
        () => router.refresh(),
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'sessions',
          filter: `id=eq.${sessionId}`,
        },
        () => router.refresh(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [router, sessionId]);
  return null;
}
