/**
 * The retirement plan's read (E12 S21): the answer read without the person's id, and the shell's
 * quiet read once Home's five reads have answered (ruling 1), never while the session may not
 * read and never over a fresh plan already held.
 */
import type { QueryClient } from "@tanstack/react-query";
import { household } from "../features/check-in/checkInTestData";
import { OWNER_PLAN, retirementPlanDto } from "../features/retirement/retirementTestData";
import { fail, fakeApi, testQueryClient } from "./fakeApi";
import { queryKeys } from "./queryKeys";
import { AppRetirementPlan, fetchRetirementPlan, startQuietPlanRead } from "./retirementPlan";

const h = household();
const PLAN_DTO = retirementPlanDto(h.profile.userId, OWNER_PLAN);
const { userId: _userId, ...PLAN } = PLAN_DTO;

const HOME_KEYS = [
  queryKeys.accounts(),
  queryKeys.accountDetails(),
  queryKeys.userProfile(),
  queryKeys.checkIns(),
  queryKeys.budgetEntries(),
];

/** Each of Home's reads answered as a live fetch does (not set by hand). */
async function answer(queryClient: QueryClient, keys = HOME_KEYS) {
  for (const queryKey of keys) {
    await queryClient.fetchQuery({ queryKey, queryFn: async () => ({}) });
  }
}

const planCalls = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => c.path === "/retirement-plan").length;

describe("fetchRetirementPlan", () => {
  it("gives the plan without the person's id or fields the app does not know", async () => {
    const api = fakeApi({
      "GET /retirement-plan": () => ({ plan: { ...PLAN_DTO, fieldFromALaterBackend: 1 } }),
    });
    const plan = await fetchRetirementPlan(api.client);
    expect(plan).toEqual(PLAN);
    expect(plan).not.toHaveProperty("userId");
    expect(plan).not.toHaveProperty("fieldFromALaterBackend");
  });

  it("reads the default plan (no id, no times) a person has before a first save", async () => {
    const fresh = retirementPlanDto(h.profile.userId, {}, { saved: false });
    const api = fakeApi({ "GET /retirement-plan": () => ({ plan: fresh }) });
    const plan = await fetchRetirementPlan(api.client);
    expect(plan.updatedAt).toBeNull();
    expect(plan.retirementAge).toBeNull();
  });

  it("an answer it cannot read is out of step (bad-response), never a plan", async () => {
    const api = fakeApi({
      "GET /retirement-plan": () => ({ plan: { ...PLAN_DTO, retirementAge: "65" } }),
    });
    await expect(fetchRetirementPlan(api.client)).rejects.toMatchObject({ kind: "bad-response" });
  });

  it("each field may be absent, as an older backend might send it", () => {
    expect(AppRetirementPlan.safeParse({}).success).toBe(true);
  });
});

describe("startQuietPlanRead", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("reads the plan once all five of Home's reads have answered, and not before", async () => {
    const api = fakeApi({ "GET /retirement-plan": () => ({ plan: PLAN_DTO }) });
    const queryClient = testQueryClient();
    const stop = startQuietPlanRead(
      queryClient,
      () => api.client,
      () => true,
    );
    await answer(queryClient, HOME_KEYS.slice(0, 4));
    expect(planCalls(api)).toBe(0);
    await answer(queryClient, HOME_KEYS.slice(4));
    await jest.advanceTimersByTimeAsync(0);
    stop();
    expect(planCalls(api)).toBe(1);
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toEqual(PLAN);
  });

  it("reads nothing while the session may not (offline, signing out)", async () => {
    const api = fakeApi({ "GET /retirement-plan": () => ({ plan: PLAN_DTO }) });
    const queryClient = testQueryClient();
    const stop = startQuietPlanRead(
      queryClient,
      () => api.client,
      () => false,
    );
    await answer(queryClient);
    await jest.advanceTimersByTimeAsync(0);
    stop();
    expect(planCalls(api)).toBe(0);
  });

  it("does not read again while a fresh plan is held", async () => {
    const api = fakeApi({ "GET /retirement-plan": () => ({ plan: PLAN_DTO }) });
    const queryClient = testQueryClient();
    const stop = startQuietPlanRead(
      queryClient,
      () => api.client,
      () => true,
    );
    await answer(queryClient);
    await jest.advanceTimersByTimeAsync(0);
    // Home's reads answer again 10 seconds later: the plan, 10 seconds old, is still fresh.
    await jest.advanceTimersByTimeAsync(10_000);
    await queryClient.refetchQueries({ queryKey: queryKeys.accounts() });
    await jest.advanceTimersByTimeAsync(0);
    expect(planCalls(api)).toBe(1);
    // A minute on, the plan is older than the cache's 30 seconds: it is read again with them.
    await jest.advanceTimersByTimeAsync(60_000);
    await queryClient.refetchQueries({ queryKey: queryKeys.accounts() });
    await jest.advanceTimersByTimeAsync(0);
    stop();
    expect(planCalls(api)).toBe(2);
  });

  it("a failed read shows nowhere and throws nothing", async () => {
    const api = fakeApi({ "GET /retirement-plan": () => fail("not-found", 404) });
    const queryClient = testQueryClient();
    const stop = startQuietPlanRead(
      queryClient,
      () => api.client,
      () => true,
    );
    await answer(queryClient);
    await jest.advanceTimersByTimeAsync(0);
    stop();
    expect(planCalls(api)).toBe(1);
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toBeUndefined();
  });

  it("values set by hand (the offline restore) are no reads", async () => {
    const api = fakeApi({ "GET /retirement-plan": () => ({ plan: PLAN_DTO }) });
    const queryClient = testQueryClient();
    const stop = startQuietPlanRead(
      queryClient,
      () => api.client,
      () => true,
    );
    for (const key of HOME_KEYS) {
      queryClient.setQueryData(key, {});
    }
    await jest.advanceTimersByTimeAsync(0);
    stop();
    expect(planCalls(api)).toBe(0);
  });

  it("once stopped, nothing more is read", async () => {
    const api = fakeApi({ "GET /retirement-plan": () => ({ plan: PLAN_DTO }) });
    const queryClient = testQueryClient();
    startQuietPlanRead(
      queryClient,
      () => api.client,
      () => true,
    )();
    await answer(queryClient);
    await jest.advanceTimersByTimeAsync(0);
    expect(planCalls(api)).toBe(0);
  });
});
