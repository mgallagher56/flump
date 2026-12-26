import type { BusinessPeriod } from "@flump/finance-engine/business-money";
import { HEADERS, PRODUCT } from "@flump/product";
import { readClaims } from "../auth/claims";
import type { Session } from "../auth/session";
import { sessionHoldsData } from "../auth/sessionMachine";
import type { AppInFront } from "../device/appInFront";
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
 * Where the pickers and expo-image-manipulator keep a receipt's or a profile picture's files in
 * the cache folder: the picked copy (`ImagePicker`, `DocumentPicker`) and the image drawn again as
 * a JPEG (`ImageManipulator`). The folders are swept as a net.
 */
const RECEIPT_PICKER_FOLDERS = ["ImagePicker", "DocumentPicker", "ImageManipulator"] as const;

/**
 * Where expo-sharing on iOS stages a file whose extension is not the one iOS prefers for its type
 * (`SharingModule.swift`). It hard-links the file, so the contents outlive the original. Receipts
 * are named so it never does (`RECEIPT_EXTENSION`); the folder is swept as a net.
 */
const SHARE_STAGING_FOLDER = "expo-sharing-tmp";

interface ServerFile {
  path: string;
  extension: string;
  /** The server's name for it in `Content-Disposition`, checked before it is used. */
  serverName: RegExp;
  nameStart: string;
  type: { mimeType: string; UTI: string };
}

/** The server's name for the export (`exportFileName` in the backend). */
const EXPORT_NAME = /filename="([a-z0-9-]+-export-\d{4}-\d{2}-\d{2}\.(?:json|csv))"/i;
const YEAR_PACK_NAME = /filename="(business-year-pack-\d{4}-\d{2}-\d{2}\.zip)"/i;

/** The whole export as one JSON document, or as a CSV spreadsheet. */
export type ExportFormat = "json" | "csv";

const EXPORT_FILES = {
  json: { path: "", type: { mimeType: "application/json", UTI: "public.json" } },
  csv: {
    path: "/csv",
    type: { mimeType: "text/csv", UTI: "public.comma-separated-values-text" },
  },
} as const satisfies Record<ExportFormat, Pick<ServerFile, "path" | "type">>;

const exportFile = (format: ExportFormat): ServerFile => ({
  path: `/user-profile/export${EXPORT_FILES[format].path}`,
  extension: format,
  serverName: EXPORT_NAME,
  nameStart: `${PRODUCT.fileSlug}-export`,
  type: EXPORT_FILES[format].type,
});

