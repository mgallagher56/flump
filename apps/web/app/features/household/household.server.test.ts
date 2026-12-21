// @vitest-environment node
import type {
  HouseholdResponse,
  HouseholdRetirementResponse,
  HouseholdViewResponse,
} from "@flump/api-contract";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backendFetch =
  vi.fn<
    (
      endpoint: string,
    ) => Promise<HouseholdResponse | HouseholdViewResponse | HouseholdRetirementResponse>
  >();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (endpoint: string) => backendFetch(endpoint),
}));

import { BackendError } from "~/services/backend-error";
import { loadHouseholdPageView, loadHouseholdRetirement } from "./household.server";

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
    };
    backendFetch
      .mockResolvedValueOnce({
        household: {
          sharesJointSummary: false,
          withName: "Sam",
          sharesRetirementEstimate: false,
          sharesIncomeComparison: false,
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
        },
        invitation: null,
      })
      .mockRejectedValueOnce(new BackendError("server", "/household/retirement", 500));

    expect(await loadHouseholdRetirement("token")).toEqual({ withName: "Sam", retirement: null });
  });
});
