import type { AuthConfig } from "../config";
import { createAppSession } from "./authDeps";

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

const SWITCH = "EXPO_PUBLIC_HOME_WIDGETS";
const before = process.env[SWITCH];
afterEach(() => {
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

it("a build made without the switch has no widgets", () => {
  delete process.env[SWITCH];
  expect(build().homeWidgets).toBeUndefined();
});
