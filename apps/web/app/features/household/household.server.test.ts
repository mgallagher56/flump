// @vitest-environment node
import type {
  HouseholdChildBenefitChargeResponse,
  HouseholdResponse,
  HouseholdRetirementResponse,
  HouseholdViewResponse,
} from "@flump/api-contract";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backendFetch =
  vi.fn<
    (
      endpoint: string,
      opts?: { timeoutMs?: number },
    ) => Promise<
      | HouseholdResponse
      | HouseholdViewResponse
      | HouseholdRetirementResponse
      | HouseholdChildBenefitChargeResponse
    >
  >();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (endpoint: string, opts?: { timeoutMs?: number }) => backendFetch(endpoint, opts),
}));

import { BackendError } from "~/services/backend-error";
import {
  loadHouseholdHigherIncome,
  loadHouseholdPageView,
  loadHouseholdRetirement,
  loadHouseholdSettings,
} from "./household.server";

describe("loadHouseholdPageView", () => {
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it("returns null when the household switch is off (404) or fails (fail closed)", async () => {
    backendFetch.mockRejectedValueOnce(new BackendError("not-found", "/household", 404));
    expect(await loadHouseholdPageView("token")).toBeNull();
    expect(backendFetch).toHaveBeenCalledTimes(1);

    backendFetch.mockRejectedValueOnce(new BackendError("server", "/household", 500));
    expect(await loadHouseholdPageView("token")).toBeNull();
  });

  it("returns null when the user is not in a household", async () => {
    backendFetch.mockResolvedValueOnce({ household: null, invitation: null });
    expect(await loadHouseholdPageView("token")).toBeNull();
    expect(backendFetch).toHaveBeenCalledTimes(1);
  });

  it("returns withName and GET /household/view data for a household member", async () => {
    const view = {
      accounts: [],
      netWorth: { netWorth: 0, totalAssets: 0, totalLiabilities: 0 },
      netWorthHistory: [],
      conversion: null,
    };
    backendFetch
      .mockResolvedValueOnce({
        household: {
          sharesJointSummary: false,
          withName: "Sam",
          sharesRetirementEstimate: false,
          sharesIncomeComparison: false,
          currenciesDiffer: false,
          sharedAccountIds: null,
        },
        invitation: null,
      })
      .mockResolvedValueOnce(view);

    expect(await loadHouseholdPageView("token")).toEqual({ withName: "Sam", view });
    expect(backendFetch.mock.calls.map((c) => c[0])).toEqual(["/household", "/household/view"]);
  });

  it("returns view: null when GET /household/view fails for a household member", async () => {
    backendFetch
      .mockResolvedValueOnce({
        household: {
          sharesJointSummary: false,
          withName: "Sam",
          sharesRetirementEstimate: false,
          sharesIncomeComparison: false,
          currenciesDiffer: false,
          sharedAccountIds: null,
        },
        invitation: null,
      })
      .mockRejectedValueOnce(new BackendError("server", "/household/view", 500));

    expect(await loadHouseholdPageView("token")).toEqual({ withName: "Sam", view: null });
  });
});

describe("loadHouseholdRetirement", () => {
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it("returns null when the household switch is off (404) or fails (fail closed)", async () => {
    backendFetch.mockRejectedValueOnce(new BackendError("not-found", "/household", 404));
    expect(await loadHouseholdRetirement("token")).toBeNull();
    expect(backendFetch).toHaveBeenCalledTimes(1);

    backendFetch.mockRejectedValueOnce(new BackendError("server", "/household", 500));
    expect(await loadHouseholdRetirement("token")).toBeNull();
  });

  it("returns null when the user is not in a household", async () => {
    backendFetch.mockResolvedValueOnce({ household: null, invitation: null });
    expect(await loadHouseholdRetirement("token")).toBeNull();
    expect(backendFetch).toHaveBeenCalledTimes(1);
  });

  it("returns withName and GET /household/retirement data for a household member", async () => {
    const retirement: HouseholdRetirementResponse = {
      members: [],
      combined: null,
      target: null,
    };
    backendFetch
      .mockResolvedValueOnce({
        household: {
          sharesJointSummary: false,
          withName: "Sam",
          sharesRetirementEstimate: false,
          sharesIncomeComparison: false,
          currenciesDiffer: false,
          sharedAccountIds: null,
        },
        invitation: null,
      })
      .mockResolvedValueOnce(retirement);

    expect(await loadHouseholdRetirement("token")).toEqual({ withName: "Sam", retirement });
    expect(backendFetch.mock.calls.map((c) => c[0])).toEqual([
      "/household",
      "/household/retirement",
    ]);
  });

  it("returns retirement: null when GET /household/retirement fails for a household member", async () => {
    backendFetch
      .mockResolvedValueOnce({
        household: {
          sharesJointSummary: false,
          withName: "Sam",
          sharesRetirementEstimate: false,
          sharesIncomeComparison: false,
          currenciesDiffer: false,
          sharedAccountIds: null,
        },
        invitation: null,
      })
      .mockRejectedValueOnce(new BackendError("server", "/household/retirement", 500));

    expect(await loadHouseholdRetirement("token")).toEqual({ withName: "Sam", retirement: null });
  });
});

