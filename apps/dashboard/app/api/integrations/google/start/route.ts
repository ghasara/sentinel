import { NextResponse, type NextRequest } from 'next/server';

/**
 * Start the Google Calendar OAuth consent flow.
 *
 * Phase 5 scaffold. Redirects to Google if GOOGLE_CALENDAR_CLIENT_ID is set;
 * otherwise returns a helpful message. The callback handler lives at
 * /api/integrations/google/callback (to be added when a Google OAuth client
 * is provisioned).
 */
export async function GET(_req: NextRequest) {
  const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
  const redirect =
    process.env.GOOGLE_CALENDAR_REDIRECT_URI ??
    'http://localhost:3001/api/integrations/google/callback';

  if (!clientId) {
    return NextResponse.json(
      {
        error: 'google_not_configured',
        message:
          'Set GOOGLE_CALENDAR_CLIENT_ID and GOOGLE_CALENDAR_CLIENT_SECRET to enable Google Calendar.',
      },
      { status: 501 },
    );
  }

  const scopes = [
    'https://www.googleapis.com/auth/calendar.readonly',
    'https://www.googleapis.com/auth/calendar.events.readonly',
  ].join(' ');

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirect);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', scopes);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');

  return NextResponse.redirect(url.toString());
}
