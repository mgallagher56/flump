// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { forgetRootImports, loadWaitingImports, ROOT_IMPORTS_TTL_MS } from "./root-imports.server";

const batch = (status: string, n: number) => ({
  batchId: `00000000-0000-4000-8000-00000000000${n}`,
  status,
  counts: { staged: 1, new: null, overwrite: null, unchanged: null, skipped: null, errors: 0 },
  rows: 1,
  validationErrors: [],
  skippedManual: [],
  revert: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  expiresAt: "2026-12-27T10:00:00.000Z",
  committedAt: null,
  revertedAt: null,
});

const answer = (...statuses: Array<string>) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(
    async () =>
      new Response(JSON.stringify(statuses.map(batch)), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );

describe("loadWaitingImports", () => {
  beforeEach(forgetRootImports);
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("counts only the imports that wait for review", async () => {
    answer("staged", "committed", "staged", "expired");
    expect(await loadWaitingImports("token-a", "/")).toBe(2);
  });

  it("reuses the count between pages for a while, but reads Home and Imports afresh", async () => {
    const fetchSpy = answer("staged");
    let clock = 1000;
    const at = (path: string) => loadWaitingImports("token-b", path, undefined, () => clock);
    await at("/app/budget");
    await at("/app/savings");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    await at("/");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    clock += ROOT_IMPORTS_TTL_MS;
    await at("/app/budget");
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("does not keep the count Imports opened with, so a save there shows on the next page", async () => {
    answer("staged");
    expect(await loadWaitingImports("token-c", "/app/imports/abc")).toBe(1);
    answer("committed");
    expect(await loadWaitingImports("token-c", "/app/accounts")).toBe(0);
  });

  it("shows no sign when the count cannot be read", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("", { status: 503 }));
    expect(await loadWaitingImports("token-d", "/")).toBe(0);
  });
});
