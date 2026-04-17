import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Refresh the Supabase auth session on every request.
 *
 * Without this, @supabase/ssr's server client can see stale or missing auth
 * cookies after a token refresh. This middleware mirrors the pattern from
 * Supabase's official Next.js guide: create a response, pass its cookie
 * setter to the Supabase client, call getUser() to force a refresh if
 * needed, then return the response so the refreshed cookies are set on
 * the client.
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          response.cookies.set({ name, value, ...options });
        },
        remove(name: string, options: CookieOptions) {
          response.cookies.set({ name, value: '', ...options });
        },
      },
    },
  );

  // If Supabase is unreachable in local dev (e.g. `supabase start` hasn't
  // been run), treat that as "no user" and fall through to the login redirect
  // rather than 500-ing the whole dashboard.
  let user: { id: string } | null = null;
  try {
    const res = await supabase.auth.getUser();
    user = res.data.user ?? null;
  } catch {
    user = null;
  }

  // Protect the dashboard. Everything under /(dashboard) requires a session;
  // unauth users get bounced to /login. The (auth) group is always allowed.
  const path = request.nextUrl.pathname;
  const isAuthPath = path === '/login' || path.startsWith('/auth/') || path.startsWith('/_next/');
  const isCandidatePath = path.startsWith('/candidate/');

  if (!user && !isAuthPath && !isCandidatePath) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  if (user && path === '/login') {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // Skip static assets and the Next internals. Everything else hits middleware.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
