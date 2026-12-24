/**
 * The retirement plan's read and write (E12 S21): the answer read without the person's id, the
 * shell's quiet read once Home's five reads have answered (ruling 1), and `useSaveRetirementPlan`:
 * first save with no `If-Match`, later saves with `If-Match`, queued one at a time, 412 conflict
 * reloading the plan, omitted keys, kept "changes" status, and contract-refused bodies sending
 * nothing (ruling 7).
 */
import { etagFor } from "@flump/api-contract";
import type { RetirementPlanSaveBody } from "@flump/finance-engine/retirement";
import type { QueryClient } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { useEffect } from "react";
import { Text } from "../components/Text/Text";
import { household } from "../features/check-in/checkInTestData";
import { OWNER_PLAN, retirementPlanDto } from "../features/retirement/retirementTestData";
import { fail, fakeApi, testQueryClient, withApi } from "./fakeApi";
import { queryKeys } from "./queryKeys";
import {
  AppRetirementPlan,
  fetchRetirementPlan,
  putRetirementPlan,
  startQuietReads,
  useRetirementPlan,
  useSaveRetirementPlan,
} from "./retirementPlan";
import type { SaveRetirementPlan } from "./retirementPlan";
import { savedPlan } from "./savedPlansTestData";
import { LISBON_SUMMARY } from "./splitCostsTestData";

const h = household();
const PLAN_DTO = retirementPlanDto(h.profile.userId, OWNER_PLAN);
const { userId: _userId, ...PLAN } = PLAN_DTO;

const VALID_BODY: RetirementPlanSaveBody = {
  retirementAge: 65,
  planToAge: 95,
  statePensionAge: 67,
  statePensionAnnualForecastGbp: null,
  statePensionQualifyingYears: 35,
  growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 },
  inflationRate: 0.025,
  excludedAccountIds: [],
  target: { kind: "typed", yearlyAmount: 30_000 },
};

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

const putCalls = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => c.method === "PUT" && c.path === "/retirement-plan");

function Harness({ onSave }: { onSave(save: SaveRetirementPlan): void }) {
  const plan = useRetirementPlan();
  const save = useSaveRetirementPlan();
  useEffect(() => onSave(save), [onSave, save]);
  return <Text testID="plan-to-age">{String(plan.data?.planToAge ?? "unset")}</Text>;
}

async function mounted(routes: Parameters<typeof fakeApi>[0], initialText = "90") {
  const api = fakeApi(routes);
  let save: SaveRetirementPlan | undefined;
  const { ui, queryClient } = withApi(<Harness onSave={(s) => (save = s)} />, api.client);
  await render(ui);
  await waitFor(() => expect(screen.getByTestId("plan-to-age")).toHaveTextContent(initialText));
  if (!save) {
    throw new Error("no save function");
  }
  return { api, save, queryClient };
}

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

describe("putRetirementPlan", () => {
  it("sends no If-Match on a first save (null updatedAt) and sends one on a later save", async () => {
    const updatedDto = retirementPlanDto(h.profile.userId, { ...OWNER_PLAN, planToAge: 95 });
    const api = fakeApi({ "PUT /retirement-plan": () => ({ plan: updatedDto }) });
    await putRetirementPlan(api.client, VALID_BODY, null);
    await putRetirementPlan(api.client, VALID_BODY, PLAN_DTO.updatedAt);
    const puts = putCalls(api);
    expect(puts).toHaveLength(2);
    expect(puts[0]?.ifMatch).toBeUndefined();
    expect(puts[1]?.ifMatch).toBe(etagFor(PLAN_DTO.updatedAt ?? ""));
  });

  it("never names housingOverride, cashSavingsNominalRate or realRentGrowthRate in the body", async () => {
    const api = fakeApi({ "PUT /retirement-plan": () => ({ plan: PLAN_DTO }) });
    const saved = await putRetirementPlan(api.client, VALID_BODY, PLAN_DTO.updatedAt);
    const body = putCalls(api)[0]?.body;
    expect(body).not.toHaveProperty("housingOverride");
    expect(body).not.toHaveProperty("cashSavingsNominalRate");
    expect(body).not.toHaveProperty("realRentGrowthRate");
    expect(saved).not.toHaveProperty("userId");
  });

  it("refuses an invalid body (ruling 7, retirementAge 12) before sending anything", async () => {
    const api = fakeApi({ "PUT /retirement-plan": () => ({ plan: PLAN_DTO }) });
    await expect(
      putRetirementPlan(api.client, { ...VALID_BODY, retirementAge: 12 }, PLAN_DTO.updatedAt),
    ).rejects.toThrow();
    expect(putCalls(api)).toHaveLength(0);
  });
});

