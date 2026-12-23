/**
 * Getting a tax record's receipt ready on the phone, as web's `prepareReceiptFile`
 * (`apps/web/app/containers/tax/receipt-file.ts`) does in the browser. The rules are the
 * contract's (`RECEIPT_MIME_TYPES`, `RECEIPT_MAX_*`, `RECEIPT_JPEG_QUALITIES`, `receiptShrunkSize`,
 * `receiptJpegName`), so both apps refuse and shrink the same files; the words are web's
 * (`RECEIPT` in `@flump/copy/selfAssessment`).
 *
 * A PDF goes as it is, within `RECEIPT_MAX_PDF_BYTES`. An image is always drawn again as a JPEG,
 * the right way up, its long edge at most 2,000 px: that keeps it under `RECEIPT_MAX_IMAGE_BYTES`
 * and drops its metadata (such as where a photo was taken). The backend checks the same limits.
 *
 * The native calls (the pickers, expo-image-manipulator, the file size) are injected:
 * `receiptDevice.ts` gives the real ones, and the tests pass stand-ins.
 */
import {
  RECEIPT_JPEG_QUALITIES,
  RECEIPT_MAX_IMAGE_BYTES,
  RECEIPT_MAX_NAME_LENGTH,
  RECEIPT_MAX_PDF_BYTES,
  RECEIPT_MIME_TYPES,
  receiptJpegName,
  receiptShrunkSize,
} from "@flump/api-contract";
import type { ReceiptMimeType } from "@flump/api-contract";
import { RECEIPT } from "@flump/copy/selfAssessment";
import { HEADERS } from "@flump/product";
import type { Session } from "../auth/session";
import type { ApiClient } from "./apiClient";
import { RECEIPT_FOLDER } from "./exportData";
import type { ExportFiles, ShareSheet } from "./exportData";

/** Where a receipt comes from: the camera, the photo library or the phone's files. */
export type ReceiptSource = "camera" | "photos" | "files";

/** A file the person picked, as the picker describes it. */
export interface PickedReceipt {
  uri: string;
  /** The file's own name; null when the picker gives none (a camera photo). */
  name: string | null;
  mimeType: string | null;
  /** Bytes, when the picker says. */
  size: number | null;
  source: ReceiptSource;
}

/** A file ready to upload, in the app's cache folder. */
export interface ReadyReceipt {
  uri: string;
  name: string;
  mimeType: ReceiptMimeType;
  /**
   * The picker's own copy the file was made from, when it is another file (an image drawn again
   * as a JPEG). Both are in the cache folder and both go when the receipt is let go.
   */
  sourceUri?: string;
}

/** The file to upload, or why it cannot be (`kind` tells them apart). */
export type PreparedReceipt =
  | { kind: "ready"; file: ReadyReceipt }
  | { kind: "refused"; error: string };

/** An opened image, the right way up (its orientation tag applied). */
export interface OpenedReceiptImage {
  width: number;
  height: number;
  /** The image drawn at this size as a JPEG with no metadata, saved to the cache folder. */
  toJpeg(width: number, height: number, quality: number): Promise<{ uri: string }>;
  close(): void;
}

/** The native calls `prepareReceipt` needs. */
export interface ReceiptNative {
  /** Opens an image file for shrinking. Throws when the phone cannot read it as an image. */
  openImage(uri: string): Promise<OpenedReceiptImage>;
  /** A file's size in bytes; null when the phone cannot say. */
  sizeOf(uri: string): Promise<number | null>;
  /** Removes a file in the cache folder (a JPEG too large to send, a picked copy); never throws. */
  discard(uri: string): Promise<void>;
}

/**
 * Removes files the receipt flow made, and only inside the app's cache folder: a URI anywhere else
 * (the photo library's own file, the documents folder, a `..` out of the cache) is refused, so a
 * picker that hands back an original can never lead to its deletion. Never throws.
 */
