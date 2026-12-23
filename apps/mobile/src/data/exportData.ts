/**
 * "Download your data" (E12 S9, plan 9.10; decided by the coordinator on 27 November 2026): the JSON
 * export, `GET /v1/user-profile/export`, or the spreadsheet, `.../export/csv`, handed to the system share sheet. `@flump/api-client`
 * parses JSON only and the file can be large, so it is downloaded straight to a file with the
 * bearer token; on a 401 the session's one shared refresh runs and the download is tried once more.
 *
 * Where the file lives: an `exports` folder in the app's cache folder (left out of backups), never
 * shared storage. It is deleted when the share sheet closes, whether or not it was shared, and the
 * whole folder is swept on launch, sign-out, deletion and data reset (`sweepExports`), with
 * expo-print's `Print` folder, the receipt folders and the copies iOS makes of receipts. The files
 * and the share sheet are injected (`deviceFiles.ts` gives the real ones), so every path is tested
 * on Node.
 */
import type { Session } from "../auth/session";
import { ACCOUNT_DELETED_CODE } from "./account";
import { sweepPickerInbox } from "./pickerInbox";

export const EXPORT_FOLDER = "exports";
/**
 * Where expo-print writes its PDF (`<cache>/Print/<uuid>.pdf` on iOS and Android, S23 follow-ups
 * ruling 3): nothing else in the app writes there, so it is swept with `exports`.
 */
export const PRINT_FOLDER = "Print";
/**
 * Where a viewed tax receipt is kept while its viewer is open (`receiptFiles.ts`): never the
 * documents folder. The file goes when the viewer closes; the folder is swept with `exports`.
 */
export const RECEIPT_FOLDER = "receipts";
/**
 * Where the pickers and expo-image-manipulator keep a receipt's files in the cache folder: the
 * picked copy (`ImagePicker`, `DocumentPicker`) and the image drawn again as a JPEG
 * (`ImageManipulator`). Each is let go when its receipt is, and the folders are swept as a net.
 * Nothing else in the app uses these modules.
 */
const RECEIPT_PICKER_FOLDERS = ["ImagePicker", "DocumentPicker", "ImageManipulator"] as const;

/**
 * Where expo-sharing on iOS stages a file whose extension is not the one iOS prefers for its type
 * (`SharingModule.swift`). It hard-links the file, so the contents outlive the original. Receipts
 * are named so it never does (`RECEIPT_EXTENSION`); the folder is swept as a net.
 */
const SHARE_STAGING_FOLDER = "expo-sharing-tmp";

/** The server's name for the file (`exportFileName` in the backend), checked before it is used. */
const SERVER_FILE_NAME = /filename="(flump-export-\d{4}-\d{2}-\d{2}\.(?:json|csv))"/i;

/** The whole export as one JSON document, or as a CSV spreadsheet. */
export type ExportFormat = "json" | "csv";

const EXPORT_FILES = {
  json: { path: "", type: { mimeType: "application/json", UTI: "public.json" } },
  csv: {
    path: "/csv",
    type: { mimeType: "text/csv", UTI: "public.comma-separated-values-text" },
  },
} as const satisfies Record<
  ExportFormat,
  { path: string; type: { mimeType: string; UTI: string } }
>;

/** The few file calls the export needs, on URIs in the cache folder. */
export interface ExportFiles {
  /** The app's cache folder, ending in "/"; null only off a phone. */
  cacheDirectory: string | null;
  /** Creates the folder and any parents; fine when it exists. */
  makeDirectory(uri: string): Promise<void>;
  /** Writes the response body to `to` whatever the status; rejects only when nothing came back. */
  download(
    url: string,
    to: string,
    headers: Record<string, string>,
  ): Promise<{ status: number; headers: Record<string, string> }>;
  /** Reads a small file as text (an error body). */
  readText(uri: string): Promise<string>;
  move(from: string, to: string): Promise<void>;
  /** Names in a folder; rejects when there is no such folder. */
  list(uri: string): Promise<Array<string>>;
  /** Removes a file or a folder with everything in it; fine when it is not there. */
  remove(uri: string): Promise<void>;
}

export interface ShareSheet {
  isAvailable(): Promise<boolean>;
  /** Resolves when the sheet closes, shared or not. */
  share(uri: string, options: { mimeType: string; UTI: string }): Promise<void>;
}

/**
 * `shared`: the sheet opened and closed (the phone does not say whether the file was sent).
 * `rateLimited`: 429. `accountDeleted`: 410 `account_deleted`, the account is erased. `ended`: the
 * refresh ended the session, or it ended (a sign-out) while the file downloaded; the session has
 * already moved on. `failed`: anything else, a lost connection and a 410 with another code included.
 */
export type ExportOutcome = "shared" | "rateLimited" | "accountDeleted" | "ended" | "failed";

export interface ExportDataDeps {
  apiBaseUrl: string;
  session: Pick<Session, "getAccessToken" | "refresh">;
  files: ExportFiles;
  share: ShareSheet;
  /** `X-Flump-Client`, as the API client sends it. */
  clientHeader?: string;
}

function headerValue(headers: Record<string, string>, name: string): string {
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted) {
      return value;
    }
  }
  return "";
}

