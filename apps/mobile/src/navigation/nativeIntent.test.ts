import { redirectSystemPath } from "./nativeIntent";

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

  it.each(["flump://learn/reading-your-payslip", "flump://learning", "flump://page/learn"])(
    "leaves %s alone",
    (path) => {
      expect(redirectSystemPath({ path, initial: true })).toBe(path);
    },
  );
});
