import { RECEIPT_MIME_TYPES } from "@flump/api-contract";
import { RECEIPT_TYPE_ERROR, receiptSourceLimit } from "~/containers/tax/receipt-file";
import type { DriveReceiptsConfig } from "./driveReceipts";
import { isDriveFileId } from "./driveReceipts";

/*
 * Choosing a receipt from Google Drive, in the browser only (owner design "copy in from Drive").
 * Google Identity Services gives a short-lived access token for the drive.file scope only (the
 * files the person picks, nothing else in their Drive), the Picker lets them pick one file, and
 * the browser copies its bytes in. The token lives in this module's local variables for one pick
 * and is never stored, posted or sent to Flump's server.
 *
 * Both Google scripts load only when the person presses "Choose from Google Drive". The
 * Content Security Policy allows their origins only while the Drive config is set
 * (`security/csp.server.ts`).
 */

/** The only scope asked for: the files the person picks in the Picker. */
export const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";
export const PICKER_SCRIPT_URL = "https://apis.google.com/js/api.js";

export const DRIVE_LOAD_ERROR = "We could not open Google Drive. Try again, or upload a file.";
export const DRIVE_POPUP_CLOSED_ERROR =
  "The Google window closed before you gave access. Try again, or upload a file.";
export const DRIVE_POPUP_BLOCKED_ERROR =
  "We could not open the Google window. Allow pop-ups for Flump, then try again.";
export const DRIVE_PERMISSION_ERROR =
  "Flump needs your permission to open the file you choose. Try again and allow access, or upload a file.";
export const DRIVE_DOWNLOAD_ERROR =
  "We could not copy this file from Google Drive. Try again, or upload a file.";

// --- The parts of Google's browser APIs used here, typed minimally. -------------------------

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleTokenError {
  type?: string;
}

interface GoogleTokenClient {
  requestAccessToken(options?: { prompt?: string }): void;
}

/** A picked file, as the Picker's response describes it (`google.picker.DocumentObject`). */
interface GooglePickerDocument {
  id?: string;
  name?: string;
  mimeType?: string;
  /** The file's size in bytes, as Drive reports it (`google.picker.Document.SIZE_BYTES`). */
  sizeBytes?: number | string;
}

/** What the Picker's callback receives (`google.picker.ResponseObject`). */
export interface GooglePickerData {
  action?: string;
  docs?: Array<GooglePickerDocument>;
}

interface GooglePickerView {
  setMimeTypes(mimeTypes: string): GooglePickerView;
}

interface GooglePicker {
  setVisible(visible: boolean): void;
  dispose?(): void;
}

interface GooglePickerBuilder {
  addView(view: GooglePickerView): GooglePickerBuilder;
  setOAuthToken(token: string): GooglePickerBuilder;
  setDeveloperKey(key: string): GooglePickerBuilder;
  setAppId(appId: string): GooglePickerBuilder;
  setCallback(callback: (data: GooglePickerData) => void): GooglePickerBuilder;
  build(): GooglePicker;
}

export interface GoogleNamespace {
  accounts?: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (response: GoogleTokenResponse) => void;
        error_callback?: (error: GoogleTokenError) => void;
      }): GoogleTokenClient;
      hasGrantedAllScopes(response: GoogleTokenResponse, scope: string): boolean;
    };
  };
  picker?: {
    DocsView: new (viewId?: string) => GooglePickerView;
    PickerBuilder: new () => GooglePickerBuilder;
    ViewId: { DOCS: string };
    Action: { PICKED: string; CANCEL: string };
  };
}

export interface GapiNamespace {
  load(name: string, options: { callback: () => void; onerror: () => void }): void;
}

declare global {
  interface Window {
    google?: GoogleNamespace;
    gapi?: GapiNamespace;
  }
}

// --- Loading ---------------------------------------------------------------------------------

/** Adds a script once and waits for it; resolves at once when its global is already there. */
const loadScript = (src: string, ready: () => boolean): Promise<void> => {
  if (ready()) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => {
      script.remove();
      reject(new Error("script failed"));
    });
    document.head.append(script);
  });
};

