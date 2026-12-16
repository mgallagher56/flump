/**
 * The Budget tab's writes when Flump cannot be reached with the network up (device check, 12
 * December 2026): an add or a change is kept on the phone as one made offline is, and an add is
 * never saved twice, since it goes again under the key its first send carried.
 */
import { act, render, waitFor } from "@testing-library/react-native";
import { useEffect } from "react";
import { memoryOutboxDevice } from "../testing/outboxDevice";
import { useBudgetEntriesQuery, useBudgetWrites } from "./budget";
import type { BudgetWrites } from "./budget";
import { fail, fakeApi, testQueryClient, withApi } from "./fakeApi";
import { fieldValues, localRowId } from "./outbox";
import { OutboxProvider } from "./OutboxProvider";
import { queryKeys } from "./queryKeys";

const KEY = "5e5e5e5e-5e5e-4e5e-8e5e-5e5e5e5e5e5e";
const ROW_ID = "11111111-1111-4111-8111-111111111111";
const V1 = "2026-12-10T10:00:00.000Z";
const SWIMMING = {
  category: "expenses",
  name: "Swimming",
  amount: 20,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
} as const;
const GYM = { ...SWIMMING, id: ROW_ID, name: "Gym", amount: 35, updatedAt: V1 };

function Harness({ onReady }: { onReady(writes: BudgetWrites): void }) {
  // The Budget tab's read, so a refresh reaches Flump.
  useBudgetEntriesQuery();
  const writes = useBudgetWrites();
  useEffect(() => onReady(writes), [onReady, writes]);
  return null;
}

/** Online with an empty outbox; each write answers `firstAnswer` once, then saves. */
async function online(firstAnswer: () => never) {
  const phone = memoryOutboxDevice();
  const tries = { post: 0, patch: 0 };
  const api = fakeApi({
    "GET /budget-entries": () => [GYM],
    "POST /budget-entries": (body) => {
      tries.post += 1;
      if (tries.post === 1) {
        firstAnswer();
      }
      return { ...SWIMMING, ...fieldValues(body), id: "22222222-2222-4222-8222-222222222222" };
    },
    [`PATCH /budget-entries/${ROW_ID}`]: (body) => {
      tries.patch += 1;
      if (tries.patch === 1) {
        firstAnswer();
      }
      return { ...GYM, ...fieldValues(body), updatedAt: "2026-12-11T09:00:00.000Z" };
    },
  });
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.budgetEntries(), [GYM]);
  let writes: BudgetWrites | undefined;
  const { ui } = withApi(
    <OutboxProvider
      device={phone.device}
      api={api.client}
      queryClient={queryClient}
      offline={false}
    >
      <Harness
        onReady={(w) => {
          writes = w;
        }}
      />
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await waitFor(() => expect(writes).not.toBeUndefined());
  if (!writes) {
    throw new Error("no writes");
  }
  return { phone, api, queryClient, writes };
}

describe("useBudgetWrites when Flump cannot be reached", () => {
  it("an add whose send got no answer is kept under its own key, shown, and sent again under it", async () => {
    const { phone, api, queryClient, writes } = await online(() => fail("unavailable"));
    let result: string | undefined;
    await act(async () => {
      result = await writes.add(SWIMMING, KEY);
    });
    // Kept on the phone, never "saved": the screen says kept, with the network up too.
    expect(result).toBe("kept");
    const [kept] = phone.saved();
    expect(kept).toMatchObject({
      kind: "budget.add",
      idempotencyKey: KEY,
      target: localRowId(KEY),
    });
    // Marked as sent once: its answer may have been lost, so it is never sent under a new key.
    expect(typeof kept?.sentAt).toBe("number");
    expect(
      queryClient
        .getQueryData<ReadonlyArray<{ id: string }>>(queryKeys.budgetEntries())
        ?.map((row) => row.id),
    ).toEqual([ROW_ID, localRowId(KEY)]);
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.budgetEntries() });
    });
    await waitFor(() => expect(phone.saved()).toEqual([]));
    const posts = api.calls.filter((call) => call.method === "POST");
    expect(posts.map((call) => call.idempotencyKey)).toEqual([KEY, KEY]);
  });

  it("a change answered 503 by the gateway is kept with the version read", async () => {
    const { phone, writes } = await online(() => fail("server", 503));
    let result: string | undefined;
    await act(async () => {
      result = await writes.update(ROW_ID, { amount: 40 });
    });
    expect(result).toBe("kept");
    expect(phone.saved()).toEqual([
      expect.objectContaining({
        kind: "budget.update",
        target: ROW_ID,
        body: { amount: 40 },
        base: { amount: 35 },
        version: V1,
      }),
    ]);
  });

  it("an add Flump itself refused (400) is not kept and says failed", async () => {
    const { phone, writes } = await online(() => fail("client", 400));
    let result: string | undefined;
    await act(async () => {
      result = await writes.add(SWIMMING, KEY);
    });
    expect(result).toBe("failed");
    expect(phone.saved()).toEqual([]);
  });
});
