import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sdk = vi.hoisted(() => ({ fail: false }));
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      stream: () => ({
        abort() {},
        async *[Symbol.asyncIterator]() {
          if (sdk.fail) throw new Error('401');
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hello ' } };
          yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'thrower' } };
        },
      }),
    };
  },
}));

import { POST, GET } from './route';

let ip = 0;
const post = (body: unknown, extra: Record<string, string> = {}) =>
  POST(
    new Request('http://tt.test/api/coach', {
      method: 'POST',
      headers: { origin: 'http://tt.test', host: 'tt.test', 'x-real-ip': `10.0.0.${ip}`, ...extra },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
const ask = { messages: [{ role: 'user', content: 'How do I taper?' }], context: null };

beforeEach(() => { ip += 1; sdk.fail = false; vi.stubEnv('ANTHROPIC_API_KEY', ''); });
afterEach(() => vi.unstubAllEnvs());

describe('/api/coach', () => {
  it('serves quick tips without a key and says so', async () => {
    const res = await post(ask);
    expect(res.headers.get('x-coach-mode')).toBe('fallback');
    expect(await res.text()).toMatch(/taper/i);
    expect(await (await GET()).json()).toEqual({ mode: 'fallback' });
  });

  it('streams live text when the key works', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    const res = await post(ask);
    expect(res.headers.get('x-coach-mode')).toBe('live');
    expect(await res.text()).toBe('Hello thrower');
  });

  it('labels a failed live call as quick tips', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    sdk.fail = true;
    const res = await post(ask);
    expect(res.headers.get('x-coach-mode')).toBe('fallback');
  });

  it('refuses other origins, oversized bodies and bad JSON', async () => {
    expect((await post(ask, { origin: 'http://evil.test' })).status).toBe(403);
    expect((await post('x'.repeat(100_001))).status).toBe(413);
    expect((await post('{nope')).status).toBe(400);
    expect((await post('null')).status).toBe(400);
  });

  it('rate limits one address', async () => {
    for (let i = 0; i < 10; i++) expect((await post(ask)).status).toBe(200);
    const res = await post(ask);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});