describe("useSaveRetirementPlan", () => {
  it("a first save sends no If-Match, stores the parsed plan without userId and invalidates", async () => {
    const fresh = retirementPlanDto(h.profile.userId, {}, { saved: false });
    const savedDto = {
      ...retirementPlanDto(h.profile.userId, { ...OWNER_PLAN, planToAge: 95 }),
      updatedAt: "2026-11-20T12:00:00.000Z",
    };
    let getCount = 0;
    const { api, save, queryClient } = await mounted(
      {
        "GET /retirement-plan": () => {
          getCount += 1;
          return { plan: getCount === 1 ? fresh : savedDto };
        },
        "PUT /retirement-plan": () => ({ plan: savedDto }),
      },
      "unset",
    );
    let outcome: string | undefined;
    await act(async () => {
      outcome = await save(VALID_BODY, null);
    });
    expect(outcome).toBe("saved");
    expect(putCalls(api)).toHaveLength(1);
    expect(putCalls(api)[0]?.ifMatch).toBeUndefined();
    const cached = queryClient.getQueryData(queryKeys.retirementPlan());
    expect(cached).not.toHaveProperty("userId");
    expect(cached).toMatchObject({ planToAge: 95, updatedAt: "2026-11-20T12:00:00.000Z" });
    await waitFor(() => expect(getCount).toBe(2));
  });

  it("keeps a saved 'changes' budget line status unchanged", async () => {
    const lineId = "22222222-2222-4222-8222-222222222222";
    const changesBody: RetirementPlanSaveBody = {
      ...VALID_BODY,
      target: {
        kind: "budget",
        lineSettings: [{ budgetEntryId: lineId, status: { kind: "changes", monthlyAmount: 400 } }],
      },
    };
    const savedDto = retirementPlanDto(h.profile.userId, {
      ...OWNER_PLAN,
      target: changesBody.target,
    });
    const { api, save } = await mounted({
      "GET /retirement-plan": () => ({ plan: PLAN_DTO }),
      "PUT /retirement-plan": () => ({ plan: savedDto }),
    });
    let outcome: string | undefined;
    await act(async () => {
      outcome = await save(changesBody, PLAN_DTO.updatedAt);
    });
    expect(outcome).toBe("saved");
    expect(putCalls(api)[0]?.body).toMatchObject({
      target: {
        kind: "budget",
        lineSettings: [{ budgetEntryId: lineId, status: { kind: "changes", monthlyAmount: 400 } }],
      },
    });
  });

  it("sends the seeded updatedAt in If-Match, not whatever is in the cache when the save runs", async () => {
    const newerDto = {
      ...retirementPlanDto(h.profile.userId, { ...OWNER_PLAN, planToAge: 92 }),
      updatedAt: "2026-11-20T12:00:00.000Z",
    };
    const { api, save, queryClient } = await mounted({
      "GET /retirement-plan": () => ({ plan: PLAN_DTO }),
      "PUT /retirement-plan": () => ({ plan: newerDto }),
    });
    const { userId: _u, ...newerPlan } = newerDto;
    queryClient.setQueryData(queryKeys.retirementPlan(), newerPlan);

    let outcome: string | undefined;
    await act(async () => {
      outcome = await save(VALID_BODY, PLAN_DTO.updatedAt);
    });
    expect(outcome).toBe("saved");
    expect(putCalls(api)).toHaveLength(1);
    expect(putCalls(api)[0]?.ifMatch).toBe(etagFor(PLAN_DTO.updatedAt ?? ""));
  });

  it("drops queued saves after a 412 conflict without sending, while a later save sends the reloaded version", async () => {
    let releaseFirst: (() => void) | undefined;
    let putCount = 0;
    let reads = 0;
    const secondVersion = "2026-11-20T12:00:00.000Z";
    const thirdVersion = "2026-11-20T12:05:00.000Z";
    const reloadedDto = {
      ...retirementPlanDto(h.profile.userId, { ...OWNER_PLAN, planToAge: 92 }),
      updatedAt: secondVersion,
    };
    const { api, save } = await mounted({
      "GET /retirement-plan": () => {
        reads += 1;
        return { plan: reads === 1 ? PLAN_DTO : reloadedDto };
      },
      "PUT /retirement-plan": async () => {
        putCount += 1;
        if (putCount === 1) {
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
          });
          fail("client", 412, "precondition_failed");
        }
        return {
          plan: {
            ...retirementPlanDto(h.profile.userId, { ...OWNER_PLAN, planToAge: 95 }),
            updatedAt: thirdVersion,
          },
        };
      },
    });

    await act(async () => {
      const first = save({ ...VALID_BODY, planToAge: 93 }, PLAN_DTO.updatedAt);
      const second = save({ ...VALID_BODY, planToAge: 95 }, PLAN_DTO.updatedAt);
      await waitFor(() => expect(putCalls(api)).toHaveLength(1));
      expect(putCalls(api)[0]?.ifMatch).toBe(etagFor(PLAN_DTO.updatedAt ?? ""));
      releaseFirst?.();
      expect(await Promise.all([first, second])).toEqual(["conflict", "conflict"]);
    });
    expect(putCalls(api)).toHaveLength(1);

    let afterConflict: string | undefined;
    await act(async () => {
      afterConflict = await save({ ...VALID_BODY, planToAge: 95 }, secondVersion);
    });
    expect(afterConflict).toBe("saved");
    expect(putCalls(api)).toHaveLength(2);
    expect(putCalls(api)[1]?.ifMatch).toBe(etagFor(secondVersion));
  });

  it("on 412 conflict: saves nothing, reads the plan again and returns conflict", async () => {
    let reads = 0;
    const latestDto = {
      ...retirementPlanDto(h.profile.userId, { ...OWNER_PLAN, planToAge: 92 }),
      updatedAt: "2026-11-20T12:00:00.000Z",
    };
    const { save, queryClient } = await mounted({
      "GET /retirement-plan": () => {
        reads += 1;
        return { plan: reads === 1 ? PLAN_DTO : latestDto };
      },
      "PUT /retirement-plan": () => fail("client", 412, "precondition_failed"),
    });
    let outcome: string | undefined;
    await act(async () => {
      outcome = await save(VALID_BODY, PLAN_DTO.updatedAt);
    });
    expect(outcome).toBe("conflict");
    await waitFor(() => expect(screen.getByTestId("plan-to-age")).toHaveTextContent("92"));
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toMatchObject({
      planToAge: 92,
      updatedAt: "2026-11-20T12:00:00.000Z",
    });
  });

  it("on 412 conflict where reading the plan again fails: returns failed and leaves cache unchanged", async () => {
    let reads = 0;
    const { save, queryClient } = await mounted({
      "GET /retirement-plan": () => {
        reads += 1;
        if (reads === 1) {
          return { plan: PLAN_DTO };
        }
        fail("unavailable", 503, "service_unavailable");
      },
      "PUT /retirement-plan": () => fail("client", 412, "precondition_failed"),
    });
    let outcome: string | undefined;
    await act(async () => {
      outcome = await save(VALID_BODY, PLAN_DTO.updatedAt);
    });
    expect(outcome).toBe("failed");
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toEqual(PLAN);
  });

  it("a contract-refused body (ruling 7) sends nothing and returns failed", async () => {
    const { api, save } = await mounted({
      "GET /retirement-plan": () => ({ plan: PLAN_DTO }),
      "PUT /retirement-plan": () => ({ plan: PLAN_DTO }),
    });
    let outcome: string | undefined;
    await act(async () => {
      outcome = await save({ ...VALID_BODY, retirementAge: 12 }, PLAN_DTO.updatedAt);
    });
    expect(outcome).toBe("failed");
    expect(putCalls(api)).toHaveLength(0);
  });

  it("a server failure returns failed and leaves the cached plan unchanged", async () => {
    const { save, queryClient } = await mounted({
      "GET /retirement-plan": () => ({ plan: PLAN_DTO }),
      "PUT /retirement-plan": () => fail("unavailable", 503, "service_unavailable"),
    });
    let outcome: string | undefined;
    await act(async () => {
      outcome = await save(VALID_BODY, PLAN_DTO.updatedAt);
    });
    expect(outcome).toBe("failed");
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toEqual(PLAN);
  });
});

