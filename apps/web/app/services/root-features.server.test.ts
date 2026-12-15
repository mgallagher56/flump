// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { forgetRootFeatures, loadRootFeatures, ROOT_FEATURES_TTL_MS } from "./root-features.server";

const answer = (features: Array<string>) =>
  new Response(JSON.stringify({ features }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("loadRootFeatures", () => {
  beforeEach(forgetRootFeatures);
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads once per session for the reuse window, then again", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => answer(["budget"]));
    let clock = 1_000_000;
    const now = () => clock;
    expect(await loadRootFeatures("token-a", undefined, now)).toEqual(["budget"]);
    expect(await loadRootFeatures("token-a", undefined, now)).toEqual(["budget"]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    // Another session is read on its own.
    await loadRootFeatures("token-b", undefined, now);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    clock += ROOT_FEATURES_TTL_MS;
    await loadRootFeatures("token-a", undefined, now);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("answers null when nothing was read, and the last read when a later one fails", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("", { status: 503 }));
    expect(await loadRootFeatures("token-c")).toBeNull();

    let clock = 0;
    const now = () => clock;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer(["pay"]));
    expect(await loadRootFeatures("token-d", undefined, now)).toEqual(["pay"]);
    clock += ROOT_FEATURES_TTL_MS;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("", { status: 503 }));
    expect(await loadRootFeatures("token-d", undefined, now)).toEqual(["pay"]);
  });
});
