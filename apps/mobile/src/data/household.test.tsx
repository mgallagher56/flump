import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { ApiProvider } from "./ApiProvider";
import { fail, fakeApi, testQueryClient } from "./fakeApi";
import {
  fetchHouseholdHigherIncome,
  fetchHouseholdMembership,
  useHouseholdBudget,
  useHouseholdChildBenefit,
  useHouseholdMembership,
  useLeaveHousehold,
} from "./household";
import { queryKeys } from "./queryKeys";

const member = {
  sharesJointSummary: false,
  withName: "Sam",
  sharesRetirementEstimate: true,
  sharesIncomeComparison: false,
  currenciesDiffer: false,
  sharedAccountIds: null,
  pastBalancesAccountIds: [],
};

describe("fetchHouseholdMembership (E34 C7)", () => {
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
      sharedAccountIds: null,
      pastBalancesAccountIds: [],
    });
  });

  it.each([
    ["in no household", () => ({ household: null, invitation: null })],
    ["404, the backend's switch off", () => fail("not-found", 404)],
  ])("%s is null", async (_name, route) => {
    expect(await fetchHouseholdMembership(fakeApi({ "GET /household": route }).client)).toBeNull();
  });

  it.each([
    ["an outage", () => fail("unavailable", 503)],
    ["an answer out of step", () => ({ household: { withName: 3 }, invitation: null })],
  ])("%s is a failure, never an answer of none", async (_name, route) => {
    const { client } = fakeApi({ "GET /household": route });
    await expect(fetchHouseholdMembership(client)).rejects.toThrow();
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

const CHARGE = "/household/child-benefit-charge";
const SHARING = "/household/income-comparison-sharing";

/** The hook against a backend that keeps the person's own switch and answers "other" while on. */
async function childBenefit(startsOn: boolean, over: Parameters<typeof fakeApi>[0] = {}) {
  let shares = startsOn;
  const api = fakeApi({
    "GET /household": () => ({
      household: { ...member, sharesIncomeComparison: shares },
      invitation: null,
    }),
    [`GET ${CHARGE}`]: () => ({ higherIncome: shares ? "other" : null, taxYear: "2026/27" }),
    [`POST ${SHARING}`]: (body) => {
      shares = JSON.stringify(body) === JSON.stringify({ shares: true });
      return { sharesIncomeComparison: shares };
    },
    ...over,
  });
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiProvider client={api.client} queryClient={queryClient}>
      {children}
    </ApiProvider>
  );
  const hook = await renderHook(
    ({ enabled }: { enabled: boolean }) => useHouseholdChildBenefit({ enabled }),
    { wrapper, initialProps: { enabled: true } },
  );
  await waitFor(() => expect(hook.result.current.sharing).not.toBeNull());
  const asked = (path: string) => api.calls.filter((c) => c.path === path);
  const change = (next: boolean) =>
    act(async () => hook.result.current.sharing?.onShareChange(next));
  return { ...hook, asked, change, queryClient };
}

describe("useHouseholdChildBenefit (E34 C6)", () => {
  it("drops the answer and the switch once the connection is lost (enabled turns false)", async () => {
    const { result, rerender } = await childBenefit(true);
    await waitFor(() => expect(result.current.higherIncome).toBe("other"));
    await rerender({ enabled: false });
    expect(result.current).toEqual({ higherIncome: null, waiting: false, sharing: null });
  });

  it("switched off: the charge is not asked; switching on saves the choice, then asks", async () => {
    const { result, asked, change } = await childBenefit(false);
    expect(result.current.sharing).toMatchObject({ shares: false });
    expect(asked(CHARGE)).toHaveLength(0);
    await change(true);
    await waitFor(() => expect(result.current.higherIncome).toBe("other"));
    expect(asked(SHARING).map((c) => [c.method, c.body])).toEqual([["POST", { shares: true }]]);
    expect(result.current.sharing).toMatchObject({ shares: true, failed: null });
  });

  it("switching off drops the answer, and back on asks again", async () => {
    const { result, asked, change } = await childBenefit(true);
    await waitFor(() => expect(result.current.higherIncome).toBe("other"));
    await change(false);
    await waitFor(() => expect(result.current.sharing?.shares).toBe(false));
    expect(result.current.higherIncome).toBeNull();
    expect(asked(CHARGE)).toHaveLength(1);
    await change(true);
    await waitFor(() => expect(result.current.higherIncome).toBe("other"));
    expect(asked(CHARGE)).toHaveLength(2);
  });

  it.each([true, false])(
    "two currencies in the household: the charge is not asked, and only a switch left on is offered (on: %s)",
    async (on) => {
      const api = fakeApi({
        "GET /household": () => ({
          household: { ...member, sharesIncomeComparison: on, currenciesDiffer: true },
          invitation: null,
        }),
      });
      const wrapper = ({ children }: { children: ReactNode }) => (
        <ApiProvider client={api.client} queryClient={queryClient}>
          {children}
        </ApiProvider>
      );
      const queryClient = testQueryClient();
      const { result } = await renderHook(() => useHouseholdChildBenefit({ enabled: true }), {
        wrapper,
      });
      // The hook itself, not the cache: the cache has the household before the hook has drawn it.
      await waitFor(() => {
        expect(result.current).toMatchObject({ higherIncome: null, waiting: false });
        expect(result.current.sharing?.shares).toBe(on ? true : undefined);
      });
      expect(api.calls.map((c) => c.path)).not.toContain(CHARGE);
    },
  );

  it("two currencies: once switched off, the switch stays for the rest of the visit", async () => {
    let on = true;
    const { result, change } = await childBenefit(true, {
      "GET /household": () => ({
        household: { ...member, sharesIncomeComparison: on, currenciesDiffer: true },
        invitation: null,
      }),
      [`POST ${SHARING}`]: () => {
        on = false;
        return { sharesIncomeComparison: false };
      },
    });
    await change(false);
    await waitFor(() => expect(result.current.sharing?.shares).toBe(false));
  });

  it("a refused save keeps the saved choice and says it failed", async () => {
    const { result, asked, change } = await childBenefit(false, {
      [`POST ${SHARING}`]: () => fail("client", 400),
    });
    await change(true);
    await waitFor(() => expect(result.current.sharing?.failed).toBe("failed"));
    expect(result.current.sharing?.shares).toBe(false);
    expect(asked(CHARGE)).toHaveLength(0);
  });

  it("a save that lands but loses its reply shows as saved, and asks the charge", async () => {
    let landed = false;
    const { result, change } = await childBenefit(false, {
      "GET /household": () => ({
        household: { ...member, sharesIncomeComparison: landed },
        invitation: null,
      }),
      [`POST ${SHARING}`]: () => {
        landed = true;
        return fail("unavailable");
      },
      [`GET ${CHARGE}`]: () => ({ higherIncome: "other", taxYear: "2026/27" }),
    });
    await change(true);
    await waitFor(() => expect(result.current.higherIncome).toBe("other"));
    expect(result.current.sharing).toMatchObject({ shares: true, failed: null });
  });

  it.each([
    ["a time-out", undefined],
    ["an outage", 503],
  ])("%s that may still land never says nothing has changed", async (_name, status) => {
    let shares = false;
    const { result, change, queryClient } = await childBenefit(false, {
      "GET /household": () => ({
        household: { ...member, sharesIncomeComparison: shares },
        invitation: null,
      }),
      [`POST ${SHARING}`]: () => fail("unavailable", status),
    });
    await change(true);
    await waitFor(() => expect(result.current.sharing?.failed).toBe("unconfirmed"));
    expect(result.current.sharing?.shares).toBe(false);

    // It lands late: the next read shows it, and the message goes with it.
    shares = true;
    await act(async () => queryClient.invalidateQueries({ queryKey: queryKeys.household() }));
    await waitFor(() => expect(result.current.sharing?.shares).toBe(true));
    expect(result.current.sharing?.failed).toBeNull();
  });

  it("a failed save whose choice cannot be read again is unconfirmed, not unchanged", async () => {
    let down = false;
    const { result, change } = await childBenefit(false, {
      "GET /household": () =>
        down ? fail("unavailable", 503) : { household: member, invitation: null },
      [`POST ${SHARING}`]: () => {
        down = true;
        return fail("unavailable");
      },
    });
    await change(true);
    await waitFor(() => expect(result.current.sharing?.failed).toBe("unconfirmed"));
  });

  it("a save refused because the household has ended takes the switch away", async () => {
    let ended = false;
    const { result, change } = await childBenefit(false, {
      "GET /household": () => ({ household: ended ? null : member, invitation: null }),
      [`POST ${SHARING}`]: () => {
        ended = true;
        return fail("not-found", 404);
      },
    });
    await change(true);
    await waitFor(() => expect(result.current.sharing).toBeNull());
  });

  it("a membership read from before the save cannot put the old choice back", async () => {
    let saved = false;
    let hold: Promise<void> | null = null;
    let release: (() => void) | undefined;
    const { result, change, queryClient } = await childBenefit(false, {
      "GET /household": async () => {
        const answer = {
          household: { ...member, sharesIncomeComparison: saved },
          invitation: null,
        };
        await hold;
        return answer;
      },
      [`POST ${SHARING}`]: () => {
        saved = true;
        hold = null;
        return { sharesIncomeComparison: true };
      },
    });
    hold = new Promise((resolve) => {
      release = resolve;
    });
    await act(async () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.household() }).catch(() => undefined);
    });
    await change(true);
    await act(async () => release?.());
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(queryClient.getQueryData(queryKeys.household())).toMatchObject({
      sharesIncomeComparison: true,
    });
    await waitFor(() => expect(result.current.sharing?.shares).toBe(true));
  });
});

