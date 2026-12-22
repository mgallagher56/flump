import type { HouseholdChildBenefitChargeResponse } from "@flump/api-contract";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

type Answer = Pick<HouseholdChildBenefitChargeResponse, "higherIncome">;
type Membership = { household: { withName: string } | null };
const apiFetch = vi.fn<(path: string) => Promise<Answer | Membership>>();
vi.mock("~/services/api-client", () => ({ apiFetch: (path: string) => apiFetch(path) }));

const { useHouseholdHigherIncome } = await import("./useHouseholdHigherIncome");

const paths = () => apiFetch.mock.calls.map(([path]) => path);
const inHousehold = { household: { withName: "Sam" } };

describe("useHouseholdHigherIncome", () => {
  beforeEach(() => apiFetch.mockReset());

  it("asks nothing until told to, then gives the household's answer", async () => {
    apiFetch.mockResolvedValueOnce(inHousehold).mockResolvedValueOnce({ higherIncome: "other" });
    const { result, rerender } = renderHook(({ ask }) => useHouseholdHigherIncome(ask), {
      initialProps: { ask: false },
    });
    expect(result.current).toBe("checking");
    expect(paths()).toEqual([]);
    rerender({ ask: true });
    expect(result.current).toBe("checking");
    await waitFor(() => expect(result.current).toBe("other"));
    expect(paths()).toEqual(["/household", "/household/child-benefit-charge"]);
  });

  it("stops at the first read for someone in no household", async () => {
    apiFetch.mockResolvedValueOnce({ household: null });
    const { result } = renderHook(() => useHouseholdHigherIncome(true));
    await waitFor(() => expect(result.current).toBeNull());
    expect(paths()).toEqual(["/household"]);
  });

  it("gives no answer when a read fails, so the section never waits for good", async () => {
    apiFetch.mockResolvedValueOnce(inHousehold).mockRejectedValueOnce(new Error("timed out"));
    const { result } = renderHook(() => useHouseholdHigherIncome(true));
    await waitFor(() => expect(result.current).toBeNull());
  });
});
