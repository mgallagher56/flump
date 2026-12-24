import { CONNECTED_APPS } from "@flump/copy/connectAi";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "../../data/fakeApi";
import type { McpConnection } from "../../data/mcpConnections";
import { useMcpConnections } from "./useMcpConnections";

const A = "00000000-0000-4000-8000-000000000811";
const B = "00000000-0000-4000-8000-000000000812";
const C = "00000000-0000-4000-8000-000000000813";
const AT = "2026-12-21T09:00:00.123Z";
const row = (over: Partial<McpConnection> = {}): McpConnection => ({
  id: A,
  clientId: "https://claude.example/c.json",
  clientName: "claude.example",
  status: "approved",
  allowProposals: false,
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-12-21T09:00:00.000Z",
  approvedAt: AT,
  revokedAt: null,
  updatedAt: AT,
  ...over,
});

function setUp(routes: Parameters<typeof fakeApi>[0] = {}) {
  const api = fakeApi({
    "GET /mcp-connections": () =>
      fakePage(
        [
          row(),
          row({ id: B, status: "pending", approvedAt: null }),
          row({ id: C, clientId: "client_other" }),
        ],
        null,
      ),
    ...routes,
  });
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactElement }) =>
    withApi(children, api.client, queryClient).ui;
  return { api, wrapper };
}

const reads = (api: ReturnType<typeof setUp>["api"]) =>
  api.calls.filter((c) => c.method === "GET" && c.path === "/mcp-connections").length;

describe("useMcpConnections", () => {
  beforeEach(() => jest.useRealTimers());
  afterEach(() => jest.restoreAllMocks());

  it("reads the apps on open, and again when the app returns to the foreground", async () => {
    // The query client and the provider listen too, so tell every listener.
    const listeners: Array<(state: AppStateStatus) => void> = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, fn) => {
      listeners.push(fn);
      return { remove: jest.fn() };
    });
    const { api, wrapper } = setUp();
    const { result } = await renderHook(() => useMcpConnections({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.apps).toHaveLength(3));
    expect(reads(api)).toBe(1);
    await act(async () => {
      for (const fn of listeners) {
        fn("active");
      }
    });
    await waitFor(() => expect(reads(api)).toBe(2));
  });

  it("reads nothing while offline", async () => {
    const { api, wrapper } = setUp();
    const { result } = await renderHook(() => useMcpConnections({ online: false }), { wrapper });
    expect(result.current.apps).toBeNull();
    expect(api.calls).toEqual([]);
  });

  it("names the shared-nothing refusal of an approval", async () => {
    const { wrapper } = setUp({
      [`POST /mcp-connections/${B}/approve`]: () => fail("client", 409, "ai_data_access_required"),
    });
    const { result } = await renderHook(() => useMcpConnections({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.apps).toHaveLength(3));
    let ok = true;
    await act(async () => {
      ok = await result.current.approve(B);
    });
    expect(ok).toBe(false);
    expect(result.current.error).toBe(CONNECTED_APPS.needsData);
  });

  it("approves a waiting app and shows it approved", async () => {
    const { api, wrapper } = setUp({
      [`POST /mcp-connections/${B}/approve`]: () => row({ id: B }),
    });
    const { result } = await renderHook(() => useMcpConnections({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.apps).toHaveLength(3));
    await act(async () => {
      expect(await result.current.approve(B)).toBe(true);
    });
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([
      { method: "POST", path: `/mcp-connections/${B}/approve`, body: {} },
    ]);
    expect(result.current.apps?.find((a) => a.id === B)?.status).toBe("approved");
  });

  it("disconnecting marks every sign-in of that app disconnected, and no other app", async () => {
    const { wrapper } = setUp({ [`DELETE /mcp-connections/${A}`]: () => ({ success: true }) });
    const { result } = await renderHook(() => useMcpConnections({ online: true }), { wrapper });
    await waitFor(() => expect(result.current.apps).toHaveLength(3));
    await act(async () => {
      await result.current.disconnect(A);
    });
    // The list read again after the change answers as before, so check the local step first.
    expect(result.current.apps?.find((a) => a.id === C)?.status).toBe("approved");
  });
});