export function createCacheDiscard(
  files: Pick<ExportFiles, "cacheDirectory" | "remove">,
): (uri: string) => Promise<void> {
  return async (uri) => {
    const root = files.cacheDirectory;
    if (!root) {
      return;
    }
    const base = root.endsWith("/") ? root : `${root}/`;
    const climbs = /(^|[/\\])(\.|%2e){2}([/\\]|$)/i.test(uri.slice(base.length));
    if (!uri.startsWith(base) || uri.length === base.length || climbs) {
      return;
    }
    try {
      await files.remove(uri);
    } catch {
      // Swept on the next launch, sign-out or deletion.
    }
  };
}

/** Lets go of a chosen receipt: the file to upload and the picker's copy it was made from. */
export async function discardReceiptFiles(
  file: Pick<ReadyReceipt, "uri" | "sourceUri">,
  discard: (uri: string) => Promise<void>,
): Promise<void> {
  await discard(file.uri);
  if (file.sourceUri && file.sourceUri !== file.uri) {
    await discard(file.sourceUri);
  }
}

/** The name a picked image goes by: its own, or "receipt.jpg" for a camera photo with none. */
const imageName = (picked: PickedReceipt) => picked.name ?? "receipt.jpg";

const isReceiptType = (type: string | null): type is ReceiptMimeType =>
  RECEIPT_MIME_TYPES.some((known) => known === type);

/**
 * Photos the phone can open but the contract does not list: iPhone photos and files are HEIC.
 * They are only ever input to the redraw (every image goes up as a JPEG), so the contract's
 * `RECEIPT_MIME_TYPES` stays as the backend's list of what is stored.
 */
const PHONE_ONLY_IMAGE_TYPES = ["image/heic", "image/heif"] as const;

/** What the file picker offers: the stored types and the phone-only photo types. */
export const RECEIPT_PICKER_TYPES: ReadonlyArray<string> = [
  ...RECEIPT_MIME_TYPES,
  ...PHONE_ONLY_IMAGE_TYPES,
];

const isPhoneOnlyImageType = (type: string | null) =>
  PHONE_ONLY_IMAGE_TYPES.some((known) => known === type);

/**
 * Gets a picked file ready to upload, refusing what web refuses, in web's words. A refused file's
 * picker copy is removed here; a ready one is removed by whoever lets go of it
 * (`discardReceiptFiles`).
 */
export async function prepareReceipt(
  picked: PickedReceipt,
  native: ReceiptNative,
): Promise<PreparedReceipt> {
  const prepared = await prepareFile(picked, native);
  if (prepared.kind === "refused") {
    await native.discard(picked.uri);
  }
  return prepared;
}

async function prepareFile(picked: PickedReceipt, native: ReceiptNative): Promise<PreparedReceipt> {
  if (!isReceiptType(picked.mimeType) && !isPhoneOnlyImageType(picked.mimeType)) {
    return { kind: "refused", error: RECEIPT.typeError };
  }
  const isPdf = picked.mimeType === "application/pdf";
  const name = isPdf ? (picked.name ?? "") : imageName(picked);
  if (name.length === 0 || name.length > RECEIPT_MAX_NAME_LENGTH) {
    return { kind: "refused", error: RECEIPT.nameError };
  }
  if (isPdf) {
    const size = picked.size ?? (await native.sizeOf(picked.uri));
    // A PDF whose size the phone cannot read is sent: the backend checks the same limit.
    return size === null || size <= RECEIPT_MAX_PDF_BYTES
      ? { kind: "ready", file: { uri: picked.uri, name, mimeType: "application/pdf" } }
      : { kind: "refused", error: RECEIPT.pdfSizeError };
  }

  let image: OpenedReceiptImage;
  try {
    image = await native.openImage(picked.uri);
  } catch {
    return { kind: "refused", error: RECEIPT.imageReadError };
  }
  try {
    const size = receiptShrunkSize(image.width, image.height);
    for (const quality of RECEIPT_JPEG_QUALITIES) {
      const jpeg = await image.toJpeg(size.width, size.height, quality);
      const bytes = await native.sizeOf(jpeg.uri);
      // A size the phone cannot read is sent: the backend checks the same limit.
      if (bytes === null || bytes <= RECEIPT_MAX_IMAGE_BYTES) {
        return {
          kind: "ready",
          file: {
            uri: jpeg.uri,
            name: receiptJpegName(name),
            mimeType: "image/jpeg",
            sourceUri: picked.uri,
          },
        };
      }
      await native.discard(jpeg.uri);
    }
    return { kind: "refused", error: RECEIPT.imageSizeError };
  } catch {
    return { kind: "refused", error: RECEIPT.imageReadError };
  } finally {
    image.close();
  }
}

