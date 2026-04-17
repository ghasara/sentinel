/**
 * Structured JSON logging. Supabase Logs ingests anything printed to stdout
 * as a single "msg" field by default; emitting well-shaped JSON unlocks
 * search and alerting.
 *
 * NEVER log candidate emails, evidence payloads, or token material. Log
 * session_id (public-ish identifier) and an error code only.
 */

type Level = 'debug' | 'info' | 'warn' | 'error';

type Fields = Record<string, string | number | boolean | null | undefined>;

function emit(level: Level, msg: string, fields?: Fields) {
  const record = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...sanitize(fields),
  };
  const line = JSON.stringify(record);
  if (level === 'error' || level === 'warn') {
    console.error(line);
  } else {
    console.log(line);
  }
}

// Belt-and-braces: drop fields whose name screams "secret". The intent is
// that callers don't pass these in the first place; this is a safety net.
function sanitize(f?: Fields): Fields {
  if (!f) return {};
  const out: Fields = {};
  for (const [k, v] of Object.entries(f)) {
    if (/token|secret|password|email|evidence/i.test(k)) {
      continue;
    }
    out[k] = v;
  }
  return out;
}

export const log = {
  debug: (msg: string, fields?: Fields) => emit('debug', msg, fields),
  info: (msg: string, fields?: Fields) => emit('info', msg, fields),
  warn: (msg: string, fields?: Fields) => emit('warn', msg, fields),
  error: (msg: string, fields?: Fields) => emit('error', msg, fields),
};