describe("useHouseholdMembership", () => {
  it("a later failed read gives no membership, says it failed, and remembers there was one", async () => {
    let down = false;
    const api = fakeApi({
      "GET /household": () =>
        down ? fail("unavailable", 503) : { household: member, invitation: null },
    });
    const queryClient = testQueryClient();
    const { result } = await renderHook(
      () => useHouseholdMembership({ enabled: true, features: null }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <ApiProvider client={api.client} queryClient={queryClient}>
            {children}
          </ApiProvider>
        ),
      },
    );
    await waitFor(() => expect(result.current.membership).toEqual(member));
    down = true;
    await act(async () => result.current.refetch());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.membership).toBeNull();
    expect(result.current.mayBeInOne).toBe(true);
  });

  it.each([
    { features: ["household"] as const, body: "down", may: true },
    { features: null, body: "down", may: false },
    { features: ["household"] as const, body: "none", may: false },
  ])("a first read ($body, flags $features): may be in one is $may", async (row) => {
    const api = fakeApi({
      "GET /household": () =>
        row.body === "down" ? fail("unavailable", 503) : { household: null, invitation: null },
    });
    const queryClient = testQueryClient();
    const { result } = await renderHook(
      () => useHouseholdMembership({ enabled: true, features: row.features }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <ApiProvider client={api.client} queryClient={queryClient}>
            {children}
          </ApiProvider>
        ),
      },
    );
    await waitFor(() => expect(result.current.waiting).toBe(false));
    expect(result.current.mayBeInOne).toBe(row.may);
  });
});