const groupCalls = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => c.path.startsWith("/split-groups")).map((c) => c.path);
const group = (n: number) => ({ ...LISBON_SUMMARY, id: LISBON_SUMMARY.id.replace(/.$/, `${n}`) });

describe("startQuietReads", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("reads the plan once all five of Home's reads have answered, and not before", async () => {
    const api = fakeApi({ "GET /retirement-plan": () => ({ plan: PLAN_DTO }) });
    const queryClient = testQueryClient();
    const stop = startQuietReads(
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
    const stop = startQuietReads(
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
    const stop = startQuietReads(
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
    const stop = startQuietReads(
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
    const stop = startQuietReads(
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
    startQuietReads(
      queryClient,
      () => api.client,
      () => true,
    )();
    await answer(queryClient);
    await jest.advanceTimersByTimeAsync(0);
    expect(planCalls(api)).toBe(0);
  });

  it("reads the saved plans once the area is known to be open", async () => {
    jest.useRealTimers();
    const plan = savedPlan();
    const api = fakeApi({
      "GET /retirement-plan": () => ({ plan: PLAN_DTO }),
      "GET /plans": () => ({ plans: [plan] }),
    });
    const queryClient = testQueryClient();
    const stop = startQuietReads(
      queryClient,
      () => api.client,
      () => true,
    );
    await answer(queryClient);
    await waitFor(() => expect(planCalls(api)).toBe(1));
    expect(api.calls.filter((c) => c.path === "/plans")).toEqual([]);
    queryClient.setQueryData(queryKeys.features(), { features: ["plans"] });
    await queryClient.refetchQueries({ queryKey: queryKeys.accounts() });
    await waitFor(() => expect(queryClient.getQueryData(queryKeys.savedPlans())).toEqual([plan]));
    stop();
  });

  it("reads the three Split costs groups last used, once the area is known to be open", async () => {
    jest.useRealTimers();
    const api = fakeApi({
      "GET /retirement-plan": () => ({ plan: PLAN_DTO }),
      "GET /split-groups": () => ({ groups: [1, 2, 3, 4].map(group) }),
    });
    const queryClient = testQueryClient();
    const stop = startQuietReads(
      queryClient,
      () => api.client,
      () => true,
    );
    await answer(queryClient);
    await waitFor(() => expect(planCalls(api)).toBe(1));
    expect(groupCalls(api)).toEqual([]);
    const left = queryKeys.splitGroup("00000000-0000-4000-8000-000000000999");
    queryClient.setQueryData(left, { group: null, activity: [] });
    queryClient.setQueryData(queryKeys.features(), { features: ["splitCosts"] });
    await queryClient.refetchQueries({ queryKey: queryKeys.accounts() });
    await waitFor(() => expect(groupCalls(api)).toHaveLength(7));
    stop();
    expect(groupCalls(api).filter((path) => !path.endsWith("/activity"))).toEqual([
      "/split-groups",
      ...[1, 2, 3].map((n) => `/split-groups/${group(n).id}`),
    ]);
    // One the person has left goes, with its people's names. One read is held while the app is open.
    expect(queryClient.getQueryData(left)).toBeUndefined();
    const held = queryClient.getQueryCache().find({ queryKey: queryKeys.splitGroup(group(1).id) });
    expect(held?.gcTime).toBe(Number.POSITIVE_INFINITY);
  });
});
