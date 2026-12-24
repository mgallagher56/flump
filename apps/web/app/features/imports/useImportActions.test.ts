import { ImportBatchResponse, ImportPreviewResponse } from "@flump/api-contract";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const apiFetch = vi.fn();
const revalidate = vi.fn();

vi.mock("~/services/api-client", () => ({ apiFetch: (...a: Array<unknown>) => apiFetch(...a) }));
vi.mock("react-router", () => ({ useRevalidator: () => ({ revalidate }) }));

const { useImportActions } = await import("./useImportActions");
const ID = "b0000000-0000-4000-8000-000000000001";

describe("useImportActions", () => {
  beforeEach(() => {
    apiFetch.mockReset();
    revalidate.mockReset();
  });

  it("previews through the /api proxy without reloading saved data", async () => {
    apiFetch.mockResolvedValue({ rows: [] });
    const { result } = renderHook(() => useImportActions(ID));
    await result.current.preview({ accountMap: { saver: null } });
    expect(apiFetch).toHaveBeenCalledWith(`/imports/${ID}/preview`, {
      method: "POST",
      schema: ImportPreviewResponse,
      body: { accountMap: { saver: null } },
      signal: undefined,
    });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("commits with the person's choices, then reloads", async () => {
    apiFetch.mockResolvedValue({ status: "committed" });
    const { result } = renderHook(() => useImportActions(ID));
    const choices = {
      accountMap: { saver: "x", isa: null },
      overwriteManual: ["saver:2026-09"],
      leaveOutAccounts: ["isa"],
    };
    await expect(result.current.commit(choices, 4)).resolves.toEqual({ status: "committed" });
    expect(apiFetch).toHaveBeenCalledWith(`/imports/${ID}/commit`, {
      method: "POST",
      schema: ImportBatchResponse,
      body: { version: 4, ...choices },
      timeoutMs: 60_000,
    });
    expect(revalidate).toHaveBeenCalledTimes(1);
  });

  it("previews a change set with no account map", async () => {
    apiFetch.mockResolvedValue({ changes: [] });
    const { result } = renderHook(() => useImportActions(ID));
    await result.current.preview({});
    expect(apiFetch).toHaveBeenCalledWith(`/imports/${ID}/preview`, {
      method: "POST",
      schema: ImportPreviewResponse,
      body: {},
      signal: undefined,
    });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("commits ticked changes, and sends confirmDeletes only when asked", async () => {
    apiFetch.mockResolvedValue({ status: "committed" });
    const { result } = renderHook(() => useImportActions(ID));
    await result.current.commit({ rows: ["c1", "c2"] }, 4);
    expect(apiFetch).toHaveBeenLastCalledWith(`/imports/${ID}/commit`, {
      method: "POST",
      schema: ImportBatchResponse,
      body: { version: 4, rows: ["c1", "c2"] },
      timeoutMs: 60_000,
    });
    await result.current.commit({ rows: ["c3"], confirmDeletes: true }, 4);
    expect(apiFetch).toHaveBeenLastCalledWith(`/imports/${ID}/commit`, {
      method: "POST",
      schema: ImportBatchResponse,
      body: { version: 4, rows: ["c3"], confirmDeletes: true },
      timeoutMs: 60_000,
    });
    expect(revalidate).toHaveBeenCalledTimes(2);
  });

  it("sends confirmBusinessDetails only when the business details warning was confirmed", async () => {
    apiFetch.mockResolvedValue({ status: "committed" });
    const { result } = renderHook(() => useImportActions(ID));
    await result.current.commit({ rows: ["s1"], confirmBusinessDetails: true }, 4);
    expect(apiFetch).toHaveBeenLastCalledWith(`/imports/${ID}/commit`, {
      method: "POST",
      schema: ImportBatchResponse,
      body: { version: 4, rows: ["s1"], confirmBusinessDetails: true },
      timeoutMs: 60_000,
    });
    await result.current.commit(
      { rows: ["s1", "d1"], confirmDeletes: true, confirmBusinessDetails: true },
      4,
    );
    expect(apiFetch).toHaveBeenLastCalledWith(`/imports/${ID}/commit`, {
      method: "POST",
      schema: ImportBatchResponse,
      body: { version: 4, rows: ["s1", "d1"], confirmDeletes: true, confirmBusinessDetails: true },
      timeoutMs: 60_000,
    });
    await result.current.commit({ rows: ["s1"] }, 4);
    expect(apiFetch).toHaveBeenLastCalledWith(`/imports/${ID}/commit`, {
      method: "POST",
      schema: ImportBatchResponse,
      body: { version: 4, rows: ["s1"] },
      timeoutMs: 60_000,
    });
  });

  it("sends no version when the preview had none, as an older backend refuses one", async () => {
    apiFetch.mockResolvedValue({ status: "committed" });
    const { result } = renderHook(() => useImportActions(ID));
    await result.current.commit({ accountMap: {}, overwriteManual: [] }, null);
    await result.current.commit({ rows: ["c1"] }, null);
    expect(apiFetch).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.objectContaining({ body: { accountMap: {}, overwriteManual: [] } }),
    );
    expect(apiFetch).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      expect.objectContaining({ body: { rows: ["c1"] } }),
    );
  });

  it("does not reload when a change set commit is refused", async () => {
    apiFetch.mockRejectedValueOnce(new Error("409"));
    const { result } = renderHook(() => useImportActions(ID));
    await expect(result.current.commit({ rows: ["c1"] }, 4)).rejects.toThrow("409");
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("discards, then reloads, also when refused because it was saved meanwhile", async () => {
    apiFetch.mockResolvedValueOnce({ status: "expired" });
    const { result } = renderHook(() => useImportActions(ID));
    await result.current.discard();
    expect(apiFetch).toHaveBeenLastCalledWith(`/imports/${ID}/discard`, {
      method: "POST",
      schema: ImportBatchResponse,
      body: {},
      timeoutMs: 60_000,
    });
    expect(revalidate).toHaveBeenCalledTimes(1);
    apiFetch.mockRejectedValueOnce(new Error("nope"));
    await expect(result.current.discard()).rejects.toThrow("nope");
    expect(revalidate).toHaveBeenCalledTimes(2);
  });

  it("reverts, then reloads; a failure is thrown and nothing reloads", async () => {
    apiFetch.mockResolvedValueOnce({ status: "reverted" });
    const { result } = renderHook(() => useImportActions(ID));
    await result.current.revert();
    expect(apiFetch).toHaveBeenLastCalledWith(`/imports/${ID}/revert`, {
      method: "POST",
      schema: ImportBatchResponse,
      body: {},
      timeoutMs: 60_000,
    });
    expect(revalidate).toHaveBeenCalledTimes(1);
    apiFetch.mockRejectedValueOnce(new Error("nope"));
    await expect(result.current.revert()).rejects.toThrow("nope");
    expect(revalidate).toHaveBeenCalledTimes(1);
  });
});
