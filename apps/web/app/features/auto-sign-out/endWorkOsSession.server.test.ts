// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { endWorkOsSession } from "./endWorkOsSession.server";

const backendFetch = vi.hoisted(() =>
  vi.fn<(path: string, options: { accessToken: string }) => Promise<undefined>>(),
);
vi.mock("~/services/backend-client.server", () => ({ backendFetch }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

it("asks once for one sign-in, however many tabs come back at the same time", async () => {
  await Promise.all([endWorkOsSession("tok"), endWorkOsSession("tok"), endWorkOsSession("other")]);
  expect(backendFetch.mock.calls.map(([path, { accessToken }]) => [path, accessToken])).toEqual([
    ["/session/sign-out", "tok"],
    ["/session/sign-out", "other"],
  ]);
  vi.advanceTimersByTime(60_000);
  await endWorkOsSession("tok");
  expect(backendFetch).toHaveBeenCalledTimes(3);
});

it("never stops the person being signed out, and logs no token", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  backendFetch.mockRejectedValue(new Error("down"));
  await expect(endWorkOsSession("secret-token")).resolves.toBeUndefined();
  expect(JSON.stringify(warn.mock.calls)).not.toContain("secret-token");
});
