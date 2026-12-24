import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "./backend-error";
import { addPay, changePay, PayHistoryMovedOnError, readPayHistory, removePay } from "./payHistory";

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("./api-client", () => ({ apiFetch }));

const ROW = { id: "a/b", updatedAt: "2026-12-01T09:00:00.000Z" };
const refused = (status: number) => new BackendError("client", "/user-profile/pay-history", status);

describe("pay history requests", () => {
  beforeEach(() => {
    apiFetch.mockReset().mockResolvedValue({ entries: [] });
  });

  it("reads the history", async () => {
    await expect(readPayHistory()).resolves.toEqual([]);
  });

  it("sends the version it read with a change", async () => {
    await changePay(ROW, { startMonth: "2026-04" });
    expect(apiFetch).toHaveBeenCalledWith(
      "/user-profile/pay-history/a%2Fb",
      expect.objectContaining({
        method: "PATCH",
        ifMatch: expect.stringContaining(ROW.updatedAt),
        body: { startMonth: "2026-04" },
      }),
    );
  });

  it.each([404, 409, 412])("says the history moved on after a %i", async (status) => {
    apiFetch.mockRejectedValue(refused(status));
    await expect(changePay(ROW, { correction: true })).rejects.toBeInstanceOf(
      PayHistoryMovedOnError,
    );
  });

  it("says nothing changed after any other failure", async () => {
    apiFetch.mockRejectedValue(refused(500));
    await expect(addPay({ kind: "salary", amount: 41_000, startMonth: "2024-04" })).rejects.toThrow(
      "We could not save that. Nothing has changed. Try again.",
    );
  });

  it("counts a row already gone as removed", async () => {
    apiFetch.mockRejectedValue(refused(404));
    await expect(removePay("a")).resolves.toBeUndefined();
    apiFetch.mockRejectedValue(refused(500));
    await expect(removePay("a")).rejects.toThrow("We could not remove that.");
  });
});
