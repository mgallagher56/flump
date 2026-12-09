import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { EMPLOYED, IDS, SELF_EMPLOYED, SHARES_DIFFER, taxRecord } from "./selfAssessmentTestData";
import { useMtdNoticePosition } from "./useMtdNoticePosition";

async function renderMtdHook(
  routes: Record<string, FakeRoute>,
  { online = true, today = "2026-11-25" }: { online?: boolean; today?: string } = {},
) {
  const api = fakeApi(routes);
  const wrapper = ({ children }: { children: ReactNode }) =>
    withApi(<>{children}</>, api.client).ui;
  const hook = await renderHook(() => useMtdNoticePosition({ online, today }), { wrapper });
  return { api, ...hook };
}

describe("useMtdNoticePosition", () => {
  it("returns unknown for a self-employed user below the threshold without reading /accounts", async () => {
    const { api, result } = await renderMtdHook({
      "GET /user-profile": () => SELF_EMPLOYED,
      "GET /tax-records": () => [
        taxRecord({ id: IDS.trading, amount: 1000, frequency: "one-off", date: "2026-06-01" }),
      ],
    });
    await waitFor(() => {
      expect(result.current).toEqual({ kind: "unknown" });
    });
    expect(api.calls.some((c) => c.path === "/accounts")).toBe(false);
  });

  it("returns over when qualifying income in a measured year exceeds the threshold", async () => {
    const { result } = await renderMtdHook({
      "GET /user-profile": () => SELF_EMPLOYED,
      "GET /tax-records": () => [
        taxRecord({
          id: IDS.trading,
          amount: 55_000,
          frequency: "annual",
          date: "2024-04-06",
        }),
      ],
    });
    await waitFor(() => {
      expect(result.current.kind).toBe("over");
    });
    if (result.current.kind === "over") {
      expect(result.current.check.threshold.measuredTaxYear).toBe("2024/25");
      expect(result.current.check.recordedQualifyingIncomeGbp).toBe(55_000);
    }
  });

  it("reads /accounts when rental records are present and uses property shares", async () => {
    const { api, result } = await renderMtdHook({
      "GET /user-profile": () => EMPLOYED,
      "GET /tax-records": () => SHARES_DIFFER.records,
      "GET /accounts": () => SHARES_DIFFER.accounts,
    });
    await waitFor(() => {
      expect(result.current).toEqual({ kind: "unknown" });
    });
    expect(api.calls.some((c) => c.path === "/accounts")).toBe(true);
  });

  it("returns none when not self-employed and no self-employed or rental records exist", async () => {
    const { api, result } = await renderMtdHook({
      "GET /user-profile": () => EMPLOYED,
      "GET /tax-records": () => [],
    });
    await waitFor(() => {
      expect(api.calls.length).toBeGreaterThanOrEqual(2);
    });
    expect(result.current).toEqual({ kind: "none" });
  });

  it.each([
    [
      "tax-records fails",
      {
        "GET /user-profile": () => SELF_EMPLOYED,
        "GET /tax-records": () => fail("unavailable", 503),
      },
    ],
    [
      "user-profile fails",
      {
        "GET /user-profile": () => fail("unavailable", 503),
        "GET /tax-records": () => [],
      },
    ],
    [
      "accounts fails with rental records",
      {
        "GET /user-profile": () => EMPLOYED,
        "GET /tax-records": () => SHARES_DIFFER.records,
        "GET /accounts": () => fail("unavailable", 503),
      },
    ],
  ])("returns none silently when %s", async (_label, routes) => {
    const { result } = await renderMtdHook(routes);
    await waitFor(() => {
      expect(result.current).toEqual({ kind: "none" });
    });
  });

  it("returns none and makes no requests when offline", async () => {
    const { api, result } = await renderMtdHook(
      {
        "GET /user-profile": () => SELF_EMPLOYED,
        "GET /tax-records": () => [],
      },
      { online: false },
    );
    expect(result.current).toEqual({ kind: "none" });
    expect(api.calls).toEqual([]);
  });
});
