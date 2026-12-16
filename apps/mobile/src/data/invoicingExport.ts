/**
 * Both invoicing CSV exports (E12 S23 PR D, ruling 4): the work log (the list as filtered, as web)
 * and the invoices; and one invoice as a PDF (S23 follow-ups ruling 3, `shareInvoicePdf` below). The engine (`@flump/finance-engine/invoicing`) makes the file name and the CSV
 * text; this writes it to the `exports` folder in the app's cache folder (left out of backups),
 * hands it to the system share sheet, and deletes it as soon as the sheet closes, shared or not, as
 * the data download does (`exportData.ts`). The folder is swept on launch, sign-out and deletion
 * (`sweepExports`), so a file left by a crash goes too. The text starts with a UTF-8 byte order
 * mark, as web's download, so spreadsheet apps read names with accents correctly.
 *
 * The files and the share sheet are injected (`deviceFiles.ts` gives the real ones), so every path
 * is tested on Node.
 */
import { buildInvoicePrintModel, invoicePdfFileName } from "@flump/finance-engine/invoicing";
import type {
  CsvExportArtifact,
  InvoicePrintOptions,
  InvoicingPageInvoice,
  InvoicingPageSettings,
} from "@flump/finance-engine/invoicing";
import { useCallback, useRef } from "react";
import { createDeviceFiles, createPdfPrinter, createShareSheet } from "./deviceFiles";
import type { ExportFiles, ShareSheet } from "./exportData";
import { EXPORT_FOLDER } from "./exportData";
import { buildInvoicePdfHtml } from "./invoicePdfHtml";

/** The file calls a CSV export needs, on URIs in the cache folder. */
export interface CsvFiles extends Pick<ExportFiles, "cacheDirectory" | "makeDirectory" | "remove"> {
  /** Writes text to a file as UTF-8, replacing any file there. */
  writeText(uri: string, text: string): Promise<void>;
}

export interface CsvShareDeps {
  files: CsvFiles;
  share: ShareSheet;
}

/** `shared`: the sheet opened and closed (the phone does not say whether it was sent). */
export type ShareOutcome = "shared" | "failed";

/** The engine's names (`work-log-2026-11-21.csv`, `invoices-2026-11-21.csv`); nothing else is used. */
const CSV_FILE_NAME = /^[a-z][a-z-]*-\d{4}-\d{2}-\d{2}\.csv$/;

const BYTE_ORDER_MARK = "\uFEFF";

/** Writes the CSV, opens the share sheet, and deletes the file when the sheet closes. */
export async function shareCsvExport(
  { files, share }: CsvShareDeps,
  artifact: CsvExportArtifact,
): Promise<ShareOutcome> {
  if (!files.cacheDirectory || !CSV_FILE_NAME.test(artifact.fileName)) {
    return "failed";
  }
  const folder = `${files.cacheDirectory}${EXPORT_FOLDER}/`;
  const uri = `${folder}${artifact.fileName}`;
  const removeQuietly = async () => {
    try {
      await files.remove(uri);
    } catch {
      // Swept on the next launch, sign-out or deletion.
    }
  };
  try {
    await files.makeDirectory(folder);
  } catch {
    return "failed";
  }
  try {
    await files.writeText(uri, `${BYTE_ORDER_MARK}${artifact.content}`);
    if (!(await share.isAvailable())) {
      return "failed";
    }
    await share.share(uri, { mimeType: "text/csv", UTI: "public.comma-separated-values-text" });
    return "shared";
  } catch {
    return "failed";
  } finally {
    // Whether or not it was shared, the copy on this phone goes as soon as the sheet closes.
    await removeQuietly();
  }
}

let deviceDeps: CsvShareDeps | undefined;

/** The phone's own files and share sheet, made on first use. */
function onDevice(): CsvShareDeps {
  deviceDeps ??= { files: createDeviceFiles(), share: createShareSheet() };
  return deviceDeps;
}

/**
 * A screen's CSV share: one at a time (a second tap while the sheet is open does nothing and
 * answers `null`). `deps` replaces the phone's files and share sheet in tests.
 */
export function useCsvShare(deps?: CsvShareDeps) {
  const inFlight = useRef(false);
  return useCallback(
    async (artifact: CsvExportArtifact): Promise<ShareOutcome | null> => {
      if (inFlight.current) {
        return null;
      }
      inFlight.current = true;
      try {
        return await shareCsvExport(deps ?? onDevice(), artifact);
      } finally {
        inFlight.current = false;
      }
    },
    [deps],
  );
}

