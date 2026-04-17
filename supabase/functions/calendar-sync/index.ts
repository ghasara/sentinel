// Edge Function: calendar-sync
//
// Invoked by pg_cron every 5 minutes. For each calendar_integration, pulls
// changed events since last_sync_at, classifies each as an interview using
// a simple heuristic, and upserts a public.sessions row.
//
// Heuristic (conservative; tune per-org in Phase 11):
//   - Event has ≥ 1 external attendee (domain mismatch vs inviter).
//   - Event duration ≤ 2 hours.
//   - Event title matches /interview|screen|technical/i OR the calendar is
//     marked as "interview calendar" in calendar_integrations.sync_cursor.
//
// Only Google Calendar is wired in Phase 5. Microsoft Graph stub lands when
// a customer with Outlook signs up.
//
// Auth strategy for the Google API:
// - Per-integration encrypted refresh token (stored in
//   calendar_integrations.encrypted_refresh_token via Supabase Vault).
// - This function exchanges it for a short-lived access token per run.
// - The initial OAuth grant flow lives in apps/dashboard/app/integrations
//   (Phase 5 scaffold).
//
// See docs/workflows.md §2.1.

import { handleOptions, json, error } from '../_shared/http.ts';
import { serviceClient } from '../_shared/db.ts';
import { candidateInstallEmail, sendEmail } from '../_shared/email.ts';
import { optionalEnv } from '../_shared/env.ts';

type CalendarIntegration = {
  id: string;
  organization_id: string;
  provider: 'google' | 'microsoft' | 'apple';
  encrypted_refresh_token: Uint8Array; // opaque in Phase 5 scaffold
  last_sync_at: string | null;
  sync_cursor: string | null;
};

type GoogleEvent = {
  id: string;
  summary?: string;
  start?: { dateTime?: string };
  end?: { dateTime?: string };
  attendees?: Array<{ email: string; organizer?: boolean; self?: boolean }>;
  organizer?: { email?: string };
};

const MARKETING_BASE = Deno.env.get('NEXT_PUBLIC_MARKETING_URL') ?? 'http://localhost:3000';

Deno.serve(async (req) => {
  const opts = handleOptions(req);
  if (opts) return opts;

  // Shared-secret auth for the cron trigger. If CRON_SECRET is unset locally,
  // any POST is accepted (dev-friendly).
  const expected = optionalEnv('CRON_SECRET', '');
  if (expected) {
    const got = req.headers.get('authorization') ?? '';
    if (got !== `Bearer ${expected}`) return error('unauthorized', 'bad cron secret', 401);
  }

  const sb = serviceClient();

  const { data: integrations, error: selErr } = await sb
    .from('calendar_integrations')
    .select('id, organization_id, provider, encrypted_refresh_token, last_sync_at, sync_cursor');
  if (selErr) return error('internal', selErr.message, 500);

  let totalUpserted = 0;
  let totalEmailed = 0;

  for (const ci of (integrations ?? []) as CalendarIntegration[]) {
    if (ci.provider !== 'google') continue; // Phase 5 scope
    try {
      const token = await exchangeRefreshToken(ci); // see stub below
      const events = await fetchChangedEvents(token, ci.last_sync_at);

      for (const ev of events) {
        if (!looksLikeInterview(ev)) continue;

        const candidateEmail = extractCandidateEmail(ev);
        if (!candidateEmail) continue;

        const upserted = await upsertSession(sb, ci.organization_id, ev, candidateEmail);
        if (upserted) {
          totalUpserted++;
          if (upserted.candidate_session_token) {
            const installUrl = `${MARKETING_BASE}/install/${upserted.candidate_session_token}`;
            await sendEmail(
              candidateInstallEmail({
                candidateEmail,
                interviewerName: ev.organizer?.email ?? 'the interviewer',
                startTime: ev.start?.dateTime ?? new Date().toISOString(),
                installUrl,
              }),
            ).catch((e) => console.warn('[calendar-sync] email failed', e));
            totalEmailed++;
          }
        }
      }

      await sb
        .from('calendar_integrations')
        .update({ last_sync_at: new Date().toISOString() })
        .eq('id', ci.id);
    } catch (e) {
      console.error(`[calendar-sync] integration ${ci.id} failed`, e);
    }
  }

  return json({ ok: true, upserted: totalUpserted, emailed: totalEmailed });
});

