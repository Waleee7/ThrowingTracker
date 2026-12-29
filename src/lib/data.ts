// "Delete all data": everything this app has written on this device.
import { storage } from './storage';
import { clearAllMedia } from './media-storage';

/** Returns false when videos/photos in IndexedDB could not be cleared. */
export async function deleteAllData(): Promise<boolean> {
  storage.clearAll();
  try {
    await clearAllMedia();
    return true;
  } catch {
    return false;
  }
}
