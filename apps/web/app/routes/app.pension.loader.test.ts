import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the loader needs the real `data`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

type SnapshotRows = {
  accounts: Array<object>;
  accountDetails: Array<object>;
  userProfile: { id: string };
  user: { id: string };
  accessToken: string;
};
const backendFetch =
  vi.fn<(endpoint: string, opts?: { accessToken?: string }) => Promise<object>>();
const loadWorkspaceSnapshot = vi.fn<(args: LoaderFunctionArgs) => Promise<SnapshotRows>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  loadWorkspaceSnapshot: (...a: Parameters<typeof loadWorkspaceSnapshot>) =>
    loadWorkspaceSnapshot(...a),
}));
const getAuthSession =
  vi.fn<(args: LoaderFunctionArgs) => Promise<{ user: { id: string }; accessToken: string }>>();
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: (...a: Parameters<typeof getAuthSession>) => getAuthSession(...a),
  requireAccessToken: ({ accessToken }: { accessToken?: string }) => {
    if (!accessToken) {
      throw new Error("no token");
    }
    return accessToken;
  },
}));
vi.mock("~/containers/pension/PensionContainer", () => ({ default: () => null }));

import { loader } from "./app.pension";

const args = (): LoaderFunctionArgs => {
  const request = new Request("http://localhost/app/pension");
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
};
const run = async () => (await loader(args())).data;

describe("app.pension loader (Retirement open to everyone, owner 20 Nov 2026)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthSession.mockResolvedValue({ user: { id: "u1" }, accessToken: "tok" });
    loadWorkspaceSnapshot.mockResolvedValue({
      accounts: [],
      accountDetails: [],
      userProfile: { id: "p1" },
      user: { id: "u1" },
      accessToken: "server-only-token",
    });
  });

  it("no longer asks the backend whether Retirement is available, and never returns the token", async () => {
    const payload = await run();
    expect(backendFetch).not.toHaveBeenCalled();
    expect(payload).not.toHaveProperty("retirementAvailable");
    expect(payload.accounts).toEqual([]);
    expect(JSON.stringify(payload)).not.toContain("server-only-token");
  });
});
