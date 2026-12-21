/**
 * Removes the copy iOS makes of a file picked from Files. The system picker opens with
 * `asCopy: true` (expo-document-picker), so iOS first copies the file to `tmp/<bundle id>-Inbox/`;
 * expo-document-picker then copies it again to the cache folder and never removes the first. The
 * app only uses the second, so the first goes after each pick and with every sweep
 * (`sweepExports`). Android has no such folder. Never throws.
 */
import type { SweepFiles } from "./httpCacheSweep";

/** The cache folder in an iOS app's container; `tmp/` sits beside `Library/`. */
const IOS_CACHE_FOLDER = /\/Library\/Caches\/?$/;
const INBOX_SUFFIX = "-Inbox";

export async function sweepPickerInbox(files: SweepFiles): Promise<void> {
  const cache = files.cacheDirectory;
  if (!cache || !IOS_CACHE_FOLDER.test(cache)) {
    return;
  }
  const tmp = cache.replace(IOS_CACHE_FOLDER, "/tmp/");
  let names: Array<string>;
  try {
    names = await files.list(tmp);
  } catch {
    return;
  }
  for (const name of names) {
    if (name.endsWith(INBOX_SUFFIX)) {
      try {
        await files.remove(`${tmp}${name}`);
      } catch {
        // Tried again on the next launch, sign-out or deletion.
      }
    }
  }
}