/** The file name the share sheet shows: the server's, or a plain one if it sent anything else. */
function exportFileName(headers: Record<string, string>, format: ExportFormat): string {
  return (
    SERVER_FILE_NAME.exec(headerValue(headers, "Content-Disposition"))?.[1] ??
    `flump-export.${format}`
  );
}

function exportFolder(files: Pick<ExportFiles, "cacheDirectory">): string | null {
  return files.cacheDirectory ? `${files.cacheDirectory}${EXPORT_FOLDER}/` : null;
}

/**
 * Deletes every export file left in the cache folder: the `exports` folder, expo-print's `Print`
 * folder (an invoice PDF left by a crash), the `receipts` folder (a viewed receipt) and the pickers'
 * and image manipulator's folders (a receipt picked or made smaller). Also iOS's own copies: files
 * staged for the share sheet, and files picked from Files (`sweepPickerInbox`). Never throws.
 */
export async function sweepExports(
  files: Pick<ExportFiles, "cacheDirectory" | "list" | "remove">,
): Promise<void> {
  const folder = exportFolder(files);
  if (!folder) {
    return;
  }
  for (const target of [
    folder,
    `${files.cacheDirectory}${PRINT_FOLDER}/`,
    `${files.cacheDirectory}${RECEIPT_FOLDER}/`,
    ...RECEIPT_PICKER_FOLDERS.map((name) => `${files.cacheDirectory}${name}/`),
    `${files.cacheDirectory}${SHARE_STAGING_FOLDER}/`,
  ]) {
    try {
      await files.remove(target);
    } catch {
      // Tried again on the next launch.
    }
  }
  await sweepPickerInbox(files);
}

let downloads = 0;

export function createExportData(
  deps: ExportDataDeps,
): (format?: ExportFormat) => Promise<ExportOutcome> {
  const { files } = deps;
  const baseUrl = `${deps.apiBaseUrl.replace(/\/+$/, "")}/v1/user-profile/export`;

  async function removeQuietly(uri: string) {
    try {
      await files.remove(uri);
    } catch {
      // Swept on the next launch, sign-out or deletion.
    }
  }

  /** Whether an error body names the erased account, as the API client reads `code`. */
  async function namesAccountDeleted(uri: string): Promise<boolean> {
    try {
      const body: unknown = JSON.parse(await files.readText(uri));
      return (
        typeof body === "object" &&
        body !== null &&
        "code" in body &&
        body.code === ACCOUNT_DELETED_CODE
      );
    } catch {
      return false;
    }
  }

  /** One download to a temporary name. Null when nothing came back (no network). */
  async function attempt(folder: string, token: string, format: ExportFormat) {
    downloads += 1;
    const to = `${folder}download-${downloads}.${format}`;
    // Never kept by the phone's HTTP cache (E12 S7); the server sends no-store as well.
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      "Cache-Control": "no-store",
    };
    if (deps.clientHeader) {
      headers["X-Flump-Client"] = deps.clientHeader;
    }
    try {
      const answer = await files.download(`${baseUrl}${EXPORT_FILES[format].path}`, to, headers);
      return { to, ...answer };
    } catch {
      await removeQuietly(to);
      return null;
    }
  }

  return async (format = "json") => {
    const folder = exportFolder(files);
    const token = deps.session.getAccessToken();
    if (!folder || !token) {
      return "failed";
    }
    try {
      await files.makeDirectory(folder);
    } catch {
      return "failed";
    }

    let used = token;
    let answer = await attempt(folder, token, format);
    if (answer?.status === 401) {
      await removeQuietly(answer.to);
      const refreshed = await deps.session.refresh();
      if (refreshed === "ended") {
        return "ended";
      }
      const fresh = deps.session.getAccessToken();
      if (refreshed !== "refreshed" || !fresh) {
        return "failed";
      }
      used = fresh;
      answer = await attempt(folder, fresh, format);
    }
    if (!answer) {
      return "failed";
    }
    if (answer.status < 200 || answer.status > 299) {
      const deleted = answer.status === 410 && (await namesAccountDeleted(answer.to));
      await removeQuietly(answer.to);
      if (answer.status === 429) {
        return "rateLimited";
      }
      if (deleted) {
        return "accountDeleted";
      }
      return "failed";
    }
    // Signed out, or the session ended, while the file came in: it is not shared after all. A token
    // refreshed by another request meanwhile also stops it (failed, try again): rare, and safe.
    const now = deps.session.getAccessToken();
    if (now !== used) {
      await removeQuietly(answer.to);
      return now === null ? "ended" : "failed";
    }

    const shared = `${folder}${exportFileName(answer.headers, format)}`;
    try {
      await removeQuietly(shared);
      await files.move(answer.to, shared);
      if (!(await deps.share.isAvailable())) {
        return "failed";
      }
      await deps.share.share(shared, EXPORT_FILES[format].type);
      return "shared";
    } catch {
      return "failed";
    } finally {
      // Whether or not it was shared, the copy on this phone goes as soon as the sheet closes.
      await removeQuietly(answer.to);
      await removeQuietly(shared);
    }
  };
}