/** A receipt of up to 4 MB on a slow connection takes longer than a JSON write (web's 30 s). */
export const RECEIPT_UPLOAD_TIMEOUT_MS = 30_000;

/** What a pick gave: a file, nothing (the person cancelled), or a refusal in the app's words. */
export type PickResult =
  | { kind: "picked"; file: PickedReceipt }
  | { kind: "cancelled" }
  | { kind: "refused"; error: string };

/** Opens the camera, the photo library or the file picker. */
export type ReceiptPicker = (source: ReceiptSource) => Promise<PickResult>;

// ---------------------------------------------------------------------------
// Viewing a stored receipt
// ---------------------------------------------------------------------------

/** The file calls a receipt download needs (the export's, `deviceFiles.ts` gives the real ones). */
type ReceiptDownloadFiles = Pick<
  ExportFiles,
  "cacheDirectory" | "makeDirectory" | "download" | "remove"
>;

export interface ReceiptDownloadDeps {
  apiBaseUrl: string;
  session: Pick<Session, "getAccessToken" | "refresh">;
  files: ReceiptDownloadFiles;
  /** `HEADERS.client`, as the API client sends it. */
  clientHeader?: string;
}

/**
 * `ready`: the file is at `uri`. `ended`: the session ended (the refresh failed for good, or a
 * sign-out came while it downloaded). `failed`: anything else, a lost connection included.
 */
export type ReceiptDownload =
  | { kind: "ready"; uri: string }
  | { kind: "ended" }
  | { kind: "failed" };

/**
 * The extension iOS prefers for each type: "jpeg", not "jpg". With any other, expo-sharing hands the
 * share sheet a second copy of the file, kept in `expo-sharing-tmp` after the first is removed.
 */
