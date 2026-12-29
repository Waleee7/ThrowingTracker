// "Import backup" from a chosen file, shared by Profile and first-run setup.
// Every screen holds its own copy of stored state, so a successful restore
// reloads the app rather than patching each one.
import { importFromJSON, readBackup, MAX_BACKUP_BYTES } from './export';
import { storage } from './storage';

export const FLASH_KEY = 'ttFlash';

/** Resolves to an error message, or null when cancelled or reloading. */
export async function restoreFromFile(file: File): Promise<string | null> {
  if (file.size > MAX_BACKUP_BYTES) return 'That file is too large to be a ThrowingTracker backup';
  const content = await file.text();
  const check = readBackup(content);
  if (!check.valid || !check.data) return check.error ?? 'Could not read that file';

  const hasData = storage.getSessions().length > 0 || !!storage.getProfile()?.name;
  if (
    hasData &&
    !window.confirm(
      `Import ${check.data.sessions.length} session(s)? Sessions you don't have are added, and your profile is replaced by the one in the backup.`,
    )
  ) {
    return null;
  }

  const result = importFromJSON(content, 'merge');
  if (!result.success) return result.error ?? 'Import failed';
  try {
    sessionStorage.setItem(FLASH_KEY, `Imported ${result.sessionsImported} new session(s)`);
  } catch {
    // no confirmation message after reload; the data is still imported
  }
  window.location.reload();
  return null;
}
