'use client';

import { useState, type FormEvent } from 'react';
import { createBrowserSupabaseClient } from '../../lib/supabase/client';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3001';

export default function LoginPage() {
  const supabase = createBrowserSupabaseClient();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState<string>('');

  async function signInWithGoogle() {
    setStatus('sending');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${siteUrl}/auth/callback` },
    });
    if (error) {
      setStatus('error');
      setMessage(error.message);
    }
  }

  async function signInWithMagicLink(e: FormEvent) {
    e.preventDefault();
    setStatus('sending');
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${siteUrl}/auth/callback` },
    });
    if (error) {
      setStatus('error');
      setMessage(error.message);
      return;
    }
    setStatus('sent');
    setMessage(
      `Check ${email} for a sign-in link. In local dev, open http://localhost:54324 to see Inbucket.`,
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-8 p-6">
      <header>
        <h1 className="text-2xl font-semibold">Sentinel</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Interview integrity dashboard — sign in to continue.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={status === 'sending'}
          className="rounded border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-60"
        >
          Continue with Google
        </button>

        <div className="flex items-center gap-2 py-1 text-xs text-neutral-400">
          <div className="h-px flex-1 bg-neutral-200" />
          or
          <div className="h-px flex-1 bg-neutral-200" />
        </div>

        <form onSubmit={signInWithMagicLink} className="flex flex-col gap-2">
          <label htmlFor="email" className="text-sm">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded border border-neutral-300 px-3 py-2 text-sm"
            placeholder="you@company.com"
          />
          <button
            type="submit"
            disabled={status === 'sending'}
            className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
          >
            Email me a sign-in link
          </button>
        </form>

        {status === 'sent' && (
          <p role="status" className="text-sm text-green-700">
            {message}
          </p>
        )}
        {status === 'error' && (
          <p role="alert" className="text-sm text-red-600">
            {message}
          </p>
        )}
      </section>

      <footer className="text-xs text-neutral-400">
        Your sign-in creates no candidate account — candidates are authenticated per-session via
        HMAC URLs. See{' '}
        <a href="https://github.com/" className="underline" target="_blank" rel="noreferrer">
          docs/security.md
        </a>
        .
      </footer>
    </main>
  );
}
