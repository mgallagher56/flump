import { randomUUID } from "node:crypto";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { ApiProvider } from "./ApiProvider";
import { useBudgetEntriesQuery, useBudgetWrites } from "./budget";
import { fakeApi, testQueryClient } from "./fakeApi";
import { queryKeys } from "./queryKeys";
import { writeAnswer } from "./writeAnswer";

const OLD = "2026-12-10T10:00:00.000Z";
const NEW = "2026-12-11T10:00:00.000Z";

const row = (id: string, isEssential: boolean, updatedAt: string) => ({
  id,
  name: "Gym",
  category: "expenses",
  amount: 35,
  frequency: "monthly",
  isIncome: false,
  isEssential,
  updatedAt,
});

/** A read the test answers by hand, so it can still be in flight when a save's answer arrives. */
function heldRead() {
  const answers: Array<(value: unknown) => void> = [];
  return {
    route: () =>
      new Promise((resolve) => {
        answers.push(resolve);
      }),
    answer: (index: number, value: unknown) => answers[index]?.(value),
    count: () => answers.length,
  };
}

describe("writeAnswer", () => {
  // The fault (10 Dec 2026): a read of the budget began before an edit landed and answered after
  // it, putting the old value back over the saved one until the next read.
  it("a read in flight when a save answers never puts the old value back, and is read again", async () => {
    const id = randomUUID();
    const read = heldRead();
    const api = fakeApi({
      "GET /budget-entries": read.route,
      [`PATCH /budget-entries/${id}`]: () => row(id, false, NEW),
    });
    const queryClient = testQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ApiProvider client={api.client} queryClient={queryClient}>
        {children}
      </ApiProvider>
    );
    const { result } = await renderHook(
      () => ({ query: useBudgetEntriesQuery(), writes: useBudgetWrites() }),
      { wrapper },
    );
    await act(async () => read.answer(0, [row(id, true, OLD)]));
    await waitFor(() => expect(result.current.query.data?.[0]?.isEssential).toBe(true));

    // A read starts (the app came back to the front, say) and reads the server before the save.
    await act(async () => {
      void result.current.query.refetch();
    });
    await waitFor(() => expect(read.count()).toBe(2));
    let outcome: string | undefined;
    await act(async () => {
      outcome = await result.current.writes.update(id, { isEssential: false });
    });
    expect(outcome).toBe("saved");
    const cached = () =>
      queryClient.getQueryData<Array<{ isEssential?: boolean; updatedAt?: string }>>(
        queryKeys.budgetEntries(),
      )?.[0];
    expect(cached()?.isEssential).toBe(false);

    // The early read answers late, with the value from before the save: it is dropped.
    await act(async () => read.answer(1, [row(id, true, OLD)]));
    expect(cached()?.isEssential).toBe(false);

    // It was read again after the save, and that read is what the list shows next.
    await waitFor(() => expect(read.count()).toBe(3));
    await act(async () => read.answer(2, [row(id, false, NEW)]));
    await waitFor(() => expect(result.current.query.data?.[0]?.isEssential).toBe(false));
    expect(cached()?.updatedAt).toBe(NEW);
  });

  it("with no read in flight, writes the answer and reads nothing again", async () => {
    const queryClient = testQueryClient();
    const key = queryKeys.budgetEntries();
    const fetches = jest.fn();
    queryClient.setQueryDefaults(key, { queryFn: fetches });
    queryClient.setQueryData(key, ["old"]);
    await writeAnswer<Array<string>>(queryClient, key, (rows) => [...(rows ?? []), "new"]);
    expect(queryClient.getQueryData(key)).toEqual(["old", "new"]);
    expect(fetches).not.toHaveBeenCalled();
  });
});
