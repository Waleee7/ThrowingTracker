import { describe, it, expect, beforeEach, vi } from 'vitest';
import { buildBackup, importFromJSON, readBackup, sanitizeProfile, validateImportData } from './export';
import { deleteAllData } from './data';
import { storage } from './storage';
import { makeSession, makeProfile } from './test-helpers';

const clearAllMedia = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('./media-storage', () => ({ clearAllMedia }));

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  clearAllMedia.mockClear();
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
  });
});

const file = (extra: object) =>
  JSON.stringify({ version: 1, exportDate: '', profile: null, sessions: [], ...extra });

describe('backup round trip', () => {
  it('export, delete everything, import brings it all back', async () => {
    storage.setProfile(makeProfile({ name: 'Ada', events: ['discus'] }));
    storage.setSessions([makeSession({ id: '1' }), makeSession({ id: '2' })]);
    storage.setMeets([{ id: 'm1', name: 'State', date: '2027-05-01' }]);
    storage.setGoalMarks([{ event: 'discus', targetMark: 60 }]);
    storage.setRecapEnabled(false);
    mem.set('throwingHaptics', 'false');
    const backup = JSON.stringify(buildBackup());

    expect(await deleteAllData()).toBe(true);
    expect(clearAllMedia).toHaveBeenCalled();
    expect([...mem.keys()]).toEqual([]);

    expect(importFromJSON(backup)).toEqual({ success: true, sessionsImported: 2 });
    expect(storage.getProfile()?.name).toBe('Ada');
    expect(storage.getSessions()).toHaveLength(2);
    expect(storage.getMeets()[0].name).toBe('State');
    expect(storage.getGoalMarks()[0].targetMark).toBe(60);
    expect(storage.getRecapEnabled()).toBe(false);
  });

  it('reports when videos could not be cleared', async () => {
    clearAllMedia.mockRejectedValueOnce(new Error('blocked'));
    expect(await deleteAllData()).toBe(false);
  });

  it('merging keeps existing sessions and skips duplicates', () => {
    storage.setSessions([makeSession({ id: '1', notes: 'mine' })]);
    const r = importFromJSON(file({ sessions: [makeSession({ id: '1' }), makeSession({ id: '3' })] }));
    expect(r.sessionsImported).toBe(1);
    expect(storage.getSessions().map((s) => s.id)).toEqual(['1', '3']);
    expect(storage.getSessions()[0].notes).toBe('mine');
  });

  it('writes nothing for a bad file', () => {
    storage.setSessions([makeSession({ id: '1' })]);
    expect(importFromJSON('{oops').success).toBe(false);
    expect(importFromJSON(file({ sessions: [{ ...makeSession(), throwLog: 'x' }] })).success).toBe(false);
    expect(storage.getSessions()).toHaveLength(1);
  });
});

describe('import validation', () => {
  it('repairs a profile whose fields have the wrong types', () => {
    const p = sanitizeProfile({ name: 42, events: 'discus', height: null, weight: 'heavy', sex: 'x' })!;
    expect(p.name).toBe('');
    expect(p.events).toEqual([]);
    expect(p.height.unit).toBe('ft/in');
    expect(p.sex).toBe('');
    expect(sanitizeProfile('nope')).toBeNull();
  });

  it('rejects malformed throw logs and landing points', () => {
    const bad = (extra: object) => validateImportData(JSON.parse(file({ sessions: [{ ...makeSession(), ...extra }] })));
    expect(bad({ throwLog: [{ mark: 'far', foul: false }] }).valid).toBe(false);
    expect(bad({ landingZone: [{ x: 1 }] }).valid).toBe(false);
  });

  it('drops script-like attachments and junk meets or goals', () => {
    const r = readBackup(file({
      sessions: [{ ...makeSession(), media: [{ id: 'a', name: 'n', type: 't', dataUrl: 'javascript:alert(1)' }] }],
      meets: [{ id: 'm', name: 'x', date: 'soon' }],
      goalMarks: [{ event: 'discus', targetMark: -1 }],
    }));
    expect(r.data?.sessions[0].media).toEqual([]);
    expect(r.data?.meets).toEqual([]);
    expect(r.data?.goalMarks).toEqual([]);
  });

  it('accepts a backup whose implement weight was blank', () => {
    const r = readBackup(file({ sessions: [{ ...makeSession(), implementWeight: null }] }));
    expect(r.valid).toBe(true);
    expect(r.data?.sessions[0].implementWeight).toBe(0);
  });
});
