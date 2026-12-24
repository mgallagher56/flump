import { expect, test } from "@playwright/test";
import type { Page, Response } from "@playwright/test";
import { AUTH_STATE } from "../support/auth";

const isDataAccessRead = (response: Response) =>
  new URL(response.url()).pathname === "/api/ai-data-access" &&
  response.request().method() === "GET";

/**
 * No app can be approved, and no summary exported, until at least one set of data is shared with AI (owner, 20 Dec 2026). The
 * dev user may not have shared one yet, so this turns AI access on and saves it, as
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
  const saved = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/ai-data-access" &&
      response.request().method() === "PUT",
  );
  // The switch saves by itself.
  await page.getByRole("switch", { name: /^Let AI use my Flump data/ }).check();
  expect((await saved).status()).toBe(200);
  await expect(page.getByTestId("export-needs-data")).toHaveCount(0);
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

  test("Connect AI loads its three steps, connected apps and saved tokens", async ({ page }) => {
    const tokensResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/mcp-tokens" &&
        response.request().method() === "GET",
    );
    const accessRead = page.waitForResponse(isDataAccessRead);
    await page.goto("/app/settings?tab=connect-ai");

    expect((await tokensResponse).status()).toBe(200);
    await expect(page.getByRole("heading", { name: "What AI can use" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Add Flump to your AI app" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Connected apps" })).toBeVisible();
    await expect(page.getByTestId("mcp-server-url")).toHaveText(/\/mcp$/);
    await shareASet(page, accessRead);
    await expect(page.getByTestId("copy-context-pack-btn")).toBeEnabled();
    await expect(page.getByTestId("connected-apps-failed")).toHaveCount(0);
    await expect(page.getByTestId("saved-tokens-failed")).toHaveCount(0);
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
    await expect(page.getByTestId("copy-context-pack-btn")).toBeEnabled();
  });

  test("lists imports for an allowed user", async ({ page }) => {
    await page.goto("/app/imports");
    await expect(page.getByTestId("imports-list")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Imports", exact: true })).toBeVisible();
  });
});
