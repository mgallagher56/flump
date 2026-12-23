// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { returnPathOr } from "./signIn";

describe("returnPathOr", () => {
  it.each([
    "/app",
    "/app/budget?month=2026-12",
    "/invite",
    "/household/join",
    "/terms-acceptance",
    "/account-deleted?state=pending",
  ])("comes back to %s", (path) => {
    expect(returnPathOr(path)).toBe(path);
  });

  it.each([
    undefined,
    "",
    "https://evil.test/app",
    "//evil.test/app",
    String.raw`/\evil.test/app`,
    String.raw`\\evil.test/app`,
    "/app/../logout",
    "/app/%2e%2e/logout",
    "/application",
    "/account-deleted",
    "/invite/some-token",
    "javascript:alert(1)",
    `/app/${"x".repeat(600)}`,
  ])("goes to the app instead of %s", (path) => {
    expect(returnPathOr(path)).toBe("/app");
  });
});
