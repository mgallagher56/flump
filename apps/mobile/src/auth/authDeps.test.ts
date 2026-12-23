import type { AuthConfig } from "../config";
import { deviceSplitLink } from "../device/splitLink";
import { SPLIT_LINK_KEY, WIDGET_CHOICES_KEY } from "../device/storageKeys";
import { createAppSession } from "./authDeps";
import { REFRESH_TOKEN_KEY } from "./tokenStore";

/**
 * The real session builder with a widget in the build (F4): the wipe reaches it, which no test of
 * the session or of the widget alone can show.
 */
const mockClear = jest.fn(async () => {});
const mockShow = jest.fn<undefined, [widget: string, view: unknown]>();
jest.mock("../widgets/homeWidgets", () => ({
  isQuickAddModule: () => true,
  createHomeWidgets: () => ({ showQuickActions: jest.fn(), clear: mockClear }),
  isFigureWidgetsModule: () => true,
  showFigureView: () => mockShow,
}));
jest.mock("../widgets/figureWidgetsApple", () => ({ figureWidgets: {} }));
jest.mock("../widgets/quickAddApple", () => ({ quickAddWidget: {} }));
jest.mock("expo", () => ({
  ...jest.requireActual<object>("expo"),
  requireOptionalNativeModule: () => ({}),
}));

const mockSaved = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItem: (key: string) => mockSaved.get(key) ?? null,
  getItemAsync: async (key: string) => mockSaved.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockSaved.set(key, value),
  deleteItemAsync: async (key: string) => void mockSaved.delete(key),
}));
jest.mock("../data/account", () => ({
  createAccountCheck: () => async () => "terms-not-accepted",
}));

const SWITCH = "EXPO_PUBLIC_HOME_WIDGETS";
const before = process.env[SWITCH];
afterEach(() => {
  jest.restoreAllMocks();
  mockShow.mockClear();
  mockSaved.clear();
  if (before === undefined) {
    delete process.env[SWITCH];
  } else {
    process.env[SWITCH] = before;
  }
});

const auth: AuthConfig = {
  clientId: "client_test",
  redirectUri: "flump://auth/callback",
  authBaseUrl: "https://workos.test.invalid",
};
const build = () => createAppSession({ api: { apiBaseUrl: "https://api.test.invalid" }, auth });

it("a launch with nobody signed in clears a widget left by an earlier run", async () => {
  process.env[SWITCH] = "on";
  const { session, homeWidgets } = build();
  expect(homeWidgets).toBeDefined();
  await session.restore();
  expect(session.getState().status).toBe("signedOut");
  expect(mockClear).toHaveBeenCalledTimes(1);
  // The four figure widgets too, each back to "Off".
  expect(new Set(mockShow.mock.calls.map(([widget]) => widget)).size).toBe(4);
  for (const [, view] of mockShow.mock.calls) {
    expect(view).toMatchObject({ value: "Off", personal: false });
  }
});

it("new terms to accept take the figures off, though nothing has read Hide amounts", async () => {
  process.env[SWITCH] = "on";
  mockSaved.set(REFRESH_TOKEN_KEY, "saved-token");
  mockSaved.set(WIDGET_CHOICES_KEY, JSON.stringify({ figures: true, goalName: true }));
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ access_token: "access", refresh_token: "next-token" }),
    );
  const { session, hideAmounts } = build();
  await session.restore();
  expect(session.getState().status).toBe("termsRequired");
  expect(hideAmounts?.getPhase()).toBe("checking");
  expect(mockShow).toHaveBeenCalledTimes(4);
  for (const [, view] of mockShow.mock.calls) {
    expect(view).toMatchObject({ value: "Hidden", personal: false });
  }
  // The choices stay for when the terms are accepted.
  expect(mockSaved.has(WIDGET_CHOICES_KEY)).toBe(true);
});

it("a shared group's link outlives only a session found to be over at launch, never signing out", async () => {
  mockSaved.set(REFRESH_TOKEN_KEY, "spent-token");
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () => Response.json({ error: "invalid_grant" }, { status: 400 }));
  deviceSplitLink().open("a".repeat(43));
  const { session } = build();
  await session.restore();
  expect(session.getState().status).toBe("sessionEnded");
  expect(deviceSplitLink().getState().link).not.toBeNull();
  await session.signOut();
  expect(session.getState().status).toBe("signedOut");
  expect(deviceSplitLink().getState().link).toBeNull();
  expect(mockSaved.has(SPLIT_LINK_KEY)).toBe(false);
});

it("a build made without the switch has no widgets", () => {
  delete process.env[SWITCH];
  expect(build().homeWidgets).toBeUndefined();
});
