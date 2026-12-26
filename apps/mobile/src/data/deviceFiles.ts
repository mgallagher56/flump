/**
 * The real files, printer and share sheet behind the export (E12 S9), the invoicing CSV exports
 * (E12 S23 PR D) and the invoice PDF (S23 follow-ups ruling 3): expo-file-system's legacy calls (its
 * download answers with the status and headers, which the export needs to tell a 401 or a 429 from
 * a file), expo-print and expo-sharing. Only `src/data` may import these modules
 * (no-restricted-imports in .oxlintrc.json), so no screen can write a file or open a share sheet
 * behind the export's back. The exports' tests drive `exportData.ts` and `invoicingExport.ts` with
 * in-memory stand-ins; `invoicePdfDevice.test.tsx` drives the PDF through these with the modules
 * mocked.
 */

import { requireOptionalNativeModule } from "expo";
import type * as DocumentPicker from "expo-document-picker";
import {
  cacheDirectory,
  deleteAsync,
  createDownloadResumable,
  FileSystemSessionType,
  makeDirectoryAsync,
  moveAsync,
  readAsStringAsync,
  readDirectoryAsync,
  writeAsStringAsync,
} from "expo-file-system/legacy";
import type * as ImageManipulator from "expo-image-manipulator";
import type * as ImagePicker from "expo-image-picker";
import type * as Print from "expo-print";
import type * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { whileShareSheetIsOpen } from "../device/shareSheet";
import type { ExportFiles, ShareSheet } from "./exportData";
import type { SweepFiles } from "./httpCacheSweep";
import type { CsvFiles, PdfPrinter } from "./invoicingExport";

/** The cache folder for the HTTP cache sweep (`httpCacheSweep.ts`, E12 S7). */
export function createSweepFiles(): SweepFiles {
  return {
    cacheDirectory,
    list: (uri) => readDirectoryAsync(uri),
    remove: (uri) => deleteAsync(uri, { idempotent: true }),
  };
}

export function createDeviceFiles(): ExportFiles & CsvFiles {
  return {
    cacheDirectory,
    makeDirectory: (uri) => makeDirectoryAsync(uri, { intermediates: true }),
    async download(url, to, headers) {
      const result = await createDownloadResumable(url, to, {
        headers,
        sessionType: FileSystemSessionType.FOREGROUND,
      }).downloadAsync();
      if (!result) {
        throw new Error("the download was cancelled");
      }
      return { status: result.status, headers: result.headers };
    },
    readText: (uri) => readAsStringAsync(uri),
    // The invoicing CSV exports (E12 S23 PR D): text made on the phone, written as UTF-8.
    writeText: (uri, text) => writeAsStringAsync(uri, text),
    move: (from, to) => moveAsync({ from, to }),
    list: (uri) => readDirectoryAsync(uri),
    remove: (uri) => deleteAsync(uri, { idempotent: true }),
  };
}

/**
 * expo-sharing loads its native module as it is imported, so it is required only once the module is
 * known to be there: a development build from before S9 then says the download failed instead of
 * failing to start.
 */
export function createShareSheet(): ShareSheet {
  if (!requireOptionalNativeModule("ExpoSharing")) {
    return { isAvailable: async () => false, share: async () => {} };
  }
  const sharing: typeof Sharing = require("expo-sharing");
  return {
    isAvailable: () => sharing.isAvailableAsync(),
    share: (uri, options) => whileShareSheetIsOpen(() => sharing.shareAsync(uri, options)),
  };
}

/** A4 at 72 points to the inch, as UK invoices print (expo-print's default is US Letter). */
const A4 = { width: 595, height: 842 };

/**
 * 15mm on each side in points (15 / 25.4 * 72). iOS's printer ignores CSS `@page` margins, so
 * expo-print takes them as its iOS-only `margins` option; Android honours the stylesheet's
 * `@page { margin: 15mm }` in `invoicePdfHtml.ts`, so it gets no option and no doubled margin.
 */
const PAGE_MARGIN_PT = (15 / 25.4) * 72;
const IOS_MARGINS = {
  left: PAGE_MARGIN_PT,
  top: PAGE_MARGIN_PT,
  right: PAGE_MARGIN_PT,
  bottom: PAGE_MARGIN_PT,
};

/**
 * expo-print, required only once its native module is known to be there (as expo-sharing): a
 * development build from before the PDF says it could not prepare the file instead of failing to
 * start. It writes the PDF to `<cache>/Print/<uuid>.pdf` on both platforms.
 */
export function createPdfPrinter(): PdfPrinter {
  if (!requireOptionalNativeModule("ExpoPrint")) {
    return {
      printToFile: async () => {
        throw new Error("expo-print is not in this build");
      },
    };
  }
  return {
    async printToFile(html) {
      // Required as `unknown` and checked, so a module of another shape fails here, not later.
      const print: unknown = require("expo-print");
      if (!isPrintModule(print)) {
        throw new Error("expo-print did not load");
      }
      const page = { html, ...A4 };
      const { uri } = await print.printToFileAsync(
        Platform.OS === "ios" ? { ...page, margins: IOS_MARGINS } : page,
      );
      return { uri };
    },
  };
}

function isPrintModule(value: unknown): value is Pick<typeof Print, "printToFileAsync"> {
  return (
    typeof value === "object" &&
    value !== null &&
    "printToFileAsync" in value &&
    typeof value.printToFileAsync === "function"
  );
}

/** Shape checks for the receipt modules, so a module of another shape fails here, not later. */
function isImagePicker(value: unknown): value is typeof ImagePicker {
  return (
    typeof value === "object" &&
    value !== null &&
    "launchCameraAsync" in value &&
    typeof value.launchCameraAsync === "function" &&
    "launchImageLibraryAsync" in value &&
    typeof value.launchImageLibraryAsync === "function" &&
    "requestCameraPermissionsAsync" in value &&
    typeof value.requestCameraPermissionsAsync === "function"
  );
}

function isDocumentPicker(value: unknown): value is typeof DocumentPicker {
  return (
    typeof value === "object" &&
    value !== null &&
    "getDocumentAsync" in value &&
    typeof value.getDocumentAsync === "function"
  );
}

function isImageManipulator(value: unknown): value is typeof ImageManipulator {
  return (
    typeof value === "object" &&
    value !== null &&
    "ImageManipulator" in value &&
    typeof value.ImageManipulator === "object" &&
    value.ImageManipulator !== null &&
    "SaveFormat" in value &&
    typeof value.SaveFormat === "object"
  );
}

/**
 * The receipt pickers and image shrinking (`receiptDevice.ts`), each required only once its native
 * module is known to be in the build: a development build from before receipts then says it cannot
 * open the file instead of failing to start. Null when it is not there.
 */
export function imagePicker(): typeof ImagePicker | null {
  if (!requireOptionalNativeModule("ExponentImagePicker")) {
    return null;
  }
  const picker: unknown = require("expo-image-picker");
  return isImagePicker(picker) ? picker : null;
}

export function documentPicker(): typeof DocumentPicker | null {
  if (!requireOptionalNativeModule("ExpoDocumentPicker")) {
    return null;
  }
  const picker: unknown = require("expo-document-picker");
  return isDocumentPicker(picker) ? picker : null;
}

export function imageManipulator(): typeof ImageManipulator | null {
  if (!requireOptionalNativeModule("ExpoImageManipulator")) {
    return null;
  }
  const manipulator: unknown = require("expo-image-manipulator");
  return isImageManipulator(manipulator) ? manipulator : null;
}