/** Google Identity Services and the Picker, loaded on first use. */
const loadGoogle = async () => {
  await Promise.all([
    loadScript(GIS_SCRIPT_URL, () => Boolean(window.google?.accounts?.oauth2)),
    loadScript(PICKER_SCRIPT_URL, () => Boolean(window.gapi)),
  ]);
  if (!window.google?.picker) {
    await new Promise<void>((resolve, reject) => {
      const gapi = window.gapi;
      if (!gapi) {
        reject(new Error("gapi missing"));
        return;
      }
      gapi.load("picker", { callback: resolve, onerror: () => reject(new Error("picker")) });
    });
  }
  const google = window.google;
  if (!google?.accounts || !google.picker) {
    throw new Error("Google APIs missing");
  }
  return { oauth2: google.accounts.oauth2, picker: google.picker };
};

// --- The pick --------------------------------------------------------------------------------

/** What a press of "Choose from Google Drive" ended in. */
export type DrivePick =
  | { kind: "picked"; file: File; driveFileId: string }
  /** The person closed the Picker without choosing: nothing to say. */
  | { kind: "cancelled" }
  | { kind: "failed"; error: string };

export interface DrivePickSteps {
  /** The Picker is on screen (the record dialog steps aside so the Picker can take the focus). */
  onPickerOpen?: () => void;
  /** The Picker has gone, with or without a file. */
  onPickerClose?: () => void;
  /** A file was chosen and its bytes are being copied in. */
  onCopying?: () => void;
}

type Outcome<T> = { ok: true; value: T } | { ok: false; pick: DrivePick };

const failed = (error: string) => ({ ok: false, pick: { kind: "failed", error } }) as const;

/** Asks Google for a drive.file token through its own pop-up window. */
const requestToken = (
  oauth2: NonNullable<GoogleNamespace["accounts"]>["oauth2"],
  clientId: string,
): Promise<Outcome<string>> =>
  new Promise((resolve) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_FILE_SCOPE,
      callback: (response) => {
        const token = response.access_token;
        if (response.error || !token || !oauth2.hasGrantedAllScopes(response, DRIVE_FILE_SCOPE)) {
          resolve(failed(DRIVE_PERMISSION_ERROR));
          return;
        }
        resolve({ ok: true, value: token });
      },
      error_callback: (error) => {
        if (error.type === "popup_closed") {
          resolve(failed(DRIVE_POPUP_CLOSED_ERROR));
        } else if (error.type === "popup_failed_to_open") {
          resolve(failed(DRIVE_POPUP_BLOCKED_ERROR));
        } else {
          resolve(failed(DRIVE_LOAD_ERROR));
        }
      },
    });
    client.requestAccessToken({ prompt: "" });
  });

interface PickedDocument {
  id: string;
  name: string;
  mimeType: string;
  /** The size Drive reports, or null when it reports none that reads as a number. */
  sizeBytes: number | null;
}

/** A size header or Picker field as a whole number of bytes, or null when it is not one. */
const byteCount = (value: unknown): number | null => {
  const count = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0 ? count : null;
};

/** Shows the Picker, limited to the receipt types, and waits for one file or a cancel. */
const showPicker = (
  picker: NonNullable<GoogleNamespace["picker"]>,
  token: string,
  config: DriveReceiptsConfig,
  steps: DrivePickSteps,
): Promise<Outcome<PickedDocument>> =>
  new Promise((resolve) => {
    let shown: GooglePicker | null = null;
    const view = new picker.DocsView(picker.ViewId.DOCS).setMimeTypes(RECEIPT_MIME_TYPES.join(","));
    const done = (outcome: Outcome<PickedDocument>) => {
      shown?.dispose?.();
      steps.onPickerClose?.();
      resolve(outcome);
    };
    shown = new picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(config.apiKey)
      .setAppId(config.projectNumber)
      .setCallback((data) => {
        const { action } = data;
        if (action === picker.Action.CANCEL) {
          done({ ok: false, pick: { kind: "cancelled" } });
          return;
        }
        if (action !== picker.Action.PICKED) {
          // Loaded and other progress callbacks: the Picker is still open.
          return;
        }
        const doc = data.docs?.[0];
        const id = doc?.id;
        const name = doc?.name;
        const mimeType = doc?.mimeType;
        const sizeBytes = byteCount(doc?.sizeBytes);
        if (!isDriveFileId(id)) {
          done(failed(DRIVE_DOWNLOAD_ERROR));
          return;
        }
        done({
          ok: true,
          value: {
            id,
            name: typeof name === "string" ? name : "",
            mimeType: typeof mimeType === "string" ? mimeType : "",
            sizeBytes,
          },
        });
      })
      .build();
    steps.onPickerOpen?.();
    shown.setVisible(true);
  });

