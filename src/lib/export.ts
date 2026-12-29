import { Session, Profile, Meet, GoalMark } from './types';
import { storage } from './storage';
import { DEFAULT_PROFILE } from './constants';
import { toLocalDateKey } from './dates';
import { isHapticsEnabled, setHapticsEnabled } from './haptics';

interface ExportData {
  version: 1;
  exportDate: string;
  profile: Profile | null;
  sessions: Session[];
  // Added in 3.5; older backups simply don't have them.
  meets?: Meet[];
  goalMarks?: GoalMark[];
  preferences?: { recapEnabled?: boolean; haptics?: boolean };
}

/** Anything bigger is not a backup this app wrote. */
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Everything that lives in localStorage. Videos stay on the device (IndexedDB). */
export function buildBackup(now: Date = new Date()): ExportData {
  return {
    version: 1,
    exportDate: now.toISOString(),
    profile: storage.getProfile(),
    sessions: storage.getSessions(),
    meets: storage.getMeets(),
    goalMarks: storage.getGoalMarks(),
    preferences: { recapEnabled: storage.getRecapEnabled(), haptics: isHapticsEnabled() },
  };
}

function download(content: string, type: string, name: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // Safari reads the blob after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function exportToJSON(): void {
  const data = buildBackup();
  download(
    JSON.stringify(data, null, 2),
    'application/json',
    `throwing-tracker-backup-${toLocalDateKey()}.json`,
  );
  storage.setLastExport(data.exportDate);
}

