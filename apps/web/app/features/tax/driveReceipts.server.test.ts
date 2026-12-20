// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { driveReceiptsConfig } from "./driveReceipts.server";

// Sample values of the shapes Google gives, built at run time.
const CLIENT_ID = ["1234", "sample.apps.googleusercontent.com"].join("-");
const API_KEY = ["sample", "picker", "key", "0123456789"].join("-");
const PROJECT_NUMBER = "123456789012";
const ENV = {
  GOOGLE_DRIVE_CLIENT_ID: CLIENT_ID,
  GOOGLE_PICKER_API_KEY: API_KEY,
  GOOGLE_CLOUD_PROJECT_NUMBER: PROJECT_NUMBER,
};

describe("driveReceiptsConfig", () => {
  it("gives the three values, trimmed, when all are set", () => {
    expect(
      driveReceiptsConfig({
        GOOGLE_DRIVE_CLIENT_ID: ` ${CLIENT_ID} `,
        GOOGLE_PICKER_API_KEY: API_KEY,
        GOOGLE_CLOUD_PROJECT_NUMBER: PROJECT_NUMBER,
      }),
    ).toEqual({ clientId: CLIENT_ID, apiKey: API_KEY, projectNumber: PROJECT_NUMBER });
  });

  it.each(["GOOGLE_DRIVE_CLIENT_ID", "GOOGLE_PICKER_API_KEY", "GOOGLE_CLOUD_PROJECT_NUMBER"])(
    "is null when %s is unset or blank",
    (name) => {
      expect(driveReceiptsConfig({ ...ENV, [name]: undefined })).toBeNull();
      expect(driveReceiptsConfig({ ...ENV, [name]: "  " })).toBeNull();
    },
  );

  it.each([
    ["a client id that is not a Google OAuth client", { GOOGLE_DRIVE_CLIENT_ID: "client;evil" }],
    ["an API key with a space", { GOOGLE_PICKER_API_KEY: `${API_KEY} x` }],
    ["a project number with letters", { GOOGLE_CLOUD_PROJECT_NUMBER: "12ab" }],
  ])("is null for %s", (_case, override) => {
    expect(driveReceiptsConfig({ ...ENV, ...override })).toBeNull();
  });
});
