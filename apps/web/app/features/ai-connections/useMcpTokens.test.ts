import {
  ContextPackResponse,
  McpTokenListResponse,
  RevokeMcpTokenResponse,
} from "@flump/api-contract";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";

const apiFetch = vi.fn();
// One mock for both: the list goes through apiFetchAll (it follows X-Next-Cursor).
vi.mock("~/services/api-client", () => ({
  apiFetch: (...a: Array<unknown>) => apiFetch(...a),
  apiFetchAll: (...a: Array<unknown>) => apiFetch(...a),
}));

const { useMcpTokens, TOKENS_UNAVAILABLE, REVOKE_FAILED, EXPORT_NEEDS_DATA } =
  await import("./useMcpTokens");

/** The server's refusal while nothing is shared with AI. */
const nothingShared = () => {
  const error = new BackendError("client", "/mcp-tokens", 409);
  error.code = "ai_data_access_required";
  return error;
};

describe("useMcpTokens", () => {
  beforeEach(() => apiFetch.mockReset());

  it("loads the saved tokens, and says when they could not be read", async () => {
    apiFetch.mockResolvedValueOnce([{ id: "t1" }]);
    const { result } = renderHook(() => useMcpTokens());
    expect(result.current.tokens).toBeNull();
    await waitFor(() =>
      expect(result.current.tokens).toEqual([{ id: "t1", expiresAt: null, lastUsedAt: null }]),
    );
    expect(apiFetch).toHaveBeenCalledWith("/mcp-tokens", {
      signal: expect.any(AbortSignal),
      schema: McpTokenListResponse,
    });

    apiFetch.mockRejectedValueOnce(new BackendError("server", "/mcp-tokens", 500));
    const failed = renderHook(() => useMcpTokens());
    await waitFor(() => expect(failed.result.current.loadFailed).toBe(true));
    apiFetch.mockResolvedValueOnce([{ id: "t1" }]);
    act(() => failed.result.current.reload());
    await waitFor(() => expect(failed.result.current.tokens).toHaveLength(1));
    expect(failed.result.current.loadFailed).toBe(false);
  });

  it("turns failures into safe messages, with the API failure as the cause", async () => {
    apiFetch.mockResolvedValueOnce([{ id: "x" }]);
    const { result } = renderHook(() => useMcpTokens());
    await waitFor(() => expect(result.current.tokens).toHaveLength(1));
    const gone = new BackendError("not-found", "/mcp-tokens/x", 404);
    apiFetch.mockRejectedValueOnce(gone);
    await expect(result.current.revoke("x")).rejects.toMatchObject({
      message: TOKENS_UNAVAILABLE,
      cause: gone,
    });
    const down = new BackendError("server", "/mcp-tokens/x", 500);
    apiFetch.mockRejectedValueOnce(down);
    await expect(result.current.revoke("x")).rejects.toMatchObject({
      message: REVOKE_FAILED,
      cause: down,
    });
    expect(result.current.tokens?.[0]?.isRevoked).toBeUndefined();
  });

  it("says when a summary is refused while nothing is shared, and passes any other failure on", async () => {
    apiFetch.mockResolvedValueOnce([]);
    const { result } = renderHook(() => useMcpTokens());
    await waitFor(() => expect(result.current.tokens).toEqual([]));
    apiFetch.mockRejectedValueOnce(nothingShared());
    await expect(result.current.contextPack(true)).rejects.toThrow(EXPORT_NEEDS_DATA);
    const other = new BackendError("client", "/mcp-tokens", 409);
    other.code = "conflict";
    apiFetch.mockRejectedValueOnce(other);
    await expect(result.current.contextPack(true)).rejects.toBe(other);
  });

  it("marks a revoked token, even when the list was read before the revoke", async () => {
    let finishRead: (list: Array<unknown>) => void = () => undefined;
    apiFetch.mockReturnValueOnce(
      new Promise((resolve) => {
        finishRead = resolve;
      }),
    );
    const { result } = renderHook(() => useMcpTokens());
    apiFetch.mockResolvedValueOnce(undefined);
    await act(() => result.current.revoke("t1"));
    // The slow first read is out of date, so the list is read once more.
    apiFetch.mockResolvedValueOnce([{ id: "t1", isRevoked: true }]);
    await act(async () => finishRead([{ id: "t1", isRevoked: false }]));
    await waitFor(() => expect(result.current.tokens?.[0]?.isRevoked).toBe(true));

    apiFetch.mockResolvedValueOnce([{ id: "t2" }]).mockResolvedValueOnce(undefined);
    const plain = renderHook(() => useMcpTokens());
    await waitFor(() => expect(plain.result.current.tokens).toHaveLength(1));
    await act(() => plain.result.current.revoke("t2"));
    expect(plain.result.current.tokens?.[0]?.isRevoked).toBe(true);
  });

  it("revokes and fetches the context pack", async () => {
    apiFetch.mockResolvedValueOnce([]).mockResolvedValueOnce(undefined).mockResolvedValueOnce({});
    const { result } = renderHook(() => useMcpTokens());
    await waitFor(() => expect(result.current.tokens).toEqual([]));
    await act(() => result.current.revoke("t 1"));
    expect(apiFetch).toHaveBeenCalledWith("/mcp-tokens/t%201", {
      method: "DELETE",
      schema: RevokeMcpTokenResponse,
      allowEmpty: true,
    });
    await act(() => result.current.contextPack(false));
    expect(apiFetch).toHaveBeenLastCalledWith("/mcp-tokens/context-pack?anonymize=false", {
      schema: ContextPackResponse,
    });
  });
});