const isReceiptType = (type: string) =>
  (RECEIPT_MIME_TYPES as ReadonlyArray<string>).includes(type);

/** The response's media type without parameters, in lower case ("" when absent). */
const mediaTypeOf = (response: Response) =>
  (response.headers.get("Content-Type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";

/** A body read whole, or null when it passed `maxBytes`, where reading stopped. */
const readCapped = async (response: Response, maxBytes: number): Promise<Blob | null> => {
  if (!response.body) {
    const whole = await response.blob();
    return whole.size <= maxBytes ? whole : null;
  }
  const reader = response.body.getReader();
  const chunks: Array<Uint8Array<ArrayBuffer>> = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return new Blob(chunks);
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
};

/**
 * Copies the picked file's bytes from the Drive API into a File. A file over the most the
 * browser reads for its type (`receiptSourceLimit`) is refused by the size the Picker reports,
 * before the download, then by the response's Content-Length, then by counting the bytes as they
 * arrive, so a large file is never held in memory whole.
 */
const download = async (doc: PickedDocument, token: string): Promise<Outcome<File>> => {
  // The Picker already offers only these types; a file that says otherwise is refused unread.
  if (!isReceiptType(doc.mimeType)) {
    return failed(RECEIPT_TYPE_ERROR);
  }
  const picked = receiptSourceLimit(doc.mimeType);
  if (doc.sizeBytes !== null && doc.sizeBytes > picked.maxBytes) {
    return failed(picked.error);
  }
  let response: Response;
  try {
    response = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}?alt=media`,
      { headers: { Authorization: `Bearer ${token}` }, credentials: "omit" },
    );
  } catch {
    return failed(DRIVE_DOWNLOAD_ERROR);
  }
  if (!response.ok) {
    return failed(DRIVE_DOWNLOAD_ERROR);
  }
  const served = mediaTypeOf(response);
  const type = served === "" || served === "application/octet-stream" ? doc.mimeType : served;
  if (!isReceiptType(type)) {
    return failed(RECEIPT_TYPE_ERROR);
  }
  const limit = receiptSourceLimit(type);
  const length = byteCount(response.headers.get("Content-Length"));
  if (length !== null && length > limit.maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    return failed(limit.error);
  }
  try {
    const bytes = await readCapped(response, limit.maxBytes);
    if (!bytes) {
      return failed(limit.error);
    }
    return { ok: true, value: new File([bytes], doc.name, { type }) };
  } catch {
    return failed(DRIVE_DOWNLOAD_ERROR);
  }
};

/**
 * One press of "Choose from Google Drive": load Google's scripts, ask for a drive.file token,
 * show the Picker and copy the chosen file in. The File it gives still goes through
 * `prepareReceiptFile`, as a file from the device does.
 */
export async function chooseDriveReceipt(
  config: DriveReceiptsConfig,
  steps: DrivePickSteps = {},
): Promise<DrivePick> {
  let google: Awaited<ReturnType<typeof loadGoogle>>;
  try {
    google = await loadGoogle();
  } catch {
    return { kind: "failed", error: DRIVE_LOAD_ERROR };
  }
  let token: Outcome<string>;
  let picked: Outcome<PickedDocument>;
  try {
    token = await requestToken(google.oauth2, config.clientId);
    if (token.ok === false) {
      return token.pick;
    }
    picked = await showPicker(google.picker, token.value, config, steps);
  } catch {
    // A Google API that throws (an unexpected script version) is said as Drive not opening.
    return { kind: "failed", error: DRIVE_LOAD_ERROR };
  }
  if (picked.ok === false) {
    return picked.pick;
  }
  steps.onCopying?.();
  const file = await download(picked.value, token.value);
  if (file.ok === false) {
    return file.pick;
  }
  return { kind: "picked", file: file.value, driveFileId: picked.value.id };
}