describe("loadHouseholdHigherIncome", () => {
  const MEMBER: HouseholdResponse = {
    household: {
      sharesJointSummary: false,
      withName: "Sam",
      sharesRetirementEstimate: false,
      sharesIncomeComparison: true,
      currenciesDiffer: false,
      sharedAccountIds: null,
    },
    invitation: null,
  };

  beforeEach(() => {
    backendFetch.mockReset();
  });

  it("returns null when the household switch is off (404) or fails (fail closed)", async () => {
    backendFetch.mockRejectedValueOnce(new BackendError("not-found", "/household", 404));
    expect(await loadHouseholdHigherIncome("token")).toBeNull();
    expect(backendFetch).toHaveBeenCalledTimes(1);

    backendFetch.mockRejectedValueOnce(new BackendError("server", "/household", 500));
    expect(await loadHouseholdHigherIncome("token")).toBeNull();
    expect(backendFetch).toHaveBeenCalledTimes(2);
  });

  it("returns null without asking for the answer when the user is not in a household", async () => {
    backendFetch.mockResolvedValueOnce({ household: null, invitation: null });
    expect(await loadHouseholdHigherIncome("token")).toBeNull();
    expect(backendFetch.mock.calls.map((c) => c[0])).toEqual(["/household"]);
  });

  it.each(["you", "other", "equal", null] as const)(
    "returns the backend's answer %s for a household member",
    async (higherIncome) => {
      backendFetch
        .mockResolvedValueOnce(MEMBER)
        .mockResolvedValueOnce({ higherIncome, taxYear: "2026/27" });
      expect(await loadHouseholdHigherIncome("token")).toBe(higherIncome);
      expect(backendFetch.mock.calls.map((c) => c[0])).toEqual([
        "/household",
        "/household/child-benefit-charge",
      ]);
    },
  );

  it("gives each read a 2 second limit, so a slow backend cannot hold the public page", async () => {
    backendFetch
      .mockResolvedValueOnce(MEMBER)
      .mockResolvedValueOnce({ higherIncome: "you", taxYear: "2026/27" });
    await loadHouseholdHigherIncome("token");
    expect(backendFetch.mock.calls.map((c) => c[1]?.timeoutMs)).toEqual([2000, 2000]);
  });

  it("returns null when GET /household/child-benefit-charge fails", async () => {
    backendFetch
      .mockResolvedValueOnce(MEMBER)
      .mockRejectedValueOnce(new BackendError("server", "/household/child-benefit-charge", 500));
    expect(await loadHouseholdHigherIncome("token")).toBeNull();
  });
});

const OWN_ID = "11111111-1111-4111-8111-111111111111";
const stateWith = (sharedAccountIds: Array<string> | null): HouseholdResponse => ({
  household: {
    sharesJointSummary: true,
    withName: "Sam",
    sharesRetirementEstimate: true,
    sharesIncomeComparison: true,
    currenciesDiffer: true,
    sharedAccountIds,
  },
  invitation: null,
});
const noRates = (path: string) =>
  Object.assign(new BackendError("unavailable", path, 503), {
    code: "household_rates_unavailable",
  });
/** Answers each path as given; an error is thrown. */
const answer = (...answers: Array<[path: string, value: unknown]>) =>
  backendFetch.mockImplementation(async (path: string) => {
    const found = new Map(answers).get(path);
    if (found instanceof Error) {
      throw found;
    }
    return found;
  });

describe("a household in two currencies", () => {
  beforeEach(() => backendFetch.mockReset());

  it("reads the household view, which comes converted", async () => {
    const view = { accounts: [], netWorthHistory: [], conversion: null };
    answer(["/household", stateWith([])], ["/household/view", view]);
    expect(await loadHouseholdPageView("token")).toEqual({ withName: "Sam", view });
  });

  it("says when there is no exchange rate, and only for that refusal", async () => {
    answer(["/household", stateWith([])], ["/household/view", noRates("/household/view")]);
    expect(await loadHouseholdPageView("token")).toEqual({
      withName: "Sam",
      view: null,
      ratesUnavailable: true,
    });
    answer(
      ["/household", stateWith([])],
      ["/household/view", new BackendError("unavailable", "/household/view", 503)],
    );
    expect(await loadHouseholdPageView("token")).toEqual({ withName: "Sam", view: null });
  });

  it("asks for no retirement figures and passes the reason on", async () => {
    answer(["/household", stateWith([])]);
    expect(await loadHouseholdRetirement("token")).toEqual({
      withName: "Sam",
      retirement: null,
      currenciesDiffer: true,
    });
    expect(backendFetch.mock.calls.map((c) => c[0])).toEqual(["/household"]);
  });

  it("still shows what the person shares when there is no exchange rate, so they can stop", async () => {
    answer(
      ["/household", stateWith([OWN_ID])],
      ["/household/joint-summary", noRates("/household/joint-summary")],
      ["/household/view", noRates("/household/view")],
    );
    const settings = await loadHouseholdSettings("token", undefined, [
      { id: OWN_ID, name: "Mine", type: "Current", balance: 10 },
      { id: "other-one", name: "Not shared", type: "Current", balance: 20 },
    ]);
    expect(settings?.ratesUnavailable).toBe(true);
    expect(settings?.jointSummary).toBeNull();
    expect(settings?.shareableAccounts?.map((a) => [a.name, a.shared])).toEqual([
      ["Mine", true],
      ["Not shared", false],
    ]);
  });
});
