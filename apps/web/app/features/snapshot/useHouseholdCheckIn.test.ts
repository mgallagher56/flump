import type { HouseholdCheckInResponse } from "@flump/api-contract";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackendError } from "~/services/backend-error";
import { buildCheckInSteps } from "./checkInModel";

const apiFetch =
  vi.fn<(path: string, opts?: { method?: string; body?: object }) => Promise<object>>();
vi.mock("~/services/api-client", () => ({
  apiFetch: (...a: Parameters<typeof apiFetch>) => apiFetch(...a),
}));

const { useHouseholdCheckIn } = await import("./useHouseholdCheckIn");

const MINE = "a0000000-0000-4000-8000-000000000001";
const REF = "11111111-1111-4111-8111-111111111111";
const accounts = [
  { id: MINE, name: "Bills", type: "Current", balance: 900, ownership: "joint" },
  { id: "a0000000-0000-4000-8000-000000000002", name: "Own", type: "Current", balance: 1 },
];
const [own, bills] = [...buildCheckInSteps(accounts, [], "2026-12")].reverse();
const answer = (matched: boolean, balance = 912.34): HouseholdCheckInResponse => ({
  month: "2026-12",
  accounts: [{ ref: REF, name: "Joint current", type: "Current", balance }],
  matches: matched ? [{ accountId: MINE, ref: REF }] : [],
});
const paths = () => apiFetch.mock.calls.map(([path, opts]) => `${opts?.method ?? "GET"} ${path}`);

describe("useHouseholdCheckIn", () => {
  beforeEach(() => {
    // No return: a returned mock is called as the test's clean-up.
    apiFetch.mockReset();
  });

  it("asks once a check-in with a joint account opens, and offers only that account", async () => {
    apiFetch.mockResolvedValue(answer(true));
    const { result, rerender } = renderHook(
      ({ open }) => useHouseholdCheckIn(open, "2026-12", accounts),
      {
        initialProps: { open: false },
      },
    );
    expect(paths()).toEqual([]);
    rerender({ open: true });
    await waitFor(() => expect(result.current.offer(bills)?.balance).toBe(912.34));
    expect(result.current.offer(own)).toBeNull();
    expect(paths()).toEqual(["GET /household/check-in"]);
  });

  it("asks nothing with no joint account the person fills in themselves", () => {
    for (const list of [
      [{ ...accounts[0], ownership: "sole" }],
      [{ ...accounts[0], connectionId: "bank" }],
    ]) {
      renderHook(() => useHouseholdCheckIn(true, "2026-12", list));
    }
    expect(paths()).toEqual([]);
  });

  it("offers nothing when the read fails: the switch off, in no household, or an outage", async () => {
    apiFetch.mockRejectedValueOnce(new BackendError("not-found", "/household/check-in", 404));
    const { result } = renderHook(() => useHouseholdCheckIn(true, "2026-12", accounts));
    await waitFor(() => expect(paths()).toHaveLength(1));
    expect(result.current.offer(bills)).toBeNull();
    expect(result.current.failure).toBeNull();
  });

  it("saves a match, then shows what the household says", async () => {
    apiFetch
      .mockResolvedValueOnce(answer(false))
      .mockResolvedValueOnce({ accountId: MINE, ref: REF })
      .mockResolvedValueOnce(answer(true));
    const { result } = renderHook(() => useHouseholdCheckIn(true, "2026-12", accounts));
    await waitFor(() => expect(result.current.offer(bills)).toMatchObject({ matched: null }));
    await act(async () => expect(await result.current.match(MINE, REF)).toBe(true));
    expect(apiFetch.mock.calls[1]?.[1]).toMatchObject({
      method: "POST",
      body: { accountId: MINE, ref: REF },
    });
    expect(result.current.offer(bills)?.matched?.ref).toBe(REF);
  });

  it("says nothing changed only when the server refused; a lost reply that landed is no failure", async () => {
    const refused = new BackendError("not-found", "/household/account-matches", 404);
    const lost = new BackendError("unavailable", "/household/account-matches");
    for (const [error, after, kind] of [
      [refused, false, "failed"],
      [lost, false, "unconfirmed"],
      [lost, true, null],
    ] as const) {
      apiFetch.mockReset();
      apiFetch
        .mockResolvedValueOnce(answer(false))
        .mockRejectedValueOnce(error)
        .mockResolvedValueOnce(answer(after));
      const { result, unmount } = renderHook(() => useHouseholdCheckIn(true, "2026-12", accounts));
      await waitFor(() => expect(result.current.offer(bills)).not.toBeNull());
      await act(async () => expect(await result.current.match(MINE, REF)).toBe(kind === null));
      expect(result.current.failure).toEqual(kind ? { accountId: MINE, kind } : null);
      unmount();
    }
  });

  it("offers nothing from an old answer: when the read after a match fails, or on reopening", async () => {
    apiFetch
      .mockResolvedValueOnce(answer(true))
      .mockResolvedValueOnce({ accountId: MINE, ref: null })
      .mockRejectedValueOnce(new BackendError("not-found", "/household/check-in", 404));
    const { result, rerender } = renderHook(
      ({ open }) => useHouseholdCheckIn(open, "2026-12", accounts),
      { initialProps: { open: true } },
    );
    await waitFor(() => expect(result.current.offer(bills)).not.toBeNull());
    await act(async () => void (await result.current.match(MINE, null)));
    expect(result.current.offer(bills)).toBeNull();

    rerender({ open: false });
    apiFetch.mockResolvedValueOnce(answer(true)).mockReturnValueOnce(new Promise(() => {}));
    rerender({ open: true });
    await waitFor(() => expect(result.current.offer(bills)).not.toBeNull());
    rerender({ open: false });
    rerender({ open: true });
    expect(result.current.offer(bills)).toBeNull();
  });

  it("a match that was not saved is not mentioned again on reopening", async () => {
    const gone = new BackendError("not-found", "/household/check-in", 404);
    apiFetch.mockResolvedValueOnce(answer(false)).mockRejectedValue(gone);
    const { result, rerender } = renderHook(
      ({ open }) => useHouseholdCheckIn(open, "2026-12", accounts),
      { initialProps: { open: true } },
    );
    await waitFor(() => expect(result.current.offer(bills)).not.toBeNull());
    await act(async () => void (await result.current.match(MINE, REF)));
    expect(result.current.failure).toEqual({ accountId: MINE, kind: "failed" });
    rerender({ open: false });
    rerender({ open: true });
    expect(result.current.failure).toBeNull();
    await waitFor(() => expect(paths()).toHaveLength(4));
    expect(result.current.failure).toBeNull();
  });
});
