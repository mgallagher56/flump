import { DRIVE_FILE_ID_PATTERN } from "@flump/api-contract";
import type { RolloutFeatures } from "~/utils/rollout";

/**
 * Receipts from Google Drive (owner design "copy in from Drive"): the person picks a file in the
 * Google Picker, the browser copies its bytes in, and the receipt is saved as a device pick is,
 * with the Drive file's id kept for an "Open in Google Drive" link.
 *
 * The three values the browser needs to open the Picker. None is a secret: Google sends each to
 * the browser in the Picker's own requests. They come from the web service's environment through
 * the Self Assessment loaders (`driveReceiptsConfig` in `driveReceipts.server.ts`).
 */
export interface DriveReceiptsConfig {
  /** The OAuth client id the token client asks for access with (`GOOGLE_DRIVE_CLIENT_ID`). */
  clientId: string;
  /** The browser API key the Picker sends (`GOOGLE_PICKER_API_KEY`). */
  apiKey: string;
  /** The Google Cloud project number, the Picker's app id (`GOOGLE_CLOUD_PROJECT_NUMBER`). */
  projectNumber: string;
}

/** Whether a value has the shape of a Google Drive file id, as the API checks it. */
export const isDriveFileId = (value: string | null | undefined): value is string =>
  typeof value === "string" && DRIVE_FILE_ID_PATTERN.test(value);

/**
 * Whether the `driveReceipts` rollout flag is known to be on. Flags that could not be read (null)
 * count as off, unlike pages: the backend has no gate of its own for a Drive file id, so this area
 * ships dark until the flag is read as on. The web app's Self Assessment action refuses a posted
 * Drive file id by the same test (`taxActions.server.ts`), so the server never forwards one while
 * the flag is off.
 */
export const isDriveReceiptsOn = (features: RolloutFeatures): boolean =>
  features?.includes("driveReceipts") === true;

/**
 * The Drive config to offer "Choose from Google Drive" with, or null to leave it out. It shows only
 * while the `driveReceipts` rollout flag is known to be on (`isDriveReceiptsOn`).
 */
export function driveReceiptsFor(
  features: RolloutFeatures,
  config: DriveReceiptsConfig | null | undefined,
): DriveReceiptsConfig | null {
  if (!config || !isDriveReceiptsOn(features)) {
    return null;
  }
  return config;
}

/** The Drive page of a file, or null when the id is not a Drive file id. */
export function driveFileViewUrl(id: string | null | undefined): string | null {
  return isDriveFileId(id)
    ? `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`
    : null;
}
