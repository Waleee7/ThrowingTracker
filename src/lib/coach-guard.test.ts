import { describe, it, expect } from 'vitest';
import {
  createRateLimiter, isSameOrigin, clientIp, readBodyCapped, sanitizeContext, trimConversation, LIMITS,
} from './coach-guard';

describe('rate limiter', () => {
  const make = () => createRateLimiter([{ ms: 1_000, max: 2 }, { ms: 10_000, max: 3 }]);

  it('allows up to the burst limit, then reports when to retry', () => {
    const check = make();
    expect(check('a', 0).ok).toBe(true);
    expect(check('a', 100).ok).toBe(true);
    const blocked = check('a', 200);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBe(1);
  });

  it('recovers when the window slides, and still enforces the longer window', () => {
    const check = make();
    check('a', 0);
    check('a', 100);
    expect(check('a', 1_200).ok).toBe(true);
    const blocked = check('a', 2_500);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBe(8);
    expect(check('a', 10_001).ok).toBe(true);
  });

  it('counts each caller separately and bounds its memory', () => {
    const check = createRateLimiter([{ ms: 1_000, max: 1 }], 2);
    expect(check('a', 0).ok).toBe(true);
    expect(check('b', 0).ok).toBe(true);
    expect(check('a', 1).ok).toBe(false);
    check('c', 2); // evicts the least recently used key (b)
    expect(check('b', 3).ok).toBe(true);
  });
});

describe('request guards', () => {
  const h = (o: Record<string, string>) => new Headers(o);

  it('accepts only this site as origin', () => {
    expect(isSameOrigin(h({ origin: 'https://tt.app', host: 'tt.app' }))).toBe(true);
    expect(isSameOrigin(h({ origin: 'https://evil.app', host: 'tt.app' }))).toBe(false);
    expect(isSameOrigin(h({ host: 'tt.app' }))).toBe(false);
    expect(isSameOrigin(h({ origin: 'null', host: 'tt.app' }))).toBe(false);
    expect(isSameOrigin(h({ origin: 'https://tt.app', host: 'tt.app', 'sec-fetch-site': 'cross-site' }))).toBe(false);
  });

  it('takes the platform IP header first', () => {
    expect(clientIp(h({ 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }))).toBe('1.1.1.1');
    expect(clientIp(h({ 'x-forwarded-for': '2.2.2.2, 3.3.3.3' }))).toBe('2.2.2.2');
    expect(clientIp(h({}))).toBe('unknown');
  });

  it('stops reading an oversized body even without a content-length', async () => {
    const req = (body: string) => new Request('https://tt.app', { method: 'POST', body });
    expect(await readBodyCapped(req('hello'), 10)).toBe('hello');
    expect(await readBodyCapped(req('x'.repeat(11)), 10)).toBeNull();
  });
});

describe('payload caps', () => {
  it('rebuilds a hostile context with bounded fields', () => {
    const ctx = sanitizeContext({ name: 'n'.repeat(5_000), events: Array(100).fill('x'), recent: 'nope', level: 'god' })!;
    expect(ctx.name).toHaveLength(60);
    expect(ctx.events).toHaveLength(5);
    expect(ctx.recent).toEqual([]);
    expect(ctx.level).toBe('rookie');
    expect(sanitizeContext('text')).toBeNull();
  });

  it('keeps the newest turns within budget and starting on a user turn', () => {
    const turns = Array.from({ length: 30 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `${i}:`.padEnd(3_000, 'x'),
    }));
    turns.push({ role: 'user', content: 'latest' });
    const out = trimConversation(turns);
    expect(out[0].role).toBe('user');
    expect(out[out.length - 1].content).toBe('latest');
    expect(out.reduce((n, t) => n + t.content.length, 0)).toBeLessThanOrEqual(LIMITS.conversationChars);
  });

  it('drops junk entries', () => {
    expect(trimConversation([null, { role: 'system', content: 'x' }, { role: 'user', content: '  ' }])).toEqual([]);
  });
});
