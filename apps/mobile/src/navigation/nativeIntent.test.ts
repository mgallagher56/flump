import { closeOpenSheets } from "../components/SheetModal/openSheets";
import { deviceSplitLink } from "../device/splitLink";
import { linkedPath, openSystemPath, redirectSystemPath } from "./nativeIntent";

jest.mock("../components/SheetModal/openSheets", () => ({
  closeOpenSheets: jest.fn(() => Promise.resolve(true)),
}));

describe("openSystemPath, what Expo Router asks", () => {
  it.each([
    ["flump://quick/addDebt", false, "/accounts/new?type=Credit%20Card", 1],
    ["flump://quick/addDebt", true, "/accounts/new?type=Credit%20Card", 0],
    ["flump://auth/callback?code=1", false, null, 0],
  ])(
    "%s (first link: %s) is %s, open sheets closed first: %i",
    async (path, initial, to, times) => {
      jest.mocked(closeOpenSheets).mockClear();
      await expect(openSystemPath({ path, initial })).resolves.toBe(to);
      expect(closeOpenSheets).toHaveBeenCalledTimes(times);
    },
  );

  it.each([
    [true, "/check-in"],
    [false, null],
  ])("waits for the sheets, and goes nowhere if a later link took over (%s)", async (go, to) => {
    const sheets = Promise.withResolvers<boolean>();
    jest.mocked(closeOpenSheets).mockReturnValueOnce(sheets.promise);
    const answered = jest.fn();
    const answer = openSystemPath({ path: "/check-in", initial: false }).then(answered);
    await Promise.resolve();
    expect(answered).not.toHaveBeenCalled();
    sheets.resolve(go);
    await answer;
    expect(answered).toHaveBeenCalledWith(to);
  });
});

describe("redirectSystemPath", () => {
  it.each([
    "flump://auth/callback?code=abc&state=xyz",
    "flump:///auth/callback?code=abc",
    "/auth/callback?code=abc",
    "auth/callback",
  ])("ignores the sign-in redirect %s while the app is open", (path) => {
    expect(redirectSystemPath({ path, initial: false })).toBeNull();
  });

  it("opens the callback route on a cold start, which goes home", () => {
    const path = "flump://auth/callback?code=abc";
    expect(redirectSystemPath({ path, initial: true })).toBe(path);
  });

  it.each(["flump://page/pension", "flump://accounts", "/more", "flump://auth/callbacks"])(
    "leaves every other link alone: %s",
    (path) => {
      expect(redirectSystemPath({ path, initial: false })).toBe(path);
    },
  );
});

/** A widget button's press while the app is open. */
const press = (key: string) =>
  redirectSystemPath({ path: `flump://quick/${key}`, initial: false }) ?? "";

describe("redirectSystemPath and the home screen widgets (F4)", () => {
  it.each([
    ["flump://quick/addAccount", "/accounts/new"],
    ["flump:///quick/checkIn/", "/check-in"],
    ["/quick/addDebt", "/accounts/new?type=Credit%20Card"],
    ["flump://quick/addPensionPot", "/accounts/new?type=Pension"],
    ["flump://quick/addSavingsAccount?x=1", "/accounts/new?type=Saving"],
    // A key from a newer build, or a made-up one.
    ["flump://quick/somethingElse", "/"],
  ])("sends %s to %s, open or not", (path, to) => {
    expect(redirectSystemPath({ path, initial: true })).toBe(to);
    expect(redirectSystemPath({ path, initial: false })).toBe(to);
  });

  it("opens Work log and Budget at their add sheets, with a fresh request each press", () => {
    expect(press("logWork")).toMatch(/^\/page\/invoicing\?log=\d+-\d+$/);
    expect(press("addExpense")).toMatch(/^\/page\/budget\?add=expense-\d+-\d+$/);
    expect(press("logWork")).not.toBe(press("logWork"));
  });
});

describe("redirectSystemPath and the signed-out calculators (E12 S17)", () => {
  it.each([
    ["flump://tools", "/page/tools"],
    ["flump:///tools/", "/page/tools"],
    ["/tools", "/page/tools"],
    ["tools?from=x", "/page/tools"],
    [
      "flump://tools/uk-pay-rise-take-home-calculator",
      "/calculators/uk-pay-rise-take-home-calculator",
    ],
    ["/tools/nope", "/calculators/nope"],
  ])("sends the system link %s to the signed-in route %s, behind sign-in", (path, to) => {
    expect(redirectSystemPath({ path, initial: true })).toBe(to);
    expect(redirectSystemPath({ path, initial: false })).toBe(to);
  });

  it.each(["flump://toolshed", "flump://tools/a/b", "flump://page/tools"])(
    "leaves %s alone",
    (path) => {
      expect(redirectSystemPath({ path, initial: true })).toBe(path);
    },
  );
});

