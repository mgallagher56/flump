import { AiDataAccessResponse } from "@flump/api-contract";
import type { AiDataAccessResponse as AiDataAccess } from "@flump/api-contract";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError, isRecentLoginRequired } from "~/services/backend-error";

const apiFetchVersioned =
  vi.fn<(...a: Array<unknown>) => Promise<{ data: AiDataAccess; etag: string | null }>>();
vi.mock("~/services/api-client", () => ({
  apiFetchVersioned: (...a: Array<unknown>) => apiFetchVersioned(...a),
}));

const { useAiDataAccess, DATA_ACCESS_CONFLICT, DATA_ACCESS_SAVE_FAILED, isStaleSave } =
  await import("./useAiDataAccess");

const AT = "2026-12-20T10:00:00.000Z";
const SAVED: AiDataAccess = {
  dataSets: ["budget"],
  showPersonalDetails: false,
  version: 2,
  updatedAt: AT,
};
const NEVER_SAVED: AiDataAccess = {
  dataSets: [],
  showPersonalDetails: false,
  version: 0,
  updatedAt: null,
};

const backendError = (status: number, code?: string) => {
  const error = new BackendError("client", "/ai-data-access", status);
  if (code) {
    error.code = code;
  }
  return error;
};

describe("useAiDataAccess", () => {
  beforeEach(() => apiFetchVersioned.mockReset());

  it("reads the saved choices, and says when the read failed", async () => {
    apiFetchVersioned.mockResolvedValueOnce({ data: SAVED, etag: `"${AT}"` });
    const { result } = renderHook(() => useAiDataAccess());
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.access).toEqual(SAVED);
    expect(apiFetchVersioned).toHaveBeenCalledWith("/ai-data-access", {
      signal: expect.any(AbortSignal),
      schema: AiDataAccessResponse,
    });

    apiFetchVersioned.mockRejectedValueOnce(backendError(500));
    const failed = renderHook(() => useAiDataAccess());
    await waitFor(() => expect(failed.result.current.status).toBe("failed"));
    expect(failed.result.current.access).toBeNull();
  });

  it("saves with the version read, in the body and as If-Match", async () => {
    apiFetchVersioned.mockResolvedValueOnce({ data: SAVED, etag: `"${AT}"` });
    const { result } = renderHook(() => useAiDataAccess());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const next: AiDataAccess = { ...SAVED, dataSets: ["accounts", "budget"], version: 3 };
    apiFetchVersioned.mockResolvedValueOnce({ data: next, etag: '"2026-12-20T11:00:00.000Z"' });
    await act(() =>
      result.current.save({ dataSets: ["accounts", "budget"], showPersonalDetails: false }),
    );
    expect(apiFetchVersioned).toHaveBeenLastCalledWith("/ai-data-access", {
      method: "PUT",
      schema: AiDataAccessResponse,
      body: { dataSets: ["accounts", "budget"], showPersonalDetails: false, version: 2 },
      ifMatch: `"${AT}"`,
    });
    expect(result.current.access).toEqual(next);

    // The next save sends what the last one returned.
    apiFetchVersioned.mockResolvedValueOnce({ data: { ...next, version: 4 }, etag: null });
    await act(() => result.current.save({ dataSets: [], showPersonalDetails: false }));
    expect(apiFetchVersioned.mock.calls.at(-1)?.[1]).toMatchObject({
      body: { version: 3 },
      ifMatch: '"2026-12-20T11:00:00.000Z"',
    });
  });

  it("sends no If-Match before the first save (nothing to match)", async () => {
    apiFetchVersioned.mockResolvedValueOnce({ data: NEVER_SAVED, etag: null });
    const { result } = renderHook(() => useAiDataAccess());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    apiFetchVersioned.mockResolvedValueOnce({ data: { ...SAVED, version: 1 }, etag: null });
    await act(() => result.current.save({ dataSets: ["budget"], showPersonalDetails: false }));
    expect(apiFetchVersioned.mock.calls.at(-1)?.[1]).not.toHaveProperty("ifMatch");
    expect(apiFetchVersioned.mock.calls.at(-1)?.[1]).toMatchObject({ body: { version: 0 } });
  });

  it("turns a stale save (412, or 409 conflict) into the reload message, anything else into a fixed line", async () => {
    apiFetchVersioned.mockResolvedValueOnce({ data: SAVED, etag: `"${AT}"` });
    const { result } = renderHook(() => useAiDataAccess());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const choice = { dataSets: [], showPersonalDetails: false } as const;

    apiFetchVersioned.mockRejectedValueOnce(backendError(412, "precondition_failed"));
    await expect(result.current.save(choice)).rejects.toThrow(DATA_ACCESS_CONFLICT);
    apiFetchVersioned.mockRejectedValueOnce(backendError(409, "conflict"));
    await expect(result.current.save(choice)).rejects.toThrow(DATA_ACCESS_CONFLICT);
    apiFetchVersioned.mockRejectedValueOnce(backendError(409, "ai_data_access_required"));
    apiFetchVersioned.mockResolvedValueOnce({ data: SAVED, etag: `"${AT}"` });
    await expect(result.current.save(choice)).rejects.toThrow(DATA_ACCESS_SAVE_FAILED);
    // Neither the save nor the read back answers.
    apiFetchVersioned.mockRejectedValueOnce(backendError(500));
    apiFetchVersioned.mockRejectedValueOnce(backendError(500));
    await expect(result.current.save(choice)).rejects.toThrow(DATA_ACCESS_SAVE_FAILED);
    expect(result.current.access).toEqual(SAVED);
  });

  it("reads the choices back when an answer is lost, and counts a save that landed", async () => {
    apiFetchVersioned.mockResolvedValueOnce({ data: SAVED, etag: `"${AT}"` });
    const { result } = renderHook(() => useAiDataAccess());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const landed: AiDataAccess = { ...SAVED, dataSets: ["budget", "accounts"], version: 3 };
    apiFetchVersioned.mockRejectedValueOnce(backendError(504));
    apiFetchVersioned.mockResolvedValueOnce({ data: landed, etag: null });
    await act(() =>
      result.current.save({ dataSets: ["accounts", "budget"], showPersonalDetails: false }),
    );
    expect(result.current.access).toEqual(landed);
  });

  it("shows what is saved when a failed save reads back something else", async () => {
    apiFetchVersioned.mockResolvedValueOnce({ data: SAVED, etag: `"${AT}"` });
    const { result } = renderHook(() => useAiDataAccess());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const elsewhere: AiDataAccess = { ...SAVED, dataSets: ["accounts"], version: 3 };
    apiFetchVersioned.mockRejectedValueOnce(backendError(504));
    apiFetchVersioned.mockResolvedValueOnce({ data: elsewhere, etag: null });
    await act(() =>
      expect(result.current.save({ dataSets: [], showPersonalDetails: false })).rejects.toThrow(
        DATA_ACCESS_SAVE_FAILED,
      ),
    );
    expect(result.current.access).toEqual(elsewhere);
  });

  it("drops a read that began before a save", async () => {
    apiFetchVersioned.mockResolvedValueOnce({ data: SAVED, etag: `"${AT}"` });
    const { result } = renderHook(() => useAiDataAccess());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const slow = Promise.withResolvers<{ data: AiDataAccess; etag: string | null }>();
    apiFetchVersioned.mockReturnValueOnce(slow.promise);
    act(() => result.current.reload());
    const next: AiDataAccess = { ...SAVED, dataSets: ["accounts"], version: 3 };
    apiFetchVersioned.mockResolvedValueOnce({ data: next, etag: null });
    await act(() => result.current.save({ dataSets: ["accounts"], showPersonalDetails: false }));
    await act(async () => slow.resolve({ data: SAVED, etag: `"${AT}"` }));
    expect(result.current.status).toBe("ready");
    expect(result.current.access).toEqual(next);
  });

  it("says to sign in again when the last sign-in is too old, keeping what is saved", async () => {
    apiFetchVersioned.mockResolvedValueOnce({ data: SAVED, etag: null });
    const { result } = renderHook(() => useAiDataAccess());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    apiFetchVersioned.mockRejectedValueOnce(backendError(403, "recent_login_required"));
    await expect(
      result.current.save({ dataSets: ["budget", "debt"], showPersonalDetails: false }),
    ).rejects.toSatisfy(isRecentLoginRequired);
    expect(apiFetchVersioned).toHaveBeenCalledTimes(2);
    expect(result.current.access).toEqual(SAVED);
  });

  it("reads again on reload", async () => {
    apiFetchVersioned.mockResolvedValueOnce({ data: SAVED, etag: null });
    const { result } = renderHook(() => useAiDataAccess());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    apiFetchVersioned.mockResolvedValueOnce({ data: { ...SAVED, version: 5 }, etag: null });
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.access?.version).toBe(5));
    expect(apiFetchVersioned).toHaveBeenCalledTimes(2);
  });

  it("isStaleSave is true for 412 and 409 conflict only", () => {
    expect(isStaleSave(backendError(412))).toBe(true);
    expect(isStaleSave(backendError(409, "conflict"))).toBe(true);
    expect(isStaleSave(backendError(409))).toBe(false);
    expect(isStaleSave(new Error("x"))).toBe(false);
  });
});
