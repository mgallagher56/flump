import type { DriveReceiptsConfig } from "./driveReceipts";

type Env = Record<string, string | undefined>;

// Shapes Google gives these values. A value of another shape is treated as unset, so a typo never
// reaches the browser or widens the Content Security Policy.
const CLIENT_ID = /^[\w-]+\.apps\.googleusercontent\.com$/;
const API_KEY = /^[\w-]{20,100}$/;
const PROJECT_NUMBER = /^\d{1,20}$/;

/**
 * The Google Drive Picker config from the web service's environment, or null when any of the
 * three values is unset or not of its shape. Null leaves "Choose from Google Drive" out and the
 * Content Security Policy without Google's origins (`security/middleware.server.ts`).
 */
export function driveReceiptsConfig(env: Env = process.env): DriveReceiptsConfig | null {
  const clientId = env.GOOGLE_DRIVE_CLIENT_ID?.trim() ?? "";
  const apiKey = env.GOOGLE_PICKER_API_KEY?.trim() ?? "";
  const projectNumber = env.GOOGLE_CLOUD_PROJECT_NUMBER?.trim() ?? "";
  if (!CLIENT_ID.test(clientId) || !API_KEY.test(apiKey) || !PROJECT_NUMBER.test(projectNumber)) {
    return null;
  }
  return { clientId, apiKey, projectNumber };
}