/** Someone in a household who has just left it. */
async function leaving(over: Parameters<typeof fakeApi>[0] = {}) {
  let inOne = true;
  const api = fakeApi({
    "GET /household": () => ({ household: inOne ? member : null, invitation: null }),
    "POST /household/leave": () => {
      inOne = false;
      return { success: true };
    },
    ...over,
  });
  const queryClient = testQueryClient();
  const { result } = await renderHook(
    () => ({
      probe: useHouseholdMembership({ enabled: true, features: null }),
      leaving: useLeaveHousehold(),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <ApiProvider client={api.client} queryClient={queryClient}>
          {children}
        </ApiProvider>
      ),
    },
  );
  await waitFor(() => expect(result.current.probe.membership).toEqual(member));
  queryClient.setQueryData(queryKeys.householdRetirement(), { members: [] });
  queryClient.setQueryData(queryKeys.householdHigherIncome(), "you");
  queryClient.setQueryData(queryKeys.householdBudget(), { lines: [] });
  await act(async () => result.current.leaving.leave());
  return { result, queryClient };
}

describe("useLeaveHousehold (E34)", () => {
  it("leaves, and drops everything read about the household", async () => {
    const { result, queryClient } = await leaving();
    await waitFor(() => expect(result.current.leaving.left).toBe(true));
    expect(result.current.probe.membership).toBeNull();
    expect(queryClient.getQueryData(queryKeys.householdRetirement())).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.householdHigherIncome())).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.householdBudget())).toBeUndefined();
  });

  it("a leave that lands but loses its reply shows as left", async () => {
    let inOne = true;
    const { result } = await leaving({
      "GET /household": () => ({ household: inOne ? member : null, invitation: null }),
      "POST /household/leave": () => {
        inOne = false;
        return fail("unavailable", 503);
      },
    });
    await waitFor(() => expect(result.current.leaving.left).toBe(true));
    expect(result.current.probe.membership).toBeNull();
  });

  it.each([
    ["refused", 404, "failed"],
    ["no reply", 503, "unconfirmed"],
  ] as const)("%s: still in the household, and says so", async (_name, status, failure) => {
    const { result } = await leaving({
      "POST /household/leave": () => fail("unavailable", status),
    });
    await waitFor(() => expect(result.current.leaving.failure).toBe(failure));
    expect(result.current.leaving.left).toBe(false);
    expect(result.current.probe.membership).toEqual(member);
  });
});

describe("a household the other person has left", () => {
  it("the read that hears it clears the membership and every other figure held", async () => {
    const api = fakeApi({
      "GET /household/budget": () => fail("not-found", 404, "household_not_found"),
    });
    const queryClient = testQueryClient();
    queryClient.setQueryData(queryKeys.household(), member);
    queryClient.setQueryData(queryKeys.householdRetirement(), { members: [] });
    queryClient.setQueryData(queryKeys.householdHigherIncome(), "you");
    await renderHook(() => useHouseholdBudget({ enabled: true }), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <ApiProvider client={api.client} queryClient={queryClient}>
          {children}
        </ApiProvider>
      ),
    });
    await waitFor(() => expect(queryClient.getQueryData(queryKeys.household())).toBeNull());
    expect(queryClient.getQueryData(queryKeys.householdRetirement())).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.householdHigherIncome())).toBeUndefined();
  });
});
