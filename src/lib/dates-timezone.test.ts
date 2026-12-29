// Regression: session dates are local 'YYYY-MM-DD' keys. `new Date(key)` reads
// them as UTC midnight, which is the previous evening anywhere west of London.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { getWeeklyStats } from './analytics';
import { computeReadiness } from './readiness';
import { buildAthleteContext } from './coach';
import { exportToCSV, exportToJSON } from './export';
import { parseDistanceToMeters } from './units';
import { makeSession, makeProfile } from './test-helpers';

const originalTZ = process.env.TZ;
beforeAll(() => { process.env.TZ = 'America/New_York'; });
afterAll(() => { process.env.TZ = originalTZ; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** 8 PM in New York on Dec 29 — already Dec 30 in UTC. */
const evening = () => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 29, 20, 0)); };

describe('date keys west of UTC', () => {
  it('is really running in New York', () => {
    expect(new Date(2026, 11, 29).getTimezoneOffset()).toBe(300);
  });

  it('counts a session from six days ago in this week', () => {
    evening();
    expect(getWeeklyStats([makeSession({ date: '2026-12-23' })]).count).toBe(1);
  });

  it('counts days since the last throw by the calendar', () => {
    evening();
    const sessions = ['2026-12-20', '2026-12-22', '2026-12-25'].map((date) => makeSession({ date }));
    expect(computeReadiness(sessions).factors.join(' ')).not.toMatch(/days since/);
  });

  it('keeps a session from 13 days ago in the coach 14-day window', () => {
    evening();
    expect(buildAthleteContext(makeProfile(), [makeSession({ date: '2026-12-16' })]).last14.sessions).toBe(1);
  });

  it("names export files with today's local date", () => {
    evening();
    const names: string[] = [];
    vi.stubGlobal('window', {});
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => (k === 'throwingSessions' ? JSON.stringify([makeSession()]) : null),
      setItem: () => {},
    });
    vi.stubGlobal('document', { createElement: () => ({ set download(n: string) { names.push(n); }, click() {} }) });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    exportToJSON();
    exportToCSV();
    expect(names).toEqual(['throwing-tracker-backup-2026-12-29.json', 'throwing-tracker-sessions-2026-12-29.csv']);
  });

  it('has no `new Date(record.date)` left anywhere in the app', () => {
    const src = fileURLToPath(new URL('..', import.meta.url));
    const offenders = (readdirSync(src, { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f))
      .filter((f) => readFileSync(join(src, f), 'utf8')
        .split('\n')
        .some((line) => !line.trim().startsWith('//') && /new Date\([\w.?!]+\.date\)/.test(line)));
    expect(offenders).toEqual([]);
  });
});

describe('typed marks', () => {
  it("reads every way of writing 162 feet 4 inches, including phone smart quotes", () => {
    const want = parseDistanceToMeters('162-4', 'ft');
    expect(want).toBeCloseTo(49.48, 2);
    for (const typed of ["162' 4", "162'4\"", '162 4', '162\u2019 4\u201d', '162\u2032 4\u2033']) {
      expect(parseDistanceToMeters(typed, 'ft'), typed).toBe(want);
    }
  });
});