// ---------------------------------------------------------------------------
// Google helpers. Phase 5 Ships the structure; filling in Google API requests
// needs a dev-time OAuth grant to produce real data. Local dev runs against
// the stub path (no calendar_integrations rows) and returns ok/0/0.
// ---------------------------------------------------------------------------

async function exchangeRefreshToken(_ci: CalendarIntegration): Promise<string> {
  // TODO(phase-5-followup): decrypt ci.encrypted_refresh_token via Supabase
  // Vault (GOOGLE_OAUTH_CLIENT_ID / CLIENT_SECRET from env), POST to
  // https://oauth2.googleapis.com/token with grant_type=refresh_token,
  // return access_token. Stub returns an empty string which fetchChangedEvents
  // treats as "no calendar to read".
  return '';
}

async function fetchChangedEvents(
  accessToken: string,
  _since: string | null,
): Promise<GoogleEvent[]> {
  if (!accessToken) return [];
  // TODO: GET https://www.googleapis.com/calendar/v3/calendars/primary/events?
  //   updatedMin=<since>&singleEvents=true&showDeleted=false
  return [];
}

function looksLikeInterview(ev: GoogleEvent): boolean {
  if (!ev.start?.dateTime || !ev.end?.dateTime) return false;
  const dur = new Date(ev.end.dateTime).getTime() - new Date(ev.start.dateTime).getTime();
  if (dur <= 0 || dur > 2 * 60 * 60 * 1000) return false;

  const titleMatch = /interview|screen|technical/i.test(ev.summary ?? '');

  const inviter = ev.organizer?.email?.split('@')[1] ?? '';
  const externalAttendees = (ev.attendees ?? []).filter((a) => {
    if (a.organizer || a.self) return false;
    const dom = a.email.split('@')[1] ?? '';
    return dom !== inviter;
  });

  return titleMatch && externalAttendees.length > 0;
}

function extractCandidateEmail(ev: GoogleEvent): string | null {
  const inviter = ev.organizer?.email?.split('@')[1] ?? '';
  const cand = (ev.attendees ?? []).find((a) => {
    const dom = a.email.split('@')[1] ?? '';
    return dom !== inviter && !a.organizer && !a.self;
  });
  return cand?.email ?? null;
}

async function upsertSession(
  sb: ReturnType<typeof serviceClient>,
  organization_id: string,
  ev: GoogleEvent,
  candidate_email: string,
): Promise<{ id: string; candidate_session_token: string | null } | null> {
  // Dedupe by (organization_id, interview_external_id=ev.id).
  const { data: existing } = await sb
    .from('sessions')
    .select('id, candidate_session_token')
    .eq('organization_id', organization_id)
    .eq('interview_external_id', ev.id)
    .maybeSingle();

  if (existing)
    return existing as unknown as { id: string; candidate_session_token: string | null };

  const { data: idData, error: idErr } = await sb.rpc('make_id', { prefix: 'sess' });
  if (idErr) return null;
  const sessionId = idData as unknown as string;

  // Generate a candidate_session_token (raw + hashed).
  const rawToken = generateToken(32);
  const tokenHash = await sha256Hex(rawToken);

  const { error: insErr } = await sb.from('sessions').insert({
    id: sessionId,
    organization_id,
    candidate_email,
    interview_external_id: ev.id,
    expected_start: ev.start?.dateTime ?? null,
    expected_end: ev.end?.dateTime ?? null,
    state: 'pending',
    candidate_session_token: tokenHash,
  });
  if (insErr) return null;

  return { id: sessionId, candidate_session_token: rawToken };
}

function generateToken(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

async function sha256Hex(s: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join('');
}
