import { randomUUID } from "node:crypto";
import type { AccountGoalDto } from "@flump/api-contract";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { fetchAccountGoals, useAccountGoalsQuery, useAccountGoalWrites } from "./accountGoals";
import type { AppGoal } from "./accountGoals";
import { ApiProvider } from "./ApiProvider";
import { fail, fakeApi, testQueryClient } from "./fakeApi";
import { queryKeys } from "./queryKeys";

const VERSION = "2026-12-10T10:00:00.000Z";

const dto = (
  id: string,
  accountId: string,
  extra: Partial<AccountGoalDto> = {},
): AccountGoalDto => ({
  id,
  accountId,
  targetAmount: 3000,
  targetDate: null,
  label: "Holiday",
  createdAt: VERSION,
  updatedAt: VERSION,
  ...extra,
});

function setUp(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi(routes);
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiProvider client={api.client} queryClient={queryClient}>
      {children}
    </ApiProvider>
  );
  return { api, queryClient, wrapper };
}

const values = { label: "Car", targetAmount: 8000, targetDate: "2027-06-01" };

describe("fetchAccountGoals", () => {
  it("reads GET /account-goals, filling a missing field with null and ignoring unknown ones", async () => {
    const id = randomUUID();
    const accountId = randomUUID();
    const api = fakeApi({
      "GET /account-goals": () => ({
        goals: [{ id, accountId, someNewField: 1 }],
      }),
    });
    expect(await fetchAccountGoals(api.client)).toEqual([
      { id, accountId, targetAmount: null, targetDate: null, label: null, updatedAt: null },
    ]);
  });

  it("a goal with no account is a bad answer, never a goal", async () => {
    const api = fakeApi({ "GET /account-goals": () => ({ goals: [{ id: randomUUID() }] }) });
    await expect(fetchAccountGoals(api.client)).rejects.toThrow();
  });
});

describe("useAccountGoalsQuery", () => {
  it("offline sends nothing", async () => {
    const { api, wrapper } = setUp({ "GET /account-goals": () => ({ goals: [] }) });
    const { result } = await renderHook(() => useAccountGoalsQuery({ enabled: false }), {
      wrapper,
    });
    expect(result.current.data).toBeUndefined();
    expect(api.request).not.toHaveBeenCalled();
  });
});

