// @vitest-environment node
import type {
  HouseholdBudgetResponse,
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
      opts?: { timeoutMs?: number; retries?: number; method?: string; body?: unknown },
    ) => Promise<
      | HouseholdResponse
      | HouseholdViewResponse
      | HouseholdRetirementResponse
      | HouseholdChildBenefitChargeResponse
      | HouseholdBudgetResponse
      | { line: string; shared: boolean }
      | { accountId: string; includesPast: boolean }
    >
  >();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (
    endpoint: string,
    opts?: { timeoutMs?: number; retries?: number; method?: string; body?: unknown },
  ) => backendFetch(endpoint, opts),
}));

import { BackendError } from "~/services/backend-error";
import { HOUSEHOLD_INTENT } from "./household";
import type { HouseholdIntent } from "./household";
import {
  householdAction,
  loadAccountShared,
  loadHouseholdHigherIncome,
  loadHouseholdPageView,
  loadHouseholdBudget,
  loadHouseholdRetirement,
  loadHouseholdSettings,
} from "./household.server";

/** An extra on a page never holds it up: a short wait, asked once. */
const ONE_SHORT_TRY = expect.objectContaining({ timeoutMs: 2000, retries: 0 });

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
          pastBalancesAccountIds: [],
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
          pastBalancesAccountIds: [],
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
      beforeBothRetired: null,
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
          pastBalancesAccountIds: [],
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
          pastBalancesAccountIds: [],
        },
        invitation: null,
      })
      .mockRejectedValueOnce(new BackendError("server", "/household/retirement", 500));

    expect(await loadHouseholdRetirement("token")).toEqual({ withName: "Sam", retirement: null });
  });
});

/** A member's household whose budget read answers as given; every other read fails. */
const memberReads =
  (membership: HouseholdResponse, budgetAnswer: () => Promise<HouseholdBudgetResponse>) =>
  (path: string): Promise<HouseholdResponse | HouseholdBudgetResponse> => {
    if (path === "/household") {
      return Promise.resolve(membership);
    }
    return path === "/household/budget"
      ? budgetAnswer()
      : Promise.reject(new BackendError("server", path, 500));
  };

describe("the shared budget (E34 C5)", () => {
  const MEMBER: HouseholdResponse = {
    household: {
      sharesJointSummary: false,
      withName: "Sam",
      sharesRetirementEstimate: false,
      sharesIncomeComparison: false,
      currenciesDiffer: false,
      sharedAccountIds: [],
      pastBalancesAccountIds: [],
    },
    invitation: null,
  };
  const budget: HouseholdBudgetResponse = {
    lines: [],
    categories: [],
    totalMonthly: 0,
    countsJointLines: false,
    breathingRoom: null,
    breathingRoomMissing: "both",
    conversion: null,
    yours: [
      {
        line: "housing",
        name: "Rent",
        category: "housing",
        joint: false,
        monthly: 900,
        currency: "GBP",
        severalCurrencies: false,
        shared: false,
      },
    ],
  };

  beforeEach(() => {
    backendFetch.mockReset();
  });

  it("is null when the switch is off, the probe fails or there is no household (fail closed)", async () => {
    for (const status of [404, 500]) {
      backendFetch.mockRejectedValueOnce(new BackendError("server", "/household", status));
      expect(await loadHouseholdBudget("token")).toBeNull();
    }
    backendFetch.mockResolvedValueOnce({ household: null, invitation: null });
    expect(await loadHouseholdBudget("token")).toBeNull();
    expect(backendFetch.mock.calls.map((c) => c[0])).toEqual(Array(3).fill("/household"));
  });

  it("gives a member the household budget, or budget: null when it could not be read", async () => {
    backendFetch.mockResolvedValueOnce(MEMBER).mockResolvedValueOnce(budget);
    expect(await loadHouseholdBudget("token")).toEqual({ withName: "Sam", budget });
    expect(backendFetch.mock.calls.map((c) => c[0])).toEqual(["/household", "/household/budget"]);
    // An extra on the person's own page: a slow answer never holds Budget up.
    expect(backendFetch.mock.calls.map((c) => c[1])).toEqual([ONE_SHORT_TRY, ONE_SHORT_TRY]);
    backendFetch
      .mockResolvedValueOnce(MEMBER)
      .mockRejectedValueOnce(new BackendError("server", "/household/budget", 500));
    expect(await loadHouseholdBudget("token")).toEqual({ withName: "Sam", budget: null });
  });

  it("Settings gets the person's own lines only, and still shows when they cannot be read", async () => {
    backendFetch.mockImplementation(memberReads(MEMBER, () => Promise.resolve(budget)));
    expect((await loadHouseholdSettings("token"))?.shareableBudgetLines).toEqual(budget.yours);
    backendFetch.mockImplementation(
      memberReads(MEMBER, () =>
        Promise.reject(new BackendError("server", "/household/budget", 500)),
      ),
    );
    expect(await loadHouseholdSettings("token")).toMatchObject({ shareableBudgetLines: null });
  });

  it("the share intent sends one line and a choice", async () => {
    backendFetch.mockResolvedValueOnce({ line: "housing", shared: true });
    const form = new FormData();
    form.set("line", "housing");
    form.set("shared", "true");
    await householdAction(
      new Request("https://app.flump.example/app/settings", { method: "POST" }),
      "token",
      HOUSEHOLD_INTENT.shareBudgetLine,
      form,
    );
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/household/shared-budget-lines");
    expect(backendFetch.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      body: { line: "housing", shared: true },
    });
  });
});