describe("redirectSystemPath and the money guides", () => {
  it.each(["flump://learn", "flump:///learn/", "/learn", "learn?from=x"])(
    "sends web's guides list %s to the app's Money guides",
    (path) => {
      expect(redirectSystemPath({ path, initial: true })).toBe("/page/learn");
      expect(redirectSystemPath({ path, initial: false })).toBe("/page/learn");
    },
  );

  it.each(["flump://learn/help", "/learn/help/", "learn/help?from=x"])(
    "sends web's help page %s to the app's own",
    (path) => {
      expect(redirectSystemPath({ path, initial: true })).toBe("/page/moneyHelp");
    },
  );

  it.each([
    "flump://learn/help-with-living-costs",
    "flump://learn/reading-your-payslip",
    "flump://learning",
    "flump://page/learn",
  ])("leaves %s alone", (path) => {
    expect(redirectSystemPath({ path, initial: true })).toBe(path);
  });
});

describe("linkedPath, for a link pressed while the app is locked (F4)", () => {
  it.each([
    ["flump://quick/addDebt", "/accounts/new?type=Credit%20Card"],
    ["flump://settings/phone", "/settings/phone"],
    ["flump://auth/callback?code=1", null],
    ["exp+flump://expo-development-client/?url=x", null],
    ["https://example.invalid/accounts/new", null],
  ])("%s is %s", (url, path) => expect(linkedPath(url)).toBe(path));
});

describe("a Group expenses share link", () => {
  const TOKEN = `${"a1B2c3D4e5".repeat(4)}x_-`;
  const WEB = "https://app.flump.test";
  const env = { ...process.env };
  beforeEach(() => {
    process.env.EXPO_PUBLIC_MARKETING_URL = "https://flump.test";
    process.env.EXPO_PUBLIC_WEB_APP_URL = WEB;
  });
  afterEach(async () => {
    process.env = { ...env };
    await deviceSplitLink().clear();
  });

  it.each([
    `${WEB}/split/${TOKEN}`,
    `${WEB}/split/${TOKEN}/`,
    `${WEB}/split/${TOKEN}?fbclid=1`,
    `flump://split/${TOKEN}`,
    `flump:///split/${TOKEN}`,
    `FLUMP://split/${TOKEN}`,
    `https://APP.Flump.Test/split/${TOKEN}`,
    `${WEB}//split/${TOKEN}`,
    `${WEB}/Split/${TOKEN}`,
    `flump://SPLIT/${TOKEN}`,
    `flump:////split/${TOKEN}`,
    `flump:split/${TOKEN}`,
    `flump://%73plit/${TOKEN}`,
    `flump://./split/${TOKEN}`,
  ])("opens /split and keeps the secret apart: %s", async (path) => {
    await expect(openSystemPath({ path, initial: true })).resolves.toBe("/split");
    expect(deviceSplitLink().getState().link?.token).toBe(TOKEN);
    // The page a lock waits to open is the same one, and says nothing more.
    expect(linkedPath(path)).toBe("/split");
  });

  it("one that no link could have says it does not work, in place of the one held", async () => {
    deviceSplitLink().open(TOKEN);
    await expect(openSystemPath({ path: `${WEB}/split/abc`, initial: false })).resolves.toBe(
      "/split",
    );
    expect(deviceSplitLink().getState()).toEqual({ link: null, gone: true });
  });

  it.each([`${WEB}/split`, `${WEB}/split/join?me=1`, "flump://split"])(
    "with no secret, opens the link held: %s",
    async (path) => {
      deviceSplitLink().open(TOKEN);
      await expect(openSystemPath({ path, initial: false })).resolves.toBe("/split");
      expect(deviceSplitLink().getState().link?.token).toBe(TOKEN);
    },
  );

  it.each([
    `${WEB}/splits/${TOKEN}`,
    "flump://split-costs/abc",
    "flump://calculators/split",
    "flump://page/100%-split",
  ])("leaves any other address alone: %s", async (path) => {
    await expect(openSystemPath({ path, initial: true })).resolves.toBe(path);
    expect(deviceSplitLink().getState().link).toBeNull();
  });

  it.each([
    `https://app.flump.test.evil.example/split/${TOKEN}`,
    `https://evil.example/split/${TOKEN}`,
    `https://evil.example/Split/${TOKEN}`,
    `https://evil.example/a/split/${TOKEN}`,
  ])("another website's opens no group, and its secret goes in no route: %s", async (path) => {
    await expect(openSystemPath({ path, initial: true })).resolves.toBe("/split");
    expect(deviceSplitLink().getState().link).toBeNull();
  });

  it("no other website's address is a page to open after the lock", () => {
    expect(linkedPath(`https://evil.example/split/${TOKEN}`)).toBeNull();
  });
});
