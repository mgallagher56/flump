// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const backendFetch = vi.fn<(endpoint: string, opts?: { method?: string }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

import { BackendError } from "~/services/backend-error";
import { PLUS_SHARING_INTENT } from "./plusSharing";
import { plusSharingAction } from "./plusSharing.server";

const REQUEST = new Request("https://app.example/app/settings", { method: "POST" });

describe("plusSharingAction", () => {
  beforeEach(() => vi.resetAllMocks());

  it("answers a new link on the address the person is using, never stored", async () => {
    backendFetch.mockResolvedValueOnce({ token: "abc", expiresAt: "2027-01-16T12:00:00.000Z" });
    const answer = await plusSharingAction(REQUEST, "tok", PLUS_SHARING_INTENT.createLink);
    expect(answer.data).toEqual({
      intent: "plus-create-link",
      ok: true,
      link: "https://app.example/plus/join/abc",
      expiresAt: "2027-01-16T12:00:00.000Z",
    });
    expect(new Headers(answer.init?.headers).get("Cache-Control")).toBe("no-store");
  });

  it.each([
    ["cancelLink", "/plus-sharing/invitations", "DELETE"],
    ["remove", "/plus-sharing/remove", "POST"],
    ["leave", "/plus-sharing/leave", "POST"],
  ] as const)("%s calls %s with %s", async (name, path, method) => {
    backendFetch.mockResolvedValueOnce({ success: true });
    const answer = await plusSharingAction(REQUEST, "tok", PLUS_SHARING_INTENT[name]);
    expect(answer.data.ok).toBe(true);
    expect(backendFetch.mock.calls[0]?.[0]).toBe(path);
    expect(backendFetch.mock.calls[0]?.[1]?.method).toBe(method);
  });

  it.each(Object.values(PLUS_SHARING_INTENT))("says plainly when %s fails", async (intent) => {
    backendFetch.mockRejectedValueOnce(new BackendError("server", "/plus-sharing/x", 500));
    const answer = await plusSharingAction(REQUEST, "tok", intent);
    expect(answer.init?.status).toBe(500);
    expect(answer.data).toMatchObject({ ok: false, error: expect.stringMatching(/^We could not/) });
  });
});