/** Sends one household intent with these form fields. */
const send = (intent: HouseholdIntent, fields: Record<string, string>) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    form.set(name, value);
  }
  return householdAction(
    new Request("https://app.flump.example/app/settings", { method: "POST" }),
    "token",
    intent,
    form,
  );
};

/** The server's 403, with its code when it gives one. */
const refused = (code?: string) =>
  Object.assign(new BackendError("forbidden", "/household/shared-accounts", 403), { code });

describe("householdAction: past balances and an old sign-in", () => {
  const ACCOUNT = "22222222-2222-4222-8222-222222222222";
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it.each([
    ["true", true],
    ["false", false],
    ["yes", false],
  ])("includesPast %s is sent as %s", async (sent, includesPast) => {
    backendFetch.mockResolvedValueOnce({ accountId: ACCOUNT, includesPast });
    const answer = await send(HOUSEHOLD_INTENT.includePastBalances, {
      accountId: ACCOUNT,
      includesPast: sent,
    });
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/household/shared-accounts/past-balances");
    expect(backendFetch.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      body: { accountId: ACCOUNT, includesPast },
    });
    expect(answer).toMatchObject({ data: { accountId: ACCOUNT, includesPast } });
  });

  it("a 403 for an old sign-in offers signing in again; any other 403 does not", async () => {
    backendFetch.mockRejectedValueOnce(refused("recent_login_required"));
    expect(
      await send(HOUSEHOLD_INTENT.shareAccount, { accountId: ACCOUNT, shared: "true" }),
    ).toMatchObject({
      data: {
        success: false,
        error: "For your security, sign in again, then try again.",
        signInAgain: true,
      },
      init: { status: 403 },
    });
    backendFetch.mockRejectedValueOnce(refused());
    const other = await send(HOUSEHOLD_INTENT.shareAccount, { accountId: ACCOUNT, shared: "true" });
    expect(other).not.toHaveProperty("data.signInAgain");
  });
});

/** A member's own answer, sharing these accounts of theirs. */
const memberSharing = (sharedAccountIds: Array<string> | null): HouseholdResponse => ({
  household: {
    sharesJointSummary: false,
    withName: "Sam",
    sharesRetirementEstimate: false,
    sharesIncomeComparison: false,
    currenciesDiffer: false,
    sharedAccountIds,
    pastBalancesAccountIds: [],
  },
  invitation: null,
});

describe("loadAccountShared", () => {
  beforeEach(() => {
    backendFetch.mockReset();
  });

  it.each([
    ["shared", memberSharing(["a1", "a2"]), true],
    ["not shared", memberSharing(["a2"]), false],
    ["not known", memberSharing(null), false],
    ["in no household", { household: null, invitation: null }, false],
  ])("an account that is %s", async (_, state, expected) => {
    backendFetch.mockResolvedValueOnce(state);
    expect(await loadAccountShared("token", "a1")).toBe(expected);
    expect(backendFetch.mock.calls.map((c) => c[1])).toEqual([ONE_SHORT_TRY]);
  });

  it("is false when the household switch is off (404) or the read fails", async () => {
    backendFetch.mockRejectedValueOnce(new BackendError("not-found", "/household", 404));
    expect(await loadAccountShared("token", "a1")).toBe(false);
    backendFetch.mockRejectedValueOnce(new BackendError("server", "/household", 500));
    expect(await loadAccountShared("token", "a1")).toBe(false);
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
      pastBalancesAccountIds: [],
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
    expect(backendFetch.mock.calls.map((c) => c[1])).toEqual([ONE_SHORT_TRY, ONE_SHORT_TRY]);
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
    sharesJointSummary: false,
    withName: "Sam",
    sharesRetirementEstimate: true,
    sharesIncomeComparison: true,
    currenciesDiffer: true,
    sharedAccountIds,
    pastBalancesAccountIds: [],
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

  it("reads the shared budget, which comes converted", async () => {
    const budget = { lines: [], yours: [] };
    answer(["/household", stateWith([])], ["/household/budget", budget]);
    expect(await loadHouseholdBudget("token")).toEqual({ withName: "Sam", budget });
  });

  it("gives the person's own budget line switches, so they can see and stop their sharing", async () => {
    const yours = [{ line: "housing", name: "Rent", monthly: 900, currency: "EUR", shared: true }];
    answer(["/household", stateWith([])], ["/household/budget", { totalMonthly: null, yours }]);
    expect((await loadHouseholdSettings("token"))?.shareableBudgetLines).toEqual(yours);
  });

  it("still shows what the person shares when there is no exchange rate, so they can stop", async () => {
    answer(
      ["/household", stateWith([OWN_ID])],
      ["/household/view", noRates("/household/view")],
      ["/household/budget", { totalMonthly: null, yours: [] }],
    );
    const settings = await loadHouseholdSettings("token", undefined, [
      { id: OWN_ID, name: "Mine", type: "Current", balance: 10 },
      { id: "other-one", name: "Not shared", type: "Current", balance: 20 },
    ]);
    expect(settings?.shareableAccounts?.map((a) => [a.name, a.shared])).toEqual([
      ["Mine", true],
      ["Not shared", false],
    ]);
  });
});
