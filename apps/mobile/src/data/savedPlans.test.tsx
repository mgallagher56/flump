import { FEATURE_DISABLED_CODE } from "@flump/api-client";
import { act, render, waitFor } from "@testing-library/react-native";
import { useEffect } from "react";
import { memoryOutboxDevice } from "../testing/outboxDevice";
import { fail, fakeApi, testQueryClient, withApi } from "./fakeApi";
import type { FakeRoute } from "./fakeApi";
import { OutboxProvider } from "./OutboxProvider";
import { usePlanBudgetWrites } from "./planBudgetWrites";
import type { PlanBudgetWrites } from "./planBudgetWrites";
import { queryKeys } from "./queryKeys";
import { useSavedPlans, useSavedPlanWrites } from "./savedPlans";
import type { PlanWrites } from "./savedPlans";
import { PLAN_ID, savedPlan, SOFA } from "./savedPlansTestData";

const KEY = "5e5e5e5e-5e5e-4e5e-8e5e-5e5e5e5e5e5e";
const ROW_ID = "11111111-1111-4111-8111-111111111111";
const V1 = "2026-12-10T10:00:00.000Z";
const LINE = {
  category: "expenses",
  name: "Sofa",
  amount: 900,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
} as const;
const GYM = { ...LINE, id: ROW_ID, name: "Gym", amount: 35, updatedAt: V1 };
const FROM_PLAN = { planId: PLAN_ID, changeId: SOFA.id };
const BODY = { name: "New sofa", changes: [SOFA] };

interface Writes {
  plans: PlanWrites;
  budget: PlanBudgetWrites;
}

function Harness({ onReady }: { onReady(writes: Writes): void }) {
  useSavedPlans({ enabled: true });
  const plans = useSavedPlanWrites();
  const budget = usePlanBudgetWrites();
  useEffect(() => onReady({ plans, budget }), [onReady, plans, budget]);
  return null;
}

async function opened(routes: Record<string, FakeRoute>, { offline = false } = {}) {
  const phone = memoryOutboxDevice();
  const api = fakeApi({
    "GET /plans": () => ({ plans: [savedPlan()] }),
    "GET /budget-entries": () => [GYM],
    ...routes,
  });
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.budgetEntries(), [GYM]);
  const held: { writes?: Writes } = {};
  const { ui } = withApi(
    <OutboxProvider
      device={phone.device}
      api={api.client}
      queryClient={queryClient}
      offline={offline}
    >
      <Harness
        onReady={(writes) => {
          held.writes = writes;
        }}
      />
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await waitFor(() =>
    expect(queryClient.getQueryData(queryKeys.savedPlans())).toEqual([savedPlan()]),
  );
  const run = async <T,>(write: (writes: Writes) => Promise<T>): Promise<T | undefined> => {
    let result: T | undefined;
    await act(async () => {
      result = held.writes && (await write(held.writes));
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    });
    return result;
  };
  const sent = (method: string) => api.calls.filter((call) => call.method === method);
  const plans = () => queryClient.getQueryData(queryKeys.savedPlans());
  return { phone, queryClient, run, sent, plans };
}

describe("useSavedPlans", () => {
  it("leaves out a field this version does not know", async () => {
    const { plans } = await opened({
      "GET /plans": () => ({ plans: [{ ...savedPlan(), colour: "teal" }], next: null }),
    });
    expect(plans()).toEqual([savedPlan()]);
  });
});

