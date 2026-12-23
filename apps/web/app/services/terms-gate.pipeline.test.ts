// @vitest-environment node
import { createStaticHandler, RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; this test needs the real static handler.
vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));

import { getAuthSession } from "~/utils/auth.server";
import { termsGateMiddleware } from "./terms-gate.server";

/**
 * Runs a full page load through React Router's real server pipeline (middleware, loaders, error
 * bubbling), as the app's request handler does, and returns what would be rendered and serialised.
 */
// Built at runtime: a marker for another route's data, never a literal.
const CHILD_DATA = ["Joint savings", 1200].join(" ");
const childLoader = vi.fn(() => ({ accounts: CHILD_DATA }));
const rootLoader = vi.fn(() => ({ user: { id: "user_x" } }));

async function pageLoad(path: string) {
  const handler = createStaticHandler([
    {
      id: "root",
      path: "/",
      // The server pipeline types middleware for any result; the app's returns a Response.
      middleware: [
        async (args, next) =>
          termsGateMiddleware(args, async () => {
            const result = await next();
            if (!(result instanceof Response)) {
              throw new Error("expected the pipeline to answer with a Response");
            }
            return result;
          }),
      ],
      loader: rootLoader,
      children: [{ id: "accounts", path: "app/accounts", loader: childLoader }],
    },
  ]);
  const request = new Request(`http://localhost${path}`);
  const response = await handler.query(request, {
    requestContext: new RouterContextProvider(),
    generateMiddlewareResponse: async (query) => {
      const result = await query(request);
      if (result instanceof Response) {
        return result;
      }
      return new Response(JSON.stringify({ loaderData: result.loaderData }), {
        status: result.statusCode,
      });
    },
  });
  if (!(response instanceof Response)) {
    throw new Error("expected the pipeline to answer with a Response");
  }
  return { response };
}

const realFetch = globalThis.fetch;

describe("terms gate in the real React Router pipeline", () => {
  beforeEach(() => {
    vi.mocked(getAuthSession).mockResolvedValue({
      user: { id: "user_x" },
      accessToken: "tok",
      headers: undefined,
    });
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.clearAllMocks();
  });

  it("sends someone who has not agreed to the terms page before any loader runs", async () => {
    globalThis.fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ statusCode: 403, code: "terms_not_accepted" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }),
    ) as typeof fetch;
    const { response } = await pageLoad("/app/accounts");
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/terms-acceptance?next=%2Fapp%2Faccounts");
    expect(childLoader).not.toHaveBeenCalled();
    expect(rootLoader).not.toHaveBeenCalled();
    expect(await response.text()).not.toContain(CHILD_DATA);
  });

  it("runs every loader for someone who has agreed", async () => {
    globalThis.fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ) as typeof fetch;
    const { response } = await pageLoad("/app/accounts");
    expect(response.status).toBe(200);
    expect(childLoader).toHaveBeenCalledOnce();
    expect(await response.text()).toContain(CHILD_DATA);
  });
});
