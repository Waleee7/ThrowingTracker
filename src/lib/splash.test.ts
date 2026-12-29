import { describe, it, expect, vi, afterEach } from 'vitest';
import { SPLASH_SCRIPT, SPLASH_SEEN_KEY, SPLASH_MS } from './splash';

/** Execute the exact shipped script against a fake browser. */
function run({ path = '/', store = new Map<string, string>(), throws = false } = {}) {
  const classes = new Set<string>();
  const listeners: Record<string, (e: unknown) => void> = {};
  const document = {
    documentElement: {
      classList: { add: (c: string) => classes.add(c), contains: (c: string) => classes.has(c) },
    },
    addEventListener: (type: string, fn: (e: unknown) => void) => { listeners[type] = fn; },
  };
  const sessionStorage = {
    getItem: (k: string) => { if (throws) throw new Error('blocked'); return store.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (throws) throw new Error('blocked'); store.set(k, v); },
  };
  new Function('document', 'sessionStorage', 'location', SPLASH_SCRIPT)(document, sessionStorage, { pathname: path });
  return { classes, listeners, store };
}

afterEach(() => vi.useRealTimers());

describe('launch splash gating', () => {
  it('shows on a cold open and remembers it for the session', () => {
    vi.useFakeTimers();
    const { classes, store } = run();
    expect(classes.has('no-splash')).toBe(false);
    expect(store.get(SPLASH_SEEN_KEY)).toBe('1');
  });

  it('does not show a second time in the same session', () => {
    vi.useFakeTimers();
    const store = new Map<string, string>();
    run({ store });
    expect(run({ store }).classes.has('no-splash')).toBe(true);
  });

  it('retires itself after its own duration', () => {
    vi.useFakeTimers();
    const { classes } = run();
    vi.advanceTimersByTime(SPLASH_MS + 100);
    expect(classes.has('no-splash')).toBe(true);
  });

  it('is skipped, never stuck, when storage throws', () => {
    expect(run({ throws: true }).classes.has('no-splash')).toBe(true);
  });

  it('stays off legal pages without spending the session', () => {
    const { classes, store } = run({ path: '/privacy' });
    expect(classes.has('no-splash')).toBe(true);
    expect(store.size).toBe(0);
  });

  it('dismisses on a tap on the splash, but not on taps elsewhere', () => {
    vi.useFakeTimers();
    const { classes, listeners } = run();
    listeners.click({ target: { closest: () => null } });
    expect(classes.has('splash-skip')).toBe(false);
    listeners.click({ target: { closest: () => ({}) } });
    expect(classes.has('splash-skip')).toBe(true);
    vi.advanceTimersByTime(200);
    expect(classes.has('no-splash')).toBe(true);
  });
});
