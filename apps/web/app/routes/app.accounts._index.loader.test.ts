import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the loader needs the real `data`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const loadWorkspacePicture =
  vi.fn<(args: LoaderFunctionArgs) => Promise<ReturnType<typeof snapshot>>>();
const backendFetch =
  vi.fn<(endpoint: string, opts?: { accessToken?: string | null }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  loadWorkspacePicture: (...a: Parameters<typeof loadWorkspacePicture>) =>
    loadWorkspacePicture(...a),
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: vi.fn(),
  requireAccessToken: vi.fn(),
}));

import { loader } from "./app.accounts._index";

const snapshot = (accessToken?: string) => ({
  accounts: [],
  accountDetails: [],
  bankConnections: [],
  user: null,
  accessToken,
  userProfile: null,
  picture: null,
});

const load = async () => {
  const request = new Request("http://localhost/accounts");
  const result = await loader({
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  });
  return result.data;
};

// D8: the bank connections block shows only for owner-allowlisted accounts, decided by the
// backend capability (E19 D3-B). The loader fails closed.
describe("accounts loader bank connect capability", () => {
  beforeEach(() => {
    loadWorkspacePicture.mockReset();
    backendFetch.mockReset();
  });

  it("is off without an access token, and never asks the backend", async () => {
    loadWorkspacePicture.mockResolvedValue(snapshot());
    expect((await load()).bankConnectionsEnabled).toBe(false);
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("is on only when the capability says enabled", async () => {
    loadWorkspacePicture.mockResolvedValue(snapshot("token"));
    backendFetch.mockResolvedValue({ enabled: true });
    expect((await load()).bankConnectionsEnabled).toBe(true);
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/bank-connections/capability");
  });

  it("is off when the capability call fails", async () => {
    loadWorkspacePicture.mockResolvedValue(snapshot("token"));
    backendFetch.mockRejectedValue(new Error("feature_disabled"));
    expect((await load()).bankConnectionsEnabled).toBe(false);
  });

  it("no longer sends a savings allowance band (the ISA card moved to savings)", async () => {
    loadWorkspacePicture.mockResolvedValue(snapshot());
    expect(await load()).not.toHaveProperty("psaTaxBand");
  });
});