describe("useAccountGoalWrites", () => {
  it("adds with POST /accounts/:id/goals, every field named and the key, into the list", async () => {
    const id = randomUUID();
    const accountId = randomUUID();
    const { api, queryClient, wrapper } = setUp({
      [`POST /accounts/${accountId}/goals`]: () => ({
        goal: dto(id, accountId, { label: "Car", targetAmount: 8000 }),
      }),
    });
    queryClient.setQueryData<Array<AppGoal>>(queryKeys.accountGoals(), []);
    const { result } = await renderHook(() => useAccountGoalWrites(), { wrapper });
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.add(accountId, values, "key-1");
    });
    expect(outcome).toEqual({ status: "saved" });
    expect(api.calls).toEqual([
      {
        method: "POST",
        path: `/accounts/${accountId}/goals`,
        body: values,
        idempotencyKey: "key-1",
      },
    ]);
    expect(
      queryClient.getQueryData<Array<AppGoal>>(queryKeys.accountGoals())?.map((g) => g.id),
    ).toEqual([id]);
  });

  it("an add retried that lands again replaces, never doubles", async () => {
    const id = randomUUID();
    const accountId = randomUUID();
    const { queryClient, wrapper } = setUp({
      [`POST /accounts/${accountId}/goals`]: () => ({ goal: dto(id, accountId) }),
    });
    queryClient.setQueryData<Array<AppGoal>>(queryKeys.accountGoals(), []);
    const { result } = await renderHook(() => useAccountGoalWrites(), { wrapper });
    await act(async () => {
      await result.current.add(accountId, values, "key-1");
      await result.current.add(accountId, values, "key-1");
    });
    expect(queryClient.getQueryData<Array<AppGoal>>(queryKeys.accountGoals())).toHaveLength(1);
  });

  it("a 409 for a paid-off-by month already set is its own result, on an add and a change", async () => {
    const accountId = randomUUID();
    const id = randomUUID();
    const { wrapper } = setUp({
      [`POST /accounts/${accountId}/goals`]: () => fail("client", 409, "goal_payoff_exists"),
      [`PATCH /account-goals/${id}`]: () => fail("client", 409, "goal_payoff_exists"),
    });
    const { result } = await renderHook(() => useAccountGoalWrites(), { wrapper });
    let added: unknown;
    let changed: unknown;
    await act(async () => {
      added = await result.current.add(accountId, values, "key-1");
      changed = await result.current.update(id, values);
    });
    expect(added).toEqual({ status: "exists" });
    expect(changed).toEqual({ status: "exists" });
  });

  it("a 409 for the goal limit is its own result; any other failure keeps its kind", async () => {
    const accountId = randomUUID();
    const { wrapper } = setUp({
      [`POST /accounts/${accountId}/goals`]: () => fail("client", 409, "goal_limit_reached"),
    });
    const { result } = await renderHook(() => useAccountGoalWrites(), { wrapper });
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.add(accountId, values, "key-1");
    });
    expect(outcome).toEqual({ status: "limit" });

    const other = setUp({
      [`POST /accounts/${accountId}/goals`]: () => fail("client", 409, "something_else"),
    });
    const second = await renderHook(() => useAccountGoalWrites(), { wrapper: other.wrapper });
    await act(async () => {
      outcome = await second.result.current.add(accountId, values, "key-2");
    });
    expect(outcome).toEqual({ status: "failed", kind: "client" });
  });

  it("changes with PATCH and If-Match for the cached version", async () => {
    const id = randomUUID();
    const accountId = randomUUID();
    const { api, queryClient, wrapper } = setUp({
      [`PATCH /account-goals/${id}`]: () => ({
        goal: dto(id, accountId, { label: "Car", updatedAt: "2026-12-11T09:00:00.000Z" }),
      }),
    });
    queryClient.setQueryData<Array<AppGoal>>(queryKeys.accountGoals(), [
      {
        id,
        accountId,
        label: "Holiday",
        targetAmount: 3000,
        targetDate: null,
        updatedAt: VERSION,
      },
    ]);
    const { result } = await renderHook(() => useAccountGoalWrites(), { wrapper });
    await act(async () => {
      await result.current.update(id, values);
    });
    expect(api.calls).toEqual([
      { method: "PATCH", path: `/account-goals/${id}`, body: values, ifMatch: `"${VERSION}"` },
    ]);
    const [goal] = queryClient.getQueryData<Array<AppGoal>>(queryKeys.accountGoals()) ?? [];
    expect(goal?.label).toBe("Car");
    expect(goal?.updatedAt).toBe("2026-12-11T09:00:00.000Z");
  });

  it("a 412 on a change is a conflict and reads the list again", async () => {
    const id = randomUUID();
    const accountId = randomUUID();
    const { api, queryClient, wrapper } = setUp({
      [`PATCH /account-goals/${id}`]: () => fail("client", 412),
      "GET /account-goals": () => ({ goals: [dto(id, accountId, { label: "Fresh" })] }),
    });
    queryClient.setQueryData<Array<AppGoal>>(queryKeys.accountGoals(), []);
    const { result } = await renderHook(
      () => ({ writes: useAccountGoalWrites(), list: useAccountGoalsQuery() }),
      { wrapper },
    );
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.writes.update(id, values);
    });
    expect(outcome).toEqual({ status: "conflict" });
    await waitFor(() => expect(result.current.list.data?.[0]?.label).toBe("Fresh"));
    expect(api.calls.some((c) => c.method === "GET" && c.path === "/account-goals")).toBe(true);
  });

  it("a change to a goal removed elsewhere (404) is gone, and leaves the list", async () => {
    const id = randomUUID();
    const { queryClient, wrapper } = setUp({
      [`PATCH /account-goals/${id}`]: () => fail("not-found", 404),
    });
    queryClient.setQueryData<Array<AppGoal>>(queryKeys.accountGoals(), [
      {
        id,
        accountId: randomUUID(),
        label: null,
        targetAmount: 1,
        targetDate: null,
        updatedAt: null,
      },
    ]);
    const { result } = await renderHook(() => useAccountGoalWrites(), { wrapper });
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.update(id, values);
    });
    expect(outcome).toEqual({ status: "gone" });
    expect(queryClient.getQueryData(queryKeys.accountGoals())).toEqual([]);
  });

  it("removes with DELETE and takes it out of the list; a failure leaves it", async () => {
    const id = randomUUID();
    const accountId = randomUUID();
    const goal: AppGoal = {
      id,
      accountId,
      label: null,
      targetAmount: 10,
      targetDate: null,
      updatedAt: null,
    };
    const ok = setUp({ [`DELETE /account-goals/${id}`]: () => ({ deleted: true }) });
    ok.queryClient.setQueryData<Array<AppGoal>>(queryKeys.accountGoals(), [goal]);
    const first = await renderHook(() => useAccountGoalWrites(), { wrapper: ok.wrapper });
    await act(async () => {
      await first.result.current.remove(id);
    });
    expect(ok.queryClient.getQueryData(queryKeys.accountGoals())).toEqual([]);

    const down = setUp({ [`DELETE /account-goals/${id}`]: () => fail("unavailable") });
    down.queryClient.setQueryData<Array<AppGoal>>(queryKeys.accountGoals(), [goal]);
    const second = await renderHook(() => useAccountGoalWrites(), { wrapper: down.wrapper });
    let outcome: unknown;
    await act(async () => {
      outcome = await second.result.current.remove(id);
    });
    expect(outcome).toEqual({ status: "failed", kind: "unavailable" });
    expect(down.queryClient.getQueryData(queryKeys.accountGoals())).toEqual([goal]);
  });

  it("a goal already gone (404) is removed from the list too", async () => {
    const id = randomUUID();
    const { queryClient, wrapper } = setUp({
      [`DELETE /account-goals/${id}`]: () => fail("not-found", 404),
    });
    queryClient.setQueryData<Array<AppGoal>>(queryKeys.accountGoals(), [
      {
        id,
        accountId: randomUUID(),
        label: null,
        targetAmount: 1,
        targetDate: null,
        updatedAt: null,
      },
    ]);
    const { result } = await renderHook(() => useAccountGoalWrites(), { wrapper });
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.remove(id);
    });
    expect(outcome).toEqual({ status: "saved" });
    expect(queryClient.getQueryData(queryKeys.accountGoals())).toEqual([]);
  });
});