describe("useSavedPlanWrites", () => {
  const other = savedPlan({ id: "77777777-7777-4777-8777-777777777702", name: "Moving" });

  it("saves a new plan under its key and puts it first in the list", async () => {
    const { run, sent, plans } = await opened({ "POST /plans": () => ({ plan: other }) });
    expect(await run(({ plans: writes }) => writes.create(BODY, KEY))).toEqual({
      result: "saved",
      plan: other,
    });
    expect(sent("POST")).toEqual([
      expect.objectContaining({ path: "/plans", body: BODY, idempotencyKey: KEY }),
    ]);
    expect(plans()).toEqual([other, savedPlan()]);
  });

  it("changes a plan with the version it was opened with", async () => {
    const renamed = savedPlan({ name: "Sofa", updatedAt: "2026-11-13T09:00:00.000Z" });
    const { run, sent, plans } = await opened({
      [`PUT /plans/${PLAN_ID}`]: () => ({ plan: renamed }),
    });
    await run(({ plans: writes }) =>
      writes.update(PLAN_ID, { ...BODY, name: "Sofa" }, savedPlan().updatedAt),
    );
    expect(sent("PUT")).toEqual([
      expect.objectContaining({ ifMatch: '"2026-11-12T09:00:00.000Z"' }),
    ]);
    expect(plans()).toEqual([renamed]);
  });

  it("answers a plan changed elsewhere with the plan as it is now", async () => {
    const theirs = savedPlan({ name: "Two sofas", updatedAt: "2026-11-14T09:00:00.000Z" });
    let reads = 0;
    const { run } = await opened({
      "GET /plans": () => {
        reads += 1;
        return { plans: [reads === 1 ? savedPlan() : theirs] };
      },
      [`PUT /plans/${PLAN_ID}`]: () => fail("client", 412),
    });
    expect(
      await run(({ plans: writes }) => writes.update(PLAN_ID, BODY, savedPlan().updatedAt)),
    ).toEqual({ result: "conflict", latest: theirs });
  });

  it.each([
    ["the free limit", () => fail("client", 403, "plan_limit_reached"), "atLimit"],
    ["a plan deleted elsewhere", () => fail("not-found", 404, "not_found"), "gone"],
    ["a closed area", () => fail("not-found", 404, FEATURE_DISABLED_CODE), "failed"],
    ["no answer", () => fail("unavailable"), "failed"],
  ])("says how a save ended: %s", async (_name, answer, result) => {
    const { run, phone, plans } = await opened({ "POST /plans": answer });
    expect(await run(({ plans: writes }) => writes.create(BODY, KEY))).toEqual({ result });
    expect(phone.saved()).toEqual([]);
    expect(plans()).toEqual([savedPlan()]);
  });

  it("deletes a plan, and one already deleted elsewhere counts as deleted", async () => {
    let kept = [savedPlan()];
    const gone = await opened({
      "GET /plans": () => ({ plans: kept }),
      [`DELETE /plans/${PLAN_ID}`]: () => {
        kept = [];
        return fail("not-found", 404, "not_found");
      },
    });
    expect(await gone.run(({ plans: writes }) => writes.remove(PLAN_ID))).toBe("removed");
    expect(gone.plans()).toEqual([]);
  });

  it("keeps a plan whose delete failed", async () => {
    const { run, plans } = await opened({
      [`DELETE /plans/${PLAN_ID}`]: () => fail("server", 500),
    });
    expect(await run(({ plans: writes }) => writes.remove(PLAN_ID))).toBe("failed");
    expect(plans()).toEqual([savedPlan()]);
  });

  it("sends nothing and keeps nothing to send later while offline", async () => {
    const { run, sent, phone, plans } = await opened({}, { offline: true });
    expect(await run(({ plans: writes }) => writes.create(BODY, KEY))).toEqual({
      result: "offline",
    });
    expect(await run(({ plans: writes }) => writes.update(PLAN_ID, BODY, V1))).toEqual({
      result: "offline",
    });
    expect(await run(({ plans: writes }) => writes.remove(PLAN_ID))).toBe("offline");
    expect([...sent("POST"), ...sent("PUT"), ...sent("DELETE")]).toEqual([]);
    expect(phone.saved()).toEqual([]);
    expect(plans()).toEqual([savedPlan()]);
  });
});

describe("usePlanBudgetWrites", () => {
  const ADDED = { ...LINE, id: "22222222-2222-4222-8222-222222222222", updatedAt: V1 };

  it("adds a line that names its plan, then reads the plans again", async () => {
    let reads = 0;
    const { run, sent, plans, queryClient } = await opened({
      "GET /plans": () => {
        reads += 1;
        return { plans: [reads === 1 ? savedPlan() : savedPlan({ changes: [] })] };
      },
      "POST /budget-entries": () => ADDED,
    });
    expect(await run(({ budget }) => budget.add({ ...LINE, fromPlan: FROM_PLAN }, KEY))).toBe(
      "saved",
    );
    expect(sent("POST")).toEqual([
      expect.objectContaining({ body: { ...LINE, fromPlan: FROM_PLAN }, idempotencyKey: KEY }),
    ]);
    expect(queryClient.getQueryData(queryKeys.budgetEntries())).toEqual([
      GYM,
      expect.objectContaining(ADDED),
    ]);
    await waitFor(() => expect(plans()).toEqual([savedPlan({ changes: [] })]));
  });

  it("changes a line with the version read", async () => {
    const { run, sent } = await opened({
      [`PATCH /budget-entries/${ROW_ID}`]: () => ({ ...GYM, amount: 40 }),
    });
    const change = { amount: 40, fromPlan: FROM_PLAN };
    expect(await run(({ budget }) => budget.update(ROW_ID, change))).toBe("saved");
    expect(sent("PATCH")).toEqual([expect.objectContaining({ body: change, ifMatch: `"${V1}"` })]);
  });

  it.each([
    ["a change that has left the plan", () => fail("client", 409, "conflict"), "leftPlan"],
    ["a line changed elsewhere", () => fail("client", 412), "conflict"],
    ["no answer", () => fail("unavailable"), "failed"],
  ])("saves nothing and keeps nothing to send later: %s", async (_name, answer, result) => {
    const { run, phone, queryClient } = await opened({
      [`PATCH /budget-entries/${ROW_ID}`]: answer,
    });
    expect(
      await run(({ budget }) => budget.update(ROW_ID, { amount: 40, fromPlan: FROM_PLAN })),
    ).toBe(result);
    expect(phone.saved()).toEqual([]);
    expect(queryClient.getQueryData(queryKeys.budgetEntries())).toEqual([GYM]);
  });

  it("sends nothing and keeps nothing to send later while offline", async () => {
    const { run, sent, phone } = await opened({}, { offline: true });
    expect(await run(({ budget }) => budget.add(LINE, KEY))).toBe("offline");
    expect(await run(({ budget }) => budget.update(ROW_ID, { amount: 40 }))).toBe("offline");
    expect([...sent("POST"), ...sent("PATCH")]).toEqual([]);
    expect(phone.saved()).toEqual([]);
  });
});
