import type { McpConnectionDto } from "@flump/api-contract";
import {
  McpConnectionListResponse,
  McpConnectionResponse,
  RevokeMcpConnectionResponse,
} from "@flump/api-contract";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";
import { CONNECTED_APPS_COPY } from "./components/McpConnectedAppsCard/McpConnectedAppsCard";

/** What the hook sends: a path, and for a write its method, body and version. */
type FetchInit = { method?: string; body?: unknown; ifMatch?: string; signal?: AbortSignal };
/** What the fake answers: the list, one connection, or a disconnect's result. */
type FetchAnswer = Array<McpConnectionDto> | McpConnectionDto | { success: boolean };
const apiFetch = vi.fn<(path: string, init?: FetchInit) => Promise<FetchAnswer>>();
// One mock for both: the list goes through apiFetchAll (it follows X-Next-Cursor).
vi.mock("~/services/api-client", () => ({
  apiFetch: (path: string, init?: FetchInit) => apiFetch(path, init),
  apiFetchAll: (path: string, init?: FetchInit) => apiFetch(path, init),
}));

const { useMcpConnections } = await import("./useMcpConnections");

const row = (over: Partial<McpConnectionDto> = {}): McpConnectionDto => ({
  id: "c1",
  clientId: "https://claude.example/c.json",
  clientName: "claude.example",
  status: "pending",
  allowProposals: false,
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-12-21T09:00:00.000Z",
  approvedAt: null,
  revokedAt: null,
  updatedAt: "2026-12-21T09:00:00.123Z",
  ...over,
});

const refused = (status: number, code?: string) => {
  const error = new BackendError("client", "/mcp-connections", status);
  if (code) {
    error.code = code;
  }
  return error;
};

const listCalls = () =>
  apiFetch.mock.calls.filter(([path, o]) => path === "/mcp-connections" && !o?.method).length;

describe("useMcpConnections", () => {
  beforeEach(() => apiFetch.mockReset());

  it("loads the connected apps, and treats a failed load as none", async () => {
    apiFetch.mockResolvedValueOnce([row()]);
    const { result } = renderHook(() => useMcpConnections());
    expect(result.current.apps).toBeNull();
    await waitFor(() => expect(result.current.apps?.map((a) => a.status)).toEqual(["pending"]));
    expect(apiFetch).toHaveBeenCalledWith("/mcp-connections", {
      signal: expect.any(AbortSignal),
      schema: McpConnectionListResponse,
    });
    apiFetch.mockRejectedValueOnce(new BackendError("server", "/mcp-connections", 500));
    const failed = renderHook(() => useMcpConnections());
    await waitFor(() => expect(failed.result.current.apps).toEqual([]));
  });

  it("reads the list again when the window regains focus", async () => {
    apiFetch.mockResolvedValue([row()]);
    renderHook(() => useMcpConnections());
    await waitFor(() => expect(listCalls()).toBe(1));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(listCalls()).toBe(2));
  });

  it("approves with an empty body and shows the approved app", async () => {
    apiFetch.mockResolvedValueOnce([row()]).mockResolvedValueOnce(row({ status: "approved" }));
    const { result } = renderHook(() => useMcpConnections());
    await waitFor(() => expect(result.current.apps).toHaveLength(1));
    await act(() => result.current.approve("c1"));
    expect(apiFetch).toHaveBeenLastCalledWith("/mcp-connections/c1/approve", {
      method: "POST",
      schema: McpConnectionResponse,
      body: {},
    });
    expect(result.current.apps?.[0]?.status).toBe("approved");
  });

  it("names the shared-nothing refusal, and gives a fixed line for anything else", async () => {
    apiFetch.mockResolvedValueOnce([row()]);
    const { result } = renderHook(() => useMcpConnections());
    await waitFor(() => expect(result.current.apps).toHaveLength(1));
    apiFetch.mockRejectedValueOnce(refused(409, "ai_data_access_required"));
    await expect(result.current.approve("c1")).rejects.toThrow(CONNECTED_APPS_COPY.needsData);
    apiFetch.mockRejectedValueOnce(refused(500));
    await expect(result.current.approve("c1")).rejects.toThrow(CONNECTED_APPS_COPY.approveFailed);
  });

  it("sends the version last read as If-Match with the proposals switch", async () => {
    apiFetch
      .mockResolvedValueOnce([row({ status: "approved" })])
      .mockResolvedValueOnce(
        row({ status: "approved", allowProposals: true, updatedAt: "2026-12-21T10:00:00.000Z" }),
      );
    const { result } = renderHook(() => useMcpConnections());
    await waitFor(() => expect(result.current.apps).toHaveLength(1));
    await act(() => result.current.setAllowProposals("c1", true));
    expect(apiFetch).toHaveBeenLastCalledWith("/mcp-connections/c1", {
      method: "PATCH",
      schema: McpConnectionResponse,
      body: { allowProposals: true },
      ifMatch: '"2026-12-21T09:00:00.123Z"',
    });
    expect(result.current.apps?.[0]?.allowProposals).toBe(true);
  });

  it("refreshes and says so when the app changed somewhere else (412)", async () => {
    apiFetch.mockResolvedValue([row({ status: "approved" })]);
    const { result } = renderHook(() => useMcpConnections());
    await waitFor(() => expect(result.current.apps).toHaveLength(1));
    expect(listCalls()).toBe(1);
    apiFetch.mockRejectedValueOnce(refused(412, "precondition_failed"));
    await act(async () => {
      await expect(result.current.setAllowProposals("c1", true)).rejects.toThrow(
        CONNECTED_APPS_COPY.changedElsewhere,
      );
    });
    await waitFor(() => expect(listCalls()).toBe(2));
  });

  it("disconnects every sign-in of the app at once, then reads the list again", async () => {
    apiFetch
      .mockResolvedValueOnce([
        row({ status: "approved" }),
        row({ id: "c2", status: "pending" }),
        row({ id: "c3", clientId: "client_other", status: "approved" }),
      ])
      .mockResolvedValueOnce({ success: true })
      .mockReturnValueOnce(new Promise(() => {}));
    const { result } = renderHook(() => useMcpConnections());
    await waitFor(() => expect(result.current.apps).toHaveLength(3));
    await act(() => result.current.disconnect("c1"));
    expect(apiFetch).toHaveBeenCalledWith("/mcp-connections/c1", {
      method: "DELETE",
      schema: RevokeMcpConnectionResponse,
      allowEmpty: true,
    });
    expect(result.current.apps?.map((a) => a.status)).toEqual(["revoked", "revoked", "approved"]);
    expect(listCalls()).toBe(2);
  });

  it("gives a fixed line when disconnecting fails, changing nothing", async () => {
    apiFetch.mockResolvedValueOnce([row()]).mockRejectedValueOnce(refused(500));
    const { result } = renderHook(() => useMcpConnections());
    await waitFor(() => expect(result.current.apps).toHaveLength(1));
    await expect(result.current.disconnect("c1")).rejects.toThrow(
      CONNECTED_APPS_COPY.disconnectFailed,
    );
    expect(result.current.apps?.[0]?.status).toBe("pending");
  });
});
