/**
 * An in-memory printer, files and share sheet for the invoice PDF (S23 follow-ups ruling 3). The
 * printer writes where expo-print does (`<cache>/Print/<n>.pdf`, holding the HTML it was given);
 * every file moved and removed is recorded, and the share sheet notes which file was on the phone
 * while it was open.
 */
import type { PdfShareDeps } from "../data/invoicingExport";
import { MEMORY_CACHE } from "./memoryCsvShare";

interface SharedPdf {
  uri: string;
  /** The HTML the file was printed from, while the sheet was open. */
  html: string;
  options: { mimeType: string; UTI: string };
}

export function memoryPdfShare(
  over: { available?: boolean; printFails?: boolean; moveFails?: boolean } = {},
) {
  const files = new Map<string, string>();
  const shared: Array<SharedPdf> = [];
  let printed = 0;
  const deps: PdfShareDeps = {
    files: {
      cacheDirectory: MEMORY_CACHE,
      makeDirectory: jest.fn(async () => {}),
      move: jest.fn(async (from: string, to: string) => {
        if (over.moveFails) {
          throw new Error("disk full");
        }
        const html = files.get(from);
        if (html === undefined) {
          throw new Error("no such file");
        }
        files.delete(from);
        files.set(to, html);
      }),
      remove: jest.fn(async (uri: string) => {
        for (const file of files.keys()) {
          if (file === uri || file.startsWith(uri)) {
            files.delete(file);
          }
        }
      }),
    },
    print: {
      printToFile: jest.fn(async (html: string) => {
        if (over.printFails) {
          throw new Error("web view failed");
        }
        printed += 1;
        const uri = `${MEMORY_CACHE}Print/${printed}.pdf`;
        files.set(uri, html);
        return { uri };
      }),
    },
    share: {
      isAvailable: jest.fn(async () => over.available ?? true),
      share: jest.fn(async (uri: string, options: { mimeType: string; UTI: string }) => {
        shared.push({ uri, html: files.get(uri) ?? "", options });
      }),
    },
  };
  return { deps, files, shared };
}