function csvCell(value: string | number): string {
  const s = String(value ?? '');
  // OWASP: neutralize CSV formula injection in spreadsheet apps
  const guarded = typeof value === 'string' && /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export function exportToCSV(): void {
  const sessions = storage.getSessions();
  if (sessions.length === 0) return;

  const headers = [
    'Date', 'Event', 'Type', 'RPE', 'Throws',
    'Implement Weight', 'Weight Unit', 'Best Mark (m)',
    'Avg Mark (m)', 'Meet Name', 'Placement', 'Notes',
  ];

  const rows: (string | number)[][] = sessions.map((s) => [
    s.date,
    s.event,
    s.sessionType,
    s.rpe,
    s.throws,
    s.implementWeight,
    s.weightUnit,
    s.bestMark,
    s.avgMark,
    s.meetName || '',
    s.placement || '',
    s.notes || '',
  ]);

  const csv = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ].join('\n');
  download(csv, 'text/csv', `throwing-tracker-sessions-${toLocalDateKey()}.csv`);
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/**
 * A backup is a file from outside: a wrong-typed profile field would crash every
 * screen that reads it, so rebuild the profile with each field type-checked.
 */
export function sanitizeProfile(raw: unknown): Profile | null {
  if (!isObject(raw)) return null;
  const height = isObject(raw.height) ? raw.height : {};
  const weight = isObject(raw.weight) ? raw.weight : {};
  const profile: Profile = {
    ...DEFAULT_PROFILE,
    name: text(raw.name).slice(0, 80),
    height: {
      value: text(height.value),
      unit: height.unit === 'cm' ? 'cm' : 'ft/in',
      feet: text(height.feet),
      inches: text(height.inches),
    },
    weight: { value: text(weight.value), unit: weight.unit === 'kg' ? 'kg' : 'lbs' },
    sex: raw.sex === 'M' || raw.sex === 'F' ? raw.sex : '',
    events: strings(raw.events),
    notes: text(raw.notes),
    distanceUnit: raw.distanceUnit === 'ft' ? 'ft' : 'm',
  };
  if (typeof raw.grade === 'string') profile.grade = raw.grade as Profile['grade'];
  if (typeof raw.country === 'string') profile.country = raw.country;
  if (isFiniteNumber(raw.birthYear)) profile.birthYear = raw.birthYear;
  if (Array.isArray(raw.goals)) profile.goals = strings(raw.goals) as Profile['goals'];
  if (Array.isArray(raw.prs)) {
    profile.prs = raw.prs.filter(
      (p) => isObject(p) && typeof p.event === 'string' && isFiniteNumber(p.mark),
    ) as unknown as Profile['prs'];
  }
  for (const key of ['athleteLevel', 'athleteLevelOverride'] as const) {
    const v = raw[key];
    if (v === 'rookie' || v === 'competitor' || v === 'elite') profile[key] = v;
  }
  return profile;
}

/** Check the detail arrays and coerce free-text fields; null if unusable. */
function sanitizeSession(raw: Record<string, unknown>): Session | null {
  const { throwLog, landingZone, media } = raw;
  if (throwLog !== undefined) {
    if (!Array.isArray(throwLog)) return null;
    if (!throwLog.every((t) => isObject(t) && typeof t.foul === 'boolean' && isFiniteNumber(t.mark) && t.mark >= 0)) {
      return null;
    }
  }
  if (landingZone !== undefined) {
    if (!Array.isArray(landingZone)) return null;
    if (!landingZone.every((p) => isObject(p) && [p.x, p.y, p.distance].every(isFiniteNumber))) return null;
  }
  if (media !== undefined && !Array.isArray(media)) return null;

  const session = {
    ...raw,
    id: String(raw.id),
    event: String(raw.event),
    sessionType: raw.sessionType === 'competition' ? 'competition' : 'training',
    // NaN is written to JSON as null, so a blank implement must not fail a restore.
    implementWeight: isFiniteNumber(raw.implementWeight) ? raw.implementWeight : 0,
    weightUnit: raw.weightUnit === 'lbs' ? 'lbs' : 'kg',
    notes: text(raw.notes),
    meetName: text(raw.meetName),
    placement: text(raw.placement),
  } as Session;

  if (Array.isArray(media)) {
    session.media = media.filter(
      (m) =>
        isObject(m) && typeof m.id === 'string' && typeof m.name === 'string' && typeof m.type === 'string' &&
        (m.dataUrl === undefined || /^data:(image|video)\//.test(String(m.dataUrl))),
    ) as unknown as Session['media'];
  }
  return session;
}

export function validateImportData(data: unknown): { valid: boolean; error?: string; data?: ExportData } {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Invalid file format' };
  }

  const d = data as Record<string, unknown>;

  if (d.version !== 1) {
    return { valid: false, error: 'Unsupported backup version' };
  }

  if (!Array.isArray(d.sessions)) {
    return { valid: false, error: 'Missing sessions data' };
  }

  // Validate each session. id/date/event identity checks plus per-field numeric
  // sanity so a malformed backup can't write NaN/garbage into storage and blank
  // out the charts.
  for (const session of d.sessions) {
    if (!session || typeof session !== 'object') {
      return { valid: false, error: 'Invalid session data found' };
    }
    if (!session.id || !session.date || !session.event) {
      return { valid: false, error: 'Invalid session data found' };
    }
    if (!DATE_KEY_RE.test(String(session.date))) {
      return { valid: false, error: 'Invalid session date found' };
    }
    // Marks must be finite, non-negative numbers (distances in meters).
    if (
      !isFiniteNumber(session.bestMark) ||
      session.bestMark < 0 ||
      !isFiniteNumber(session.avgMark) ||
      session.avgMark < 0
    ) {
      return { valid: false, error: 'Invalid mark value found' };
    }
    // Throw count must be a non-negative integer.
    if (
      !isFiniteNumber(session.throws) ||
      session.throws < 0 ||
      !Number.isInteger(session.throws)
    ) {
      return { valid: false, error: 'Invalid throw count found' };
    }
    // RPE is a 1-10 scale.
    if (!isFiniteNumber(session.rpe) || session.rpe < 1 || session.rpe > 10) {
      return { valid: false, error: 'Invalid RPE value found' };
    }
  }

  const sessions: Session[] = [];
  const seen = new Set<string>();
  for (const raw of d.sessions as Record<string, unknown>[]) {
    const session = sanitizeSession(raw);
    if (!session) return { valid: false, error: 'Invalid throw details found' };
    if (!seen.has(session.id)) sessions.push(session);
    seen.add(session.id);
  }

  const meets = (Array.isArray(d.meets) ? d.meets : []).filter(
    (m): m is Meet =>
      isObject(m) && typeof m.id === 'string' && typeof m.name === 'string' && DATE_KEY_RE.test(text(m.date)),
  );
  const goalMarks = (Array.isArray(d.goalMarks) ? d.goalMarks : []).filter(
    (g): g is GoalMark => isObject(g) && typeof g.event === 'string' && isFiniteNumber(g.targetMark) && g.targetMark > 0,
  );
  const prefs = isObject(d.preferences) ? d.preferences : {};

  return {
    valid: true,
    data: {
      version: 1,
      exportDate: text(d.exportDate),
      profile: sanitizeProfile(d.profile),
      sessions,
      meets,
      goalMarks,
      preferences: {
        recapEnabled: typeof prefs.recapEnabled === 'boolean' ? prefs.recapEnabled : undefined,
        haptics: typeof prefs.haptics === 'boolean' ? prefs.haptics : undefined,
      },
    },
  };
}

/** Parse + validate a backup file without writing anything. */
export function readBackup(fileContent: string): { valid: boolean; error?: string; data?: ExportData } {
  try {
    return validateImportData(JSON.parse(fileContent));
  } catch {
    return { valid: false, error: 'This is not a ThrowingTracker backup file' };
  }
}

export function importFromJSON(
  fileContent: string,
  mode: 'replace' | 'merge' = 'merge'
): { success: boolean; error?: string; sessionsImported: number } {
  const validation = readBackup(fileContent);
  if (!validation.valid || !validation.data) {
    return { success: false, error: validation.error, sessionsImported: 0 };
  }
  const backup = validation.data;

  // Merge keeps what's on the device and adds what's new (matched by id/event).
  const merge = <T,>(existing: T[], incoming: T[], key: (item: T) => string): T[] => {
    if (mode === 'replace') return incoming;
    const have = new Set(existing.map(key));
    return [...existing, ...incoming.filter((item) => !have.has(key(item)))];
  };

  const before = mode === 'replace' ? 0 : storage.getSessions().length;
  const sessions = merge(storage.getSessions(), backup.sessions, (s) => s.id);
  if (!storage.setSessions(sessions)) {
    return { success: false, error: 'Device storage is full — nothing was imported', sessionsImported: 0 };
  }
  if (backup.profile) storage.setProfile(backup.profile);
  storage.setMeets(merge(storage.getMeets(), backup.meets ?? [], (m) => m.id));
  storage.setGoalMarks(merge(storage.getGoalMarks(), backup.goalMarks ?? [], (g) => g.event));
  if (backup.preferences?.recapEnabled !== undefined) storage.setRecapEnabled(backup.preferences.recapEnabled);
  if (backup.preferences?.haptics !== undefined) setHapticsEnabled(backup.preferences.haptics);

  return { success: true, sessionsImported: sessions.length - before };
}

export function shouldShowBackupReminder(): boolean {
  const lastExport = storage.getLastExport();
  if (!lastExport) return true;

  const daysSinceExport = (Date.now() - new Date(lastExport).getTime()) / (1000 * 60 * 60 * 24);
  return daysSinceExport > 30;
}
