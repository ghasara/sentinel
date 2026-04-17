'use client';

import { useState, type FormEvent } from 'react';

function apiBase(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL
    ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1`
    : 'http://127.0.0.1:54321/functions/v1';
}

export function AppealForm({ token, signalId }: { token: string; signalId: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setStatus('sending');
    setMessage('');
    try {
      const res = await fetch(`${apiBase()}/appeal-submit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, signal_id: signalId, candidate_explanation: text }),
      });
      if (!res.ok) {
        const body = await res.text();
        setStatus('error');
        setMessage(body || `HTTP ${res.status}`);
        return;
      }
      setStatus('done');
      setMessage('Appeal submitted. A reviewer will respond by email.');
    } catch (e) {
      setStatus('error');
      setMessage((e as Error).message);
    }
  }

  if (status === 'done') {
    return (
      <p className="mt-2 rounded border border-green-200 bg-green-50 p-2 text-xs text-green-800">
        {message}
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 rounded border border-neutral-300 px-2 py-1 text-xs text-neutral-700 hover:bg-neutral-50"
      >
        Appeal this signal
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-2 space-y-2">
      <textarea
        required
        minLength={10}
        maxLength={4000}
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Explain why this signal doesn't reflect an integrity concern. Attach context, screenshots via links, etc."
        className="w-full rounded border border-neutral-300 p-2 text-sm"
      />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={status === 'sending'}
          className="rounded bg-neutral-900 px-3 py-1 text-xs font-medium text-white disabled:opacity-60"
        >
          Submit appeal
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded border border-neutral-300 px-3 py-1 text-xs"
        >
          Cancel
        </button>
      </div>
      {status === 'error' ? <p className="text-xs text-red-700">{message}</p> : null}
    </form>
  );
}
