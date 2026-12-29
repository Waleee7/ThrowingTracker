// Abuse protection for /api/coach: a public route that can spend a paid API key.
//
// The rate limiter lives in process memory, so on serverless it is BEST EFFORT
// only: each warm instance counts separately and a cold start resets it. It
// slows casual abuse; the hard ceiling is a spend limit on the Anthropic key.
import type { AthleteContext } from './coach';

export const LIMITS = {
  bodyBytes: 100_000,
  messages: 12,
  messageChars: 4_000,
  conversationChars: 16_000,
  contextChars: 6_000,
} as const;

/** True only for a browser POST coming from this site's own pages. */
export function isSameOrigin(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  const origin = headers.get('origin');
  if (!origin) return false;
  try {
    const { host } = new URL(origin);
    return host === headers.get('host') || host === headers.get('x-forwarded-host');
  } catch {
    return false;
  }
}

/** Vercel overwrites these headers, so a client can't spoof them there. */
export function clientIp(headers: Headers): string {
  return headers.get('x-real-ip') || headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
}

/** Read at most `max` bytes of the body; null when it is larger. */
export async function readBodyCapped(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get('content-length') ?? 0) > max) return null;
  if (!req.body) return '';
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export interface RateWindow { ms: number; max: number }

/** Sliding-window limiter. Rejected hits are not counted against the caller. */
export function createRateLimiter(windows: RateWindow[], maxKeys = 5_000) {
  const hits = new Map<string, number[]>();
  const horizon = Math.max(...windows.map((w) => w.ms));

  return function check(key: string, now: number = Date.now()): { ok: boolean; retryAfter: number } {
    const times = (hits.get(key) ?? []).filter((t) => now - t < horizon);
    let retryAfter = 0;
    for (const w of windows) {
      const inside = times.filter((t) => now - t < w.ms);
      if (inside.length >= w.max) {
        retryAfter = Math.max(retryAfter, Math.ceil((inside[inside.length - w.max] + w.ms - now) / 1000));
      }
    }
    if (retryAfter === 0) times.push(now);
    // Re-insert so the Map stays ordered by last use, then evict the stalest.
    hits.delete(key);
    hits.set(key, times);
    if (hits.size > maxKeys) hits.delete(hits.keys().next().value as string);
    return { ok: retryAfter === 0, retryAfter };
  };
}

const str = (v: unknown, max = 80): string => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};

/** The context is client-supplied and lands in the prompt: rebuild it field by field. */
export function sanitizeContext(raw: unknown): AthleteContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = obj(raw);
  const readiness = obj(c.readiness);
  const last14 = obj(c.last14);
  return {
    name: str(c.name, 60) || 'Athlete',
    sex: c.sex === 'M' || c.sex === 'F' ? c.sex : '',
    grade: str(c.grade, 30) || undefined,
    level: c.level === 'competitor' || c.level === 'elite' ? c.level : 'rookie',
    distanceUnit: c.distanceUnit === 'ft' ? 'ft' : 'm',
    events: list(c.events, 5).map((e) => str(e, 30)),
    goals: list(c.goals, 8).map((g) => str(g, 40)),
    streak: num(c.streak),
    totalSessions: num(c.totalSessions),
    readiness: {
      available: readiness.available === true,
      score: num(readiness.score),
      label: str(readiness.label, 30),
      factors: list(readiness.factors, 6).map((f) => str(f, 160)),
    },
    last14: { sessions: num(last14.sessions), throws: num(last14.throws), avgRpe: num(last14.avgRpe) },
    pbs: list(c.pbs, 5).map((p) => {
      const o = obj(p);
      return { event: str(o.event, 30), eventName: str(o.eventName, 30), mark: num(o.mark), date: str(o.date, 10) };
    }),
    recent: list(c.recent, 10).map((r) => {
      const o = obj(r);
      return {
        date: str(o.date, 10),
        event: str(o.event, 30),
        eventName: str(o.eventName, 30),
        bestMark: num(o.bestMark),
        avgMark: num(o.avgMark),
        throws: num(o.throws),
        fouls: num(o.fouls),
        rpe: num(o.rpe),
        type: o.type === 'competition' ? ('competition' as const) : ('training' as const),
        notes: str(o.notes, 90),
      };
    }),
  };
}

export interface Turn { role: 'user' | 'assistant'; content: string }

/** Valid turns only, newest kept, within both the count and character budgets. */
export function trimConversation(raw: unknown): Turn[] {
  const turns = (Array.isArray(raw) ? raw : [])
    .filter(
      (m): m is Turn =>
        !!m && (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' && m.content.trim().length > 0,
    )
    .slice(-LIMITS.messages)
    .map((m) => ({ role: m.role, content: m.content.slice(0, LIMITS.messageChars) }));

  let total = turns.reduce((n, t) => n + t.content.length, 0);
  // The Messages API must start with a user turn.
  while (turns.length && (total > LIMITS.conversationChars || turns[0].role === 'assistant')) {
    total -= turns.shift()!.content.length;
  }
  return turns;
}
