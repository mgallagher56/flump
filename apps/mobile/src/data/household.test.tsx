import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { ApiProvider } from "./ApiProvider";
import { fail, fakeApi, testQueryClient } from "./fakeApi";
import {
  fetchHouseholdHigherIncome,
  fetchHouseholdMembership,
  useHouseholdHigherIncome,
} from "./household";

const member = {
  sharesJointSummary: false,
  withName: "Sam",
  sharesRetirementEstimate: true,
  sharesIncomeComparison: false,
  currenciesDiffer: false,
};

describe("fetchHouseholdMembership (E34 C7): fails closed", () => {
  it("gives the person's own membership", async () => {
    const api = fakeApi({
      "GET /household": () => ({ household: member, invitation: null }),
    });
    expect(await fetchHouseholdMembership(api.client)).toEqual(member);
  });

  it("an older backend with no sharing fields reads as not sharing", async () => {
    const api = fakeApi({
      "GET /household": () => ({
        household: { sharesJointSummary: true, withName: null },
        invitation: null,
      }),
    });
    expect(await fetchHouseholdMembership(api.client)).toEqual({
      sharesJointSummary: true,
      withName: null,
      sharesRetirementEstimate: false,
      sharesIncomeComparison: false,
      currenciesDiffer: false,
    });
  });

  it.each([
    ["in no household", () => ({ household: null, invitation: null })],
    ["404, the backend's switch off", () => fail("not-found", 404)],
    ["an outage", () => fail("unavailable", 503)],
    ["an answer out of step", () => ({ household: { withName: 3 }, invitation: null })],
  ])("%s is null", async (_name, route) => {
    expect(await fetchHouseholdMembership(fakeApi({ "GET /household": route }).client)).toBeNull();
  });

  it("no API client is null", async () => {
    expect(await fetchHouseholdMembership(null)).toBeNull();
  });
});

describe("fetchHouseholdHigherIncome (E34 C6): one of three words, fails closed", () => {
  const PATH = "GET /household/child-benefit-charge";

  it.each(["you", "other", "equal", null] as const)("gives the answer %s", async (higherIncome) => {
    const api = fakeApi({ [PATH]: () => ({ higherIncome, taxYear: "2026/27" }) });
    expect(await fetchHouseholdHigherIncome(api.client)).toBe(higherIncome);
  });

  it.each([
    ["404, in no household or the switch off", () => fail("not-found", 404)],
    ["an outage", () => fail("unavailable", 503)],
    ["a word it does not know", () => ({ higherIncome: "both", taxYear: "2026/27" })],
  ])("%s is null", async (_name, route) => {
    expect(await fetchHouseholdHigherIncome(fakeApi({ [PATH]: route }).client)).toBeNull();
  });

  it("no API client is null", async () => {
    expect(await fetchHouseholdHigherIncome(null)).toBeNull();
  });
});

describe("useHouseholdHigherIncome (E34 C6)", () => {
  it("drops an answer already read once the connection is lost (enabled turns false)", async () => {
    const api = fakeApi({
      "GET /household": () => ({ household: member, invitation: null }),
      "GET /household/child-benefit-charge": () => ({ higherIncome: "other", taxYear: "2026/27" }),
    });
    const queryClient = testQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ApiProvider client={api.client} queryClient={queryClient}>
        {children}
      </ApiProvider>
    );
    const { result, rerender } = await renderHook(
      ({ enabled }: { enabled: boolean }) => useHouseholdHigherIncome({ enabled }),
      { wrapper, initialProps: { enabled: true } },
    );
    await waitFor(() => expect(result.current).toBe("other"));
    await rerender({ enabled: false });
    expect(result.current).toBeNull();
  });
});
