import { describe, expect, it } from "vite-plus/test";
import { exampleReturnPath, isClosedInExample, opensInExample } from "./examplePaths";

const ACCOUNT = "/app/accounts/e0000000-0000-4000-8000-020000000001";

describe("the pages an example opens", () => {
  it.each([
    "/",
    "/app",
    "/app/",
    "/app/budget",
    "/app/budget/",
    "/app/accounts/history",
    ACCOUNT,
    "/app/connect-ai",
    "/tools",
    "/learn/a-guide",
    "/example/not-saved",
    "/api/accounts",
    "/app/public-areas",
  ])("opens %s", (path) => {
    expect(opensInExample(path)).toBe(true);
    expect(isClosedInExample(path)).toBe(false);
  });

  it.each([
    "/app/settings",
    "/app/profile",
    "/app/onboarding",
    "/app/imports",
    "/app/budgets",
    "/app/accounts/your-year",
    "/app/accounts/1b4e28ba-2fa1-41d2-883f-0016d3cca427",
    `${ACCOUNT}/edit`,
    "/app//budget",
  ])("closes %s", (path) => {
    expect(opensInExample(path)).toBe(false);
    expect(isClosedInExample(path)).toBe(true);
  });

  it.each(["/login", "/signup", "/sign-in", "/household/join", "/toolshed", "/api", "/example"])(
    "leaves %s to answer as it does for anybody signed out",
    (path) => {
      expect(opensInExample(path)).toBe(false);
      expect(isClosedInExample(path)).toBe(false);
    },
  );
});

describe("exampleReturnPath", () => {
  it("goes back to the page they were on, with its choices", () => {
    expect(exampleReturnPath("/app/budget?month=2026-12")).toBe("/app/budget?month=2026-12");
    expect(exampleReturnPath("/app/accounts/history")).toBe("/app/accounts/history");
  });

  it("goes to Accounts from one account, which the next example does not have", () => {
    expect(exampleReturnPath(`${ACCOUNT}?tab=goal`)).toBe("/app/accounts");
    expect(exampleReturnPath(`${ACCOUNT}/`)).toBe("/app/accounts");
  });

  it.each([
    null,
    "",
    "https://elsewhere.test/app/budget",
    "//elsewhere.test/app/budget",
    String.raw`/\elsewhere.test/app/budget`,
    "javascript:alert(1)",
    "/app/settings",
    "/api/accounts",
    "/app/public-areas",
    "/signup",
  ])("goes Home from %s", (value) => {
    expect(exampleReturnPath(value)).toBe("/");
  });
});
