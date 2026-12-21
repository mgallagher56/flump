import { expect, test } from "@playwright/test";
import type { Page, Response } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";

const isDataAccessRead = (response: Response) =>
  new URL(response.url()).pathname === "/api/ai-data-access" &&
  response.request().method() === "GET";

/**
 * No token can be made until at least one set of data is shared with AI (owner, 20 Dec 2026). The
 * dev user may not have shared one yet, so this turns Budget on in What AI can use and saves it, as
 * a person would; a dev user who already shares a set is left as they are.
 */
async function shareASet(page: Page, read: Promise<Response>): Promise<void> {
  const access: unknown = await (await read).json();
  const shared =
    typeof access === "object" &&
    access !== null &&
    "dataSets" in access &&
    Array.isArray(access.dataSets) &&
    access.dataSets.length > 0;
  if (shared) {
    return;
  }
  await expect(page.getByTestId("token-needs-data")).toBeVisible();
  await page.getByRole("switch", { name: /^Budget/ }).check();
  const saved = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/ai-data-access" &&
      response.request().method() === "PUT",
  );
  await page.getByTestId("ai-data-access-save").click();
  expect((await saved).status()).toBe(200);
}

/**
 * Connect AI through the same-origin `/api` proxy, and the imports list (loaded server-side),
 * for the signed-in dev user (the E2E backend runs in development, where MCP and imports access is
 * open). The allowlist itself, 200 for an allowed user and 404 for anyone else, is covered by the
 * backend authz suite (apps/backend/test/authz/authz.imports.spec.ts): the dev session has a single
 * identity.
 */
test.describe("Connect AI and imports through the /api proxy", () => {
  test.use({ storageState: AUTH_STATE });
  // In order on one worker: both card specs may save the dev user's choices from version 0, and
  // run side by side the second save would be refused as stale (409).
  test.describe.configure({ mode: "default" });

  test("the Settings Connect AI card loads its tokens", async ({ page }) => {
    const tokensResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/mcp-tokens" &&
        response.request().method() === "GET",
    );
    const accessRead = page.waitForResponse(isDataAccessRead);
    await page.goto("/app/settings?tab=connect-ai");

    expect((await tokensResponse).status()).toBe(200);
    await expect(page.getByRole("heading", { name: "What AI can use" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Connect AI", exact: true })).toBeVisible();
    await shareASet(page, accessRead);
    await expect(page.getByTestId("generate-token-trigger")).toBeVisible();
    await expect(page.getByTestId("token-creation-unavailable")).toHaveCount(0);
    await expect(page.getByTestId("mcp-token-error")).toHaveCount(0);
  });

  test("the card still loads when the browser reports no idle time", async ({ page }) => {
    // The CI flake of 26 November 2026: a busy runner gave the page no idle moment for 30 s, the
    // app waited for one to hydrate, so the card never asked for its tokens. Here the browser
    // never goes idle and only honours an idle callback's timeout, as a starved queue would.
    await page.addInitScript(() => {
      window.requestIdleCallback = (callback: IdleRequestCallback, options?: IdleRequestOptions) =>
        options?.timeout === undefined
          ? 0
          : window.setTimeout(
              () => callback({ didTimeout: true, timeRemaining: () => 0 }),
              options.timeout,
            );
    });
    const tokensResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/mcp-tokens" &&
        response.request().method() === "GET",
      { timeout: 10_000 },
    );
    const accessRead = page.waitForResponse(isDataAccessRead, { timeout: 10_000 });
    await page.goto("/app/settings?tab=connect-ai");
    expect((await tokensResponse).status()).toBe(200);
    await shareASet(page, accessRead);
    await expect(page.getByTestId("generate-token-trigger")).toBeVisible();
  });

  test("lists imports for an allowed user", async ({ page }) => {
    await page.goto("/app/imports");
    await expect(page.getByTestId("imports-list")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Imports", exact: true })).toBeVisible();
  });
});
