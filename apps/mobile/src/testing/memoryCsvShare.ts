/**
 * In-memory files and share sheet for the invoicing CSV exports (E12 S23 PR D): every file written
 * and removed is recorded, and the share sheet notes which files were on the phone while it was open.
 */
import type { CsvShareDeps } from "../data/invoicingExport";

export const MEMORY_CACHE = "file:///data/app/cache/";

interface SharedFile {
  uri: string;
  /** The file's text while the sheet was open. */
  text: string;
  options: { mimeType: string; UTI: string };
}

export function memoryCsvShare(over: { available?: boolean; writeFails?: boolean } = {}) {
  const files = new Map<string, string>();
  const shared: Array<SharedFile> = [];
  const deps: CsvShareDeps = {
    files: {
      cacheDirectory: MEMORY_CACHE,
      makeDirectory: jest.fn(async () => {}),
      writeText: jest.fn(async (uri: string, text: string) => {
        if (over.writeFails) {
          throw new Error("disk full");
        }
        files.set(uri, text);
      }),
      remove: jest.fn(async (uri: string) => {
        for (const file of files.keys()) {
          if (file === uri || file.startsWith(uri)) {
            files.delete(file);
          }
        }
      }),
    },
    share: {
      isAvailable: jest.fn(async () => over.available ?? true),
      share: jest.fn(async (uri: string, options: { mimeType: string; UTI: string }) => {
        shared.push({ uri, text: files.get(uri) ?? "", options });
      }),
    },
  };
  return { deps, files, shared };
}
