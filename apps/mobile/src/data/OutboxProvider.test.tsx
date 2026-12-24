/**
 * What the outbox's provider does around the outbox itself (`OutboxProvider.tsx`, review 12
 * December 2026): a read an edit waits in is held in memory until the edit is with Flump, and a
 * read Flump answers sends what waits.
 */
import { act, render, waitFor } from "@testing-library/react-native";
import { memoryOutboxDevice } from "../testing/outboxDevice";
import { fail, fakeApi, testQueryClient } from "./fakeApi";
import type { FakeRoute } from "./fakeApi";
import { fieldValues } from "./outbox";
import type { QueuedEdit } from "./outbox";
import { OutboxProvider, useOutboxContext, useRowWaitsToSend } from "./OutboxProvider";
import type { OutboxContextValue } from "./OutboxProvider";
import { queryKeys } from "./queryKeys";

const ROW_ID = "11111111-1111-4111-8111-111111111111";
const V1 = "2026-12-10T10:00:00.000Z";
const GYM = {
  id: ROW_ID,
  category: "expenses",
  name: "Gym",
  amount: 35,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
  updatedAt: V1,
};
/** A change to the gym row kept on the phone, from 35 to 40. */
const KEPT: QueuedEdit = {
  id: "kept-1",
  kind: "budget.update",
  queuedAt: Date.UTC(2026, 11, 11, 20, 0, 0),
  target: ROW_ID,
  body: { amount: 40 },
  base: { amount: 35 },
  version: V1,
};
/** The query client's own default `gcTime`: 5 minutes. */
const GC_MS = 5 * 60_000;

function Probe({ onContext }: { onContext(value: OutboxContextValue | null): void }) {
  onContext(useOutboxContext());
  return null;
}

function RowProbe({ row, onWaits }: { row: string; onWaits(row: string, waits: boolean): void }) {
  onWaits(row, useRowWaitsToSend(row));
  return null;
}

/** The outbox the provider gives, once it has rendered. */
interface Seen {
  context: OutboxContextValue | null;
}

async function mount(options: { offline: boolean; patch: FakeRoute }) {
  const phone = memoryOutboxDevice([KEPT]);
  const api = fakeApi({ [`PATCH /budget-entries/${ROW_ID}`]: options.patch });
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.budgetEntries(), [GYM]);
  const seen: Seen = { context: null };
  await render(
    <OutboxProvider
      device={phone.device}
      api={api.client}
      queryClient={queryClient}
      offline={options.offline}
    >
      <Probe
        onContext={(value) => {
          seen.context = value;
        }}
      />
    </OutboxProvider>,
  );
  await waitFor(() => expect(seen.context?.outbox.getState().edits).toHaveLength(1));
  const outbox = seen.context?.outbox;
  if (!outbox) {
    throw new Error("no outbox");
  }
  return { phone, api, queryClient, outbox };
}

const amounts = (rows: unknown) =>
  Array.isArray(rows) ? rows.map((row) => fieldValues(row)?.amount) : rows;

describe("useRowWaitsToSend", () => {
  it("answers for the row asked about, not for another that waits, and not for one held to check", async () => {
    const held: QueuedEdit = { ...KEPT, id: "held", target: "held-row", check: { reason: "gone" } };
    const phone = memoryOutboxDevice([KEPT, held]);
    const seen = new Map<string, boolean>();
    const onWaits = (row: string, waits: boolean) => {
      seen.set(row, waits);
    };
    await render(
      <OutboxProvider
        device={phone.device}
        api={fakeApi({}).client}
        queryClient={testQueryClient()}
        offline
      >
        <RowProbe row={ROW_ID} onWaits={onWaits} />
        <RowProbe row="held-row" onWaits={onWaits} />
        <RowProbe row="another-row" onWaits={onWaits} />
      </OutboxProvider>,
    );
    await waitFor(() => expect(seen.get(ROW_ID)).toBe(true));
    expect(seen.get("held-row")).toBe(false);
    expect(seen.get("another-row")).toBe(false);
  });
});

describe("OutboxProvider", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("holds a read showing a waiting edit past the 5 minutes an unobserved read lasts", async () => {
    jest.useFakeTimers();
    const { queryClient, outbox } = await mount({
      offline: true,
      patch: () => fail("unavailable"),
    });
    // The kept change shows in the budget, which no page observes.
    expect(amounts(queryClient.getQueryData(queryKeys.budgetEntries()))).toEqual([40]);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(4 * GC_MS);
    });
    expect(amounts(queryClient.getQueryData(queryKeys.budgetEntries()))).toEqual([40]);
    // Once nothing waits in it, the read is let go as any other: dropped 5 minutes later.
    await act(async () => {
      await outbox.discard(KEPT.id);
      await jest.advanceTimersByTimeAsync(GC_MS + 1);
    });
    expect(queryClient.getQueryData(queryKeys.budgetEntries())).toBeUndefined();
  });

  it("a read Flump answers sends what waits after Flump could not be reached", async () => {
    let patches = 0;
    const { api, queryClient, outbox, phone } = await mount({
      offline: false,
      patch: () => {
        patches += 1;
        // The send on start gets no answer; Flump answers again later.
        if (patches === 1) {
          fail("unavailable");
        }
        return { ...GYM, amount: 40, updatedAt: "2026-12-11T21:00:00.000Z" };
      },
    });
    await waitFor(() => expect(patches).toBe(1));
    await waitFor(() => expect(outbox.getState().sending).toBe(false));
    expect(phone.saved()).toHaveLength(1);
    // Some page reads something, and Flump answers it.
    await act(async () => {
      await queryClient.fetchQuery({ queryKey: ["flump", "other"], queryFn: async () => 1 });
    });
    await waitFor(() => expect(phone.saved()).toEqual([]));
    const sent = api.calls.filter((call) => call.method === "PATCH");
    expect(sent.map((call) => call.body)).toEqual([{ amount: 40 }, { amount: 40 }]);
  });

  it("a read written here (not answered by Flump) sends nothing", async () => {
    let patches = 0;
    const { queryClient, outbox } = await mount({
      offline: false,
      patch: () => {
        patches += 1;
        fail("unavailable");
      },
    });
    await waitFor(() => expect(patches).toBe(1));
    await waitFor(() => expect(outbox.getState().sending).toBe(false));
    await act(async () => {
      queryClient.setQueryData(["flump", "other"], 2);
      await Promise.resolve();
    });
    expect(patches).toBe(1);
  });
});