// ---------------------------------------------------------------------------
// One invoice as a PDF (S23 follow-ups ruling 3)
// ---------------------------------------------------------------------------

/** The file calls the PDF share needs, on URIs in the cache folder. */
type PdfFiles = Pick<ExportFiles, "cacheDirectory" | "makeDirectory" | "move" | "remove">;

/** expo-print's `printToFileAsync`: renders the HTML to a PDF in the cache folder's `Print` folder. */
export interface PdfPrinter {
  printToFile(html: string): Promise<{ uri: string }>;
}

export interface PdfShareDeps {
  files: PdfFiles;
  print: PdfPrinter;
  share: ShareSheet;
}

export interface InvoicePdfArtifact {
  fileName: string;
  html: string;
}

/** The engine's name (`invoice-INV-0001.pdf`); nothing else is used. */
const PDF_FILE_NAME = /^invoice(?:-[A-Za-z0-9]+)*\.pdf$/;

/**
 * The engine's print model, its file name and the HTML for one invoice; `options.showExtraDetail`
 * prints each line's extra detail (off unless the person turned it on).
 */
export function buildInvoicePdfArtifact(
  invoice: InvoicingPageInvoice,
  settings: Pick<
    InvoicingPageSettings,
    "businessName" | "businessAddress" | "businessEmail" | "vatNumber"
  >,
  options: InvoicePrintOptions = {},
): InvoicePdfArtifact {
  return {
    fileName: invoicePdfFileName(invoice.invoiceNumber),
    html: buildInvoicePdfHtml(buildInvoicePrintModel(invoice, settings, options)),
  };
}

/**
 * Prints the invoice to a PDF, moves it into the `exports` folder under the engine's name, opens the
 * share sheet, and deletes both expo-print's file and the copy when the sheet closes, shared or not.
 * expo-print writes to `<cache>/Print/<uuid>.pdf`; that folder is swept with `exports` on launch,
 * sign-out and deletion (`sweepExports`), so a file left by a crash goes too.
 */
export async function shareInvoicePdf(
  { files, print, share }: PdfShareDeps,
  artifact: InvoicePdfArtifact,
): Promise<ShareOutcome> {
  const cache = files.cacheDirectory;
  if (!cache || !PDF_FILE_NAME.test(artifact.fileName)) {
    return "failed";
  }
  const folder = `${cache}${EXPORT_FOLDER}/`;
  const uri = `${folder}${artifact.fileName}`;
  let printed: string | null = null;
  const removeQuietly = async (target: string) => {
    try {
      await files.remove(target);
    } catch {
      // Swept on the next launch, sign-out or deletion.
    }
  };
  try {
    if (!(await share.isAvailable())) {
      return "failed";
    }
    await files.makeDirectory(folder);
    printed = (await print.printToFile(artifact.html)).uri;
    await files.move(printed, uri);
    await share.share(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
    return "shared";
  } catch {
    return "failed";
  } finally {
    // expo-print's own file (gone after the move, unless the move failed) and the shared copy.
    // Only a file inside the app's cache folder is ever removed.
    if (printed?.startsWith(cache)) {
      await removeQuietly(printed);
    }
    await removeQuietly(uri);
  }
}

let devicePdfDeps: PdfShareDeps | undefined;

function pdfOnDevice(): PdfShareDeps {
  devicePdfDeps ??= {
    files: createDeviceFiles(),
    print: createPdfPrinter(),
    share: createShareSheet(),
  };
  return devicePdfDeps;
}

/**
 * A screen's invoice PDF share: one at a time (a second tap while one is being made or the sheet
 * is open does nothing and answers `null`). `deps` replaces the phone's in tests.
 */
export function useInvoicePdfShare(deps?: PdfShareDeps) {
  const inFlight = useRef(false);
  return useCallback(
    async (artifact: InvoicePdfArtifact): Promise<ShareOutcome | null> => {
      if (inFlight.current) {
        return null;
      }
      inFlight.current = true;
      try {
        return await shareInvoicePdf(deps ?? pdfOnDevice(), artifact);
      } finally {
        inFlight.current = false;
      }
    },
    [deps],
  );
}
