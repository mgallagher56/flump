// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { returnPathOr, signInPathFor } from "./signIn";

describe("returnPathOr", () => {
  it.each([
    "/app",
    "/app/budget?month=2026-12",
    "/household/join",
    "/view",
    "/view/join",
    "/connect-app/approve",
    "/view/0b8f7c1e-2d34-4a56-8b90-1c2d3e4f5a6b",
    "/app/view-access/give",
    "/plus/join",
    "/business/join",
    "/split",
    "/split/join?me=0b8f7c1e-2d34-4a56-8b90-1c2d3e4f5a6b",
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
    "/household/join/some-token",
    "/view/join/some-token",
    "/connect-app?external_auth_id=01SIGNIN",
    "/view/some-token",
    "/business/join/some-token",
    "/split/a-links-secret",
    "/split/join?me=someone",
    "javascript:alert(1)",
    `/app/${"x".repeat(600)}`,
  ])("goes to the app instead of %s", (path) => {
    expect(returnPathOr(path)).toBe("/app");
  });
});

describe("signInPathFor", () => {
  it("carries the way back, and why the person was signed out when a limit did it", () => {
    expect(signInPathFor("/app/budget")).toBe("/sign-in?returnTo=%2Fapp%2Fbudget");
    expect(signInPathFor("/app", "unused")).toBe("/sign-in?returnTo=%2Fapp&ended=unused");
  });
});
