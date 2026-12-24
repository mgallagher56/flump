import type { createAppSession } from "./authDeps";
import type { AppSession } from "./SessionProvider";
import { startApp } from "./startApp";

const CONFIG = {
  api: { apiBaseUrl: "https://api.test.invalid" },
  site: { marketingOrigin: "https://site.test.invalid", webAppOrigin: "https://app.test.invalid" },
};

const mockMissing = jest.fn((): Array<string> => []);
const mockCreate = jest.fn();
const mockConfig = jest.fn(() => CONFIG);

jest.mock("./nativeModules", () => ({ missingNativeModules: () => mockMissing() }));
jest.mock("../config", () => ({ loadSignInConfig: () => mockConfig() }));

/** Every part of `AppSession` the session builder makes: a new one must be added here to compile. */
type Part = Exclude<keyof AppSession, "marketingOrigin" | "webAppOrigin" | "apiBaseUrl">;
const PARTS: Record<Part, { part: string }> = {
  session: { part: "session" },
  signInCodes: { part: "signInCodes" },
  api: { part: "api" },
  importWriteApi: { part: "importWriteApi" },
  checkForUpdate: { part: "checkForUpdate" },
  accountData: { part: "accountData" },
  receipts: { part: "receipts" },
  pictures: { part: "pictures" },
  appLock: { part: "appLock" },
  hideAmounts: { part: "hideAmounts" },
  screenCaptureGuard: { part: "screenCaptureGuard" },
  offlineCache: { part: "offlineCache" },
  edits: { part: "edits" },
  connectivity: { part: "connectivity" },
  checkInReminder: { part: "checkInReminder" },
  dateReminders: { part: "dateReminders" },
  homeWidgets: { part: "homeWidgets" },
  widgetFigures: { part: "widgetFigures" },
};

const loadCreateAppSession = jest.fn((): typeof createAppSession => mockCreate);

beforeEach(() => {
  mockMissing.mockReturnValue([]);
  mockConfig.mockReturnValue(CONFIG);
  loadCreateAppSession.mockClear();
  mockCreate.mockReset().mockReturnValue(PARTS);
});

it("hands the app every part the session builder makes, receipts included", () => {
  expect(startApp(loadCreateAppSession)).toEqual({
    app: {
      ...PARTS,
      marketingOrigin: "https://site.test.invalid",
      webAppOrigin: "https://app.test.invalid",
      apiBaseUrl: "https://api.test.invalid",
    },
  });
  expect(mockCreate).toHaveBeenCalledWith(CONFIG);
});

it("hands on a part it has never heard of, so no list can go stale", () => {
  mockCreate.mockReturnValue({ ...PARTS, somethingNew: { part: "somethingNew" } });
  expect(startApp(loadCreateAppSession).app).toMatchObject({
    somethingNew: { part: "somethingNew" },
  });
});

it("names the native modules the build lacks, and builds nothing", () => {
  mockMissing.mockReturnValue(["ExpoCrypto"]);
  expect(startApp(loadCreateAppSession)).toEqual({
    app: null,
    problem: { kind: "unavailable", missing: ["ExpoCrypto"] },
  });
  // Loading it would throw in a build without those modules.
  expect(loadCreateAppSession).not.toHaveBeenCalled();
});

it("says the build is misconfigured when the config is refused", () => {
  mockConfig.mockImplementation(() => {
    throw new Error("missing-api-url");
  });
  expect(startApp(loadCreateAppSession)).toEqual({ app: null, problem: { kind: "misconfigured" } });
  expect(mockCreate).not.toHaveBeenCalled();
});
