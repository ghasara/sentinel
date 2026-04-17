/**
 * Resend email wrapper. Used by calendar-sync, appeal-resolve,
 * session-summary workers.
 *
 * Decision: Resend (see Phase 0 commit).
 */

import { optionalEnv, requireEnv } from './env.ts';

export type EmailMessage = {
  to: string | string[];
  from?: string;
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
};

const RESEND_API = 'https://api.resend.com/emails';

export async function sendEmail(msg: EmailMessage): Promise<{ id: string } | null> {
  const apiKey = optionalEnv('RESEND_API_KEY', '');
  if (!apiKey) {
    console.warn('[email] RESEND_API_KEY unset — dropping message', {
      to: msg.to,
      subject: msg.subject,
    });
    return null;
  }

  const from = msg.from ?? requireEnv('RESEND_FROM_ADDRESS');

  const res = await fetch(RESEND_API, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: Array.isArray(msg.to) ? msg.to : [msg.to],
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      reply_to: msg.replyTo,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend ${res.status}: ${await res.text()}`);
  }
  const body = (await res.json()) as { id: string };
  return { id: body.id };
}

/**
 * Template: candidate install email.
 * Plain text first (deliverability); HTML mirrors with minimal styling.
 */
export function candidateInstallEmail(params: {
  candidateEmail: string;
  interviewerName: string;
  startTime: string; // ISO
  installUrl: string;
}): EmailMessage {
  const when = new Date(params.startTime).toLocaleString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  const text = [
    `Hi,`,
    ``,
    `You have an interview with ${params.interviewerName} on ${when}.`,
    ``,
    `The interview uses Sentinel — an integrity check that runs on your computer during the call.`,
    `Install the helper before the interview:`,
    ``,
    `  ${params.installUrl}`,
    ``,
    `What it does:`,
    `  • Reads OS-level metadata about what apps are running (not contents).`,
    `  • Never captures keystrokes, screenshots, or audio.`,
    `  • Runs only during your scheduled interview, then exits.`,
    ``,
    `You'll receive a post-interview report with every signal collected.`,
    `Full disclosure: https://sentinel.example/security`,
    ``,
    `— Sentinel`,
  ].join('\n');

  return {
    to: params.candidateEmail,
    subject: `Install the integrity helper before your interview (${when})`,
    text,
  };
}