const RECEIPT_EXTENSION: Record<ReceiptMimeType, string> = {
  "image/png": "png",
  "image/jpeg": "jpeg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

let receiptDownloads = 0;

/** What the save does with the receipt: keep the stored one, remove it, or send a new file. */
export type ReceiptChange =
  | { kind: "keep" }
  | { kind: "clear" }
  | { kind: "upload"; file: ReadyReceipt };

/** A Self Assessment record's receipt: `PUT` sends one, `GET` answers with its bytes. */
export const taxReceiptPath = (id: string) => `/tax-records/${encodeURIComponent(id)}/receipt`;

/** The same for a payment in the Business area. */
export const businessReceiptPath = (id: string) =>
  `/business/payments/${encodeURIComponent(id)}/receipt`;

/**
 * `GET /v1` + a receipt's path straight to a file with the bearer token, as the data export
 * downloads (`exportData.ts`): `@flump/api-client` reads JSON only. On a 401 the session's one
 * shared refresh runs and the download is tried once more.
 */
export function createReceiptDownload(deps: ReceiptDownloadDeps) {
  const { files } = deps;
  const base = deps.apiBaseUrl.replace(/\/+$/, "");

  async function removeQuietly(uri: string) {
    try {
      await files.remove(uri);
    } catch {
      // Swept on the next launch, sign-out or deletion.
    }
  }

  async function attempt(url: string, to: string, token: string) {
    const headers = {
      Authorization: `Bearer ${token}`,
      // Never kept by the phone's HTTP cache (E12 S7); the server sends no-store as well.
      "Cache-Control": "no-store",
      ...(deps.clientHeader && { [HEADERS.client]: deps.clientHeader }),
    };
    try {
      return (await files.download(url, to, headers)).status;
    } catch {
      await removeQuietly(to);
      return null;
    }
  }

  const download = async (path: string, mimeType: string | null): Promise<ReceiptDownload> => {
    const folder = files.cacheDirectory ? `${files.cacheDirectory}${RECEIPT_FOLDER}/` : null;
    const token = deps.session.getAccessToken();
    if (!folder || !token) {
      return { kind: "failed" };
    }
    try {
      await files.makeDirectory(folder);
    } catch {
      return { kind: "failed" };
    }
    receiptDownloads += 1;
    const extension = isReceiptType(mimeType) ? RECEIPT_EXTENSION[mimeType] : "bin";
    const to = `${folder}receipt-${receiptDownloads}.${extension}`;
    const url = `${base}/v1${path}`;

    let used = token;
    let status = await attempt(url, to, token);
    if (status === 401) {
      await removeQuietly(to);
      const refreshed = await deps.session.refresh();
      if (refreshed === "ended") {
        return { kind: "ended" };
      }
      const fresh = deps.session.getAccessToken();
      if (refreshed !== "refreshed" || !fresh) {
        return { kind: "failed" };
      }
      used = fresh;
      status = await attempt(url, to, fresh);
    }
    if (status === null || status < 200 || status > 299) {
      await removeQuietly(to);
      return { kind: "failed" };
    }
    // Signed out, or the session ended, while the file came in: it is not shown after all.
    const now = deps.session.getAccessToken();
    if (now !== used) {
      await removeQuietly(to);
      return now === null ? { kind: "ended" } : { kind: "failed" };
    }
    return { kind: "ready", uri: to };
  };

  /** Removes a viewed receipt's file; only a file inside the receipts folder, and never throws. */
  const discard = async (uri: string): Promise<void> => {
    if (files.cacheDirectory && uri.startsWith(`${files.cacheDirectory}${RECEIPT_FOLDER}/`)) {
      await removeQuietly(uri);
    }
  };

  return { download, discard };
}

/** The share sheet's file type for a receipt, so "Open" offers the apps that read it. */
const RECEIPT_SHARE_TYPE: Record<ReceiptMimeType, { mimeType: string; UTI: string }> = {
  "image/png": { mimeType: "image/png", UTI: "public.png" },
  "image/jpeg": { mimeType: "image/jpeg", UTI: "public.jpeg" },
  "image/webp": { mimeType: "image/webp", UTI: "org.webmproject.webp" },
  "application/pdf": { mimeType: "application/pdf", UTI: "com.adobe.pdf" },
};

/** Hands a viewed receipt to the share sheet ("Open"): `shared` once the sheet closes. */
export async function shareReceipt(
  share: ShareSheet,
  uri: string,
  mimeType: string | null,
): Promise<"shared" | "failed"> {
  if (!isReceiptType(mimeType)) {
    return "failed";
  }
  try {
    if (!(await share.isAvailable())) {
      return "failed";
    }
    await share.share(uri, RECEIPT_SHARE_TYPE[mimeType]);
    return "shared";
  } catch {
    return "failed";
  }
}

/**
 * Everything a receipt needs from the phone, handed to screens through `ApiProvider`
 * (`useReceiptDevice`): `authDeps.ts` builds the real one (`createReceiptDevice`), tests a stand-in.
 */
export interface ReceiptDevice {
  /** The API client for the upload, with web's 30 second timeout for a file of up to 4 MB. */
  uploadApi: ApiClient;
  /** A picked or shrunk file's bytes, to send. */
  bytesOf(uri: string): Promise<Blob>;
  pick: ReceiptPicker;
  prepare(picked: PickedReceipt): Promise<PreparedReceipt>;
  /** Downloads the stored receipt at a path to the cache folder's `receipts` folder. */
  download(path: string, mimeType: string | null): Promise<ReceiptDownload>;
  /** Removes a downloaded receipt (the viewer closed). */
  discard(uri: string): Promise<void>;
  /** Removes a chosen receipt's file and the picker's copy it came from (never outside the cache). */
  discardChosen(file: Pick<ReadyReceipt, "uri" | "sourceUri">): Promise<void>;
  /** "Open": hands a downloaded receipt to the share sheet. */
  open(uri: string, mimeType: string | null): Promise<"shared" | "failed">;
}