const yearPackFile = ({ from, to }: BusinessPeriod): ServerFile => ({
  path: `/business/year-pack?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  extension: "zip",
  serverName: YEAR_PACK_NAME,
  nameStart: "business-year-pack",
  type: { mimeType: "application/zip", UTI: "public.zip-archive" },
});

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
  session: Pick<Session, "getAccessToken" | "getState" | "refresh">;
  files: ExportFiles;
  share: ShareSheet;
  inFront: AppInFront;
  /** `HEADERS.client`, as the API client sends it. */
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
function sharedFileName(headers: Record<string, string>, file: ServerFile): string {
  const sent = file.serverName.exec(headerValue(headers, "Content-Disposition"))?.[1];
  return sent?.startsWith(`${file.nameStart}-`) ? sent : `${file.nameStart}.${file.extension}`;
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

function sameSignIn(a: string, b: string): boolean {
  const session = readClaims(a)?.sid;
  return a === b || (typeof session === "string" && session === readClaims(b)?.sid);
}

let downloads = 0;

type Download = { to: string } & Awaited<ReturnType<ExportFiles["download"]>>;

let lastSheet: Promise<unknown> = Promise.resolve();

function oneSheetAtATime(share: () => Promise<ExportOutcome>): Promise<ExportOutcome> {
  const next = lastSheet.then(share);
  lastSheet = next.catch(() => undefined);
  return next;
}

const MOST_ATTEMPTS_AFTER_LEAVING_APP = 3;

/** "Download your data": the whole export, or the spreadsheet. */
export function createExportData(
  deps: ExportDataDeps,
): (format?: ExportFormat) => Promise<ExportOutcome> {
  const share = createFileShare(deps);
  return (format = "json") => share(exportFile(format));
}

export function createYearPack(
  deps: ExportDataDeps,
): (period: BusinessPeriod) => Promise<ExportOutcome> {
  const share = createFileShare(deps);
  return (period) => share(yearPackFile(period));
}

function createFileShare(deps: ExportDataDeps): (file: ServerFile) => Promise<ExportOutcome> {
  const { files } = deps;
  const baseUrl = `${deps.apiBaseUrl.replace(/\/+$/, "")}/v1`;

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

  async function attempt(folder: string, token: string, file: ServerFile) {
    for (let tries = 1; ; tries += 1) {
      const hasLeft = deps.inFront.watch();
      const answer = await download(folder, token, file);
      if (!hasLeft() || answer || tries === MOST_ATTEMPTS_AFTER_LEAVING_APP) {
        return answer;
      }
      await deps.inFront.wait();
      if (!isStillSignedIn(token)) {
        return null;
      }
    }
  }

  function isStillSignedIn(token: string): boolean {
    const now = deps.session.getAccessToken();
    return now !== null && sameSignIn(now, token);
  }

  function signInLost(): ExportOutcome {
    const { status } = deps.session.getState();
    return sessionHoldsData(status) || status === "termsRequired" ? "failed" : "ended";
  }

  /** One download to a temporary name. Null when nothing came back (no network). */
  async function download(folder: string, token: string, file: ServerFile) {
    downloads += 1;
    const to = `${folder}download-${downloads}.${file.extension}`;
    // Never kept by the phone's HTTP cache (E12 S7); the server sends no-store as well.
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      "Cache-Control": "no-store",
    };
    if (deps.clientHeader) {
      headers[HEADERS.client] = deps.clientHeader;
    }
    try {
      const answer = await files.download(`${baseUrl}${file.path}`, to, headers);
      return { to, ...answer };
    } catch {
      await removeQuietly(to);
      return null;
    }
  }

  async function shareFile(file: ServerFile): Promise<ExportOutcome> {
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
    let answer = await attempt(folder, token, file);
    if (answer && !isStillSignedIn(token)) {
      await removeQuietly(answer.to);
      return signInLost();
    }
    if (answer?.status === 401) {
      await removeQuietly(answer.to);
      const refreshed = await deps.session.refresh();
      if (refreshed === "ended") {
        return "ended";
      }
      const fresh = deps.session.getAccessToken();
      if (refreshed !== "refreshed" || !fresh || !sameSignIn(fresh, token)) {
        return "failed";
      }
      used = fresh;
      answer = await attempt(folder, fresh, file);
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
    const finished = answer;
    return oneSheetAtATime(() => shareDownload(finished, used, folder, file));
  }

  async function shareDownload(
    answer: Download,
    token: string,
    folder: string,
    file: ServerFile,
  ): Promise<ExportOutcome> {
    await deps.inFront.wait();
    // Signed out, or the session ended, while the file came in: it is not shared after all. A token
    // another request refreshed meanwhile is fine, as long as it is of the same sign-in.
    if (!isStillSignedIn(token)) {
      await removeQuietly(answer.to);
      return signInLost();
    }

    const shared = `${folder}${sharedFileName(answer.headers, file)}`;
    try {
      await removeQuietly(shared);
      await files.move(answer.to, shared);
      if (!(await deps.share.isAvailable())) {
        return "failed";
      }
      await deps.share.share(shared, file.type);
      return "shared";
    } catch {
      return "failed";
    } finally {
      // Whether or not it was shared, the copy on this phone goes as soon as the sheet closes.
      await removeQuietly(answer.to);
      await removeQuietly(shared);
    }
  }

  const running = new Map<string, Promise<ExportOutcome>>();

  return (file) => {
    const token = deps.session.getAccessToken();
    const key = `${token ? (readClaims(token)?.sid ?? token) : ""} ${file.path}`;
    const joined = running.get(key);
    if (joined) {
      return joined;
    }
    const outcome = shareFile(file).finally(() => running.delete(key));
    running.set(key, outcome);
    return outcome;
  };
}
