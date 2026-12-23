import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { useNetWorthHistory } from "../features/accounts/useAccountsData";
import { household, NOW, routes } from "../features/check-in/checkInTestData";
import { useCheckInData } from "../features/check-in/useCheckInData";
import { useHomeData } from "../features/home/useHomeData";
import { ApiProvider } from "./ApiProvider";
import { useAccounts, useAccountsWithClosed, useCheckInQueries } from "./checkIn";
import { fakeApi, testQueryClient } from "./fakeApi";

/** Cash open; a saver that held £700 in October and closed on 2 November. */
const h = household([
  { name: "Old saver", type: "Saving", balance: 0, oct: 700, nov: 0, closedOn: "2026-11-02" },
  { name: "Cash", type: "Saving", balance: 5320, oct: 5000 },
]);
const cash = h.idOf("Cash");
const old = h.idOf("Old saver");

async function read<T>(hook: () => T) {
  const queryClient = testQueryClient();
  const api = fakeApi(routes(h));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiProvider client={api.client} queryClient={queryClient}>
      {children}
    </ApiProvider>
  );
  const view = await renderHook(hook, { wrapper });
  await act(async () => undefined);
  return view.result;
}

const ids = (rows: ReadonlyArray<{ id?: string | null }> | undefined) => rows?.map((a) => a.id);

describe("closed accounts in the phone's reads", () => {
  it("every page of today's figures gets the open ones; the closed ones are apart", async () => {
    const queries = await read(() => useCheckInQueries());
    await waitFor(() => expect(ids(queries.current.accounts.data)).toEqual([cash]));
    expect(ids(queries.current.closedAccounts)).toEqual([old]);
    const open = await read(() => useAccounts());
    await waitFor(() => expect(ids(open.current.data)).toEqual([cash]));
  });

  it("the tax pages get both, for the year's records of a rental since sold", async () => {
    const all = await read(() => useAccountsWithClosed());
    await waitFor(() => expect(ids(all.current.data)).toEqual([cash, old]));
  });

  it("the check-in is given both, so its summary counts what the closed one held", async () => {
    const data = await read(() => useCheckInData(NOW));
    await waitFor(() => expect(data.current.status).toBe("ready"));
    const { current } = data;
    expect(current.status === "ready" && ids(current.inputs.accounts)).toEqual([cash, old]);
  });

  it("Home and the history keep October at 5,000 + 700, with 5,320 today", async () => {
    const home = await read(() => useHomeData(NOW));
    await waitFor(() => expect(home.current.home.status).toBe("ready"));
    const state = home.current.home;
    if (state.status !== "ready") {
      throw new Error("expected Home to be ready");
    }
    expect(state.hero?.netWorth).toBe(5320);
    // 5,320 now less 5,700 in October.
    expect(state.hero?.change).toEqual({ priorMonth: "2026-10", change: -380 });

    const history = await read(() => useNetWorthHistory(NOW));
    await waitFor(() => expect(history.current.state.status).toBe("ready"));
    const { state: page } = history.current;
    if (page.status !== "ready") {
      throw new Error("expected the history to be ready");
    }
    expect(page.history.series.find((p) => p.month === "2026-10")?.netWorth).toBe(5700);
  });
});
