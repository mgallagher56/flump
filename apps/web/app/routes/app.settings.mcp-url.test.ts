// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";

// The web server calls the backend over the private network; people only ever see the public URL.
vi.mock("~/config.server", () => ({
  apiConfig: {
    apiBaseUrl: "http://backend.railway.internal:8080",
    publicApiBaseUrl: "https://api.example.test",
  },
}));
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: async (endpoint: string) => {
    if (endpoint === "/user-profile") {
      return { id: "u1", email: null };
    }
    const { BackendError } = await import("~/services/backend-error");
    throw new BackendError("not-found", endpoint, 404);
  },
  backendFetchAll: async () => [],
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async (_args: LoaderFunctionArgs) => ({
    user: { id: "u1", email: ["person", "example.com"].join("@") },
    accessToken: "token",
  }),
}));

import { loader } from "./app.settings";

describe("settings loader: MCP server address", () => {
  it("shows the public backend URL, never the internal one", async () => {
    const request = new Request("https://app.example/app/settings");
    const result = await loader({
      request,
      url: new URL(request.url),
      pattern: "/",
      params: {},
      context: new RouterContextProvider(),
    });
    expect(result.data.mcpServerUrl).toBe("https://api.example.test/mcp");
  });
});
