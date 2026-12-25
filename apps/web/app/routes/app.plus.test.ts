// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const backendFetch =
  vi.fn<(endpoint: string, opts?: { accessToken?: string }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "tok" }),
}));

import { BackendError } from "~/services/backend-error";
import { loader as plusLoader } from "./app.plus._index";
import { loader as returnLoader } from "./app.plus.return";

const args = (path: string): LoaderFunctionArgs => {
  const request = new Request(`http://localhost${path}`);
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
};

/** The status a thrown `data()` answer carries. */
const statusOf = (thrown: unknown) =>
  typeof thrown === "object" &&
  thrown !== null &&
  "init" in thrown &&
  typeof thrown.init === "object" &&
  thrown.init !== null &&
  "status" in thrown.init
    ? thrown.init.status
    : undefined;

const FREE = { plus: false, until: null, source: null, shared: false };
/** Answers each path with its reply; an error is thrown. */
const answer = (replies: { "/me/entitlements": object; "/plus-sharing": object }) =>
  backendFetch.mockImplementation((endpoint) => {
    const reply =
      endpoint === "/me/entitlements" ? replies["/me/entitlements"] : replies["/plus-sharing"];
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
  });

describe("Plus routes", () => {
  beforeEach(() => vi.resetAllMocks());

  it("the Plus page reads the caller's entitlement and the plans for two they can move to", async () => {
    answer({ "/me/entitlements": FREE, "/plus-sharing": { canMoveTo: ["annual"] } });
    expect(await plusLoader(args("/app/plus"))).toMatchObject({
      data: { entitlements: FREE, canMoveTo: ["annual"] },
    });
  });

  it("the Plus page opens at its order form for somebody who came to buy", async () => {
    const response = await plusLoader(args("/app/plus?order=1"));
    expect(response).toBeInstanceOf(Response);
    expect(response instanceof Response && response.headers.get("Location")).toBe(
      "/app/plus#plus-order",
    );
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("the Plus page offers no move when that cannot be read", async () => {
    answer({
      "/me/entitlements": FREE,
      "/plus-sharing": new BackendError("server", "/plus-sharing", 500),
    });
    expect(await plusLoader(args("/app/plus"))).toMatchObject({ data: { canMoveTo: [] } });
  });

  it("the Plus page shows the error page when the entitlement cannot be read", async () => {
    answer({
      "/me/entitlements": new BackendError("server", "/me/entitlements", 500),
      "/plus-sharing": { canMoveTo: [] },
    });
    const thrown = await plusLoader(args("/app/plus")).catch((error: unknown) => error);
    expect(statusOf(thrown)).toBe(502);
  });

  it.each([
    [{ plus: true, until: null, source: "stripe", shared: false }, true],
    [{ plus: false, until: null, source: null, shared: false }, false],
    // Paying for their own while somebody else pays: not confirmed until it is theirs.
    [{ plus: true, until: null, source: null, shared: true }, false],
  ])("the return page answers plus from the entitlement (%#)", async (entitlements, plus) => {
    backendFetch.mockResolvedValueOnce(entitlements);
    expect(await returnLoader(args("/app/plus/return?session_id=cs_1"))).toMatchObject({
      data: { plus },
    });
  });

  it("the return page counts a failed read as not yet, so it keeps waiting", async () => {
    backendFetch.mockRejectedValueOnce(new BackendError("unavailable", "/me/entitlements"));
    expect(await returnLoader(args("/app/plus/return"))).toMatchObject({ data: { plus: false } });
  });

  it("the return page lets a redirect through", async () => {
    const redirect = new Response(null, { status: 302, headers: { Location: "/login" } });
    backendFetch.mockRejectedValueOnce(redirect);
    await expect(returnLoader(args("/app/plus/return"))).rejects.toBe(redirect);
  });
});
