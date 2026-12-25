/**
 * The edits made offline (`outbox.ts`, 11 December 2026): kept sealed, shown at once, sent in
 * order, merged field by field on a clash, and never sent twice. The sealed file is an in-memory
 * stand-in (`cacheStore.test.ts` tests the real one); Flump is the fake `/v1` with the real
 * contract schemas, so a body the backend would refuse fails here too.
 */
import { BackendError } from "@flump/api-client";
import { MAX_ETAG_LIST, parseEtagList, UpsertSnapshotRequest } from "@flump/api-contract";
import type { SnapshotPayload } from "@flump/finance-engine/check-in";
import type { QueryClient } from "@tanstack/react-query";
import type { AppBudgetEntry } from "./budget";
import type { CacheStore } from "./cacheStore";
import type { AppAccountDetailList } from "./checkIn";
import { checkInEdit, landSnapshot, monthVersion, snapshotCondition } from "./checkInEdit";
import { fail, fakeApi, testQueryClient } from "./fakeApi";
import type { FakeRoute } from "./fakeApi";
import {
  changesWatched,
  createOutbox,
  fieldValues,
  LOST_ADD_AFTER_MS,
  localRowId,
  OUTBOX_FORMAT,
  PROFILE_ROW,
  readOutboxFile,
  sameValue,
  valuesReplaced,
  withLanded,
} from "./outbox";
import type { EditFields, QueuedEdit } from "./outbox";
import { OUTBOX_KINDS } from "./outboxKinds";
import { queryKeys } from "./queryKeys";
import type { SplitGroupRead } from "./splitCosts";
import { isStillHere, withKeptCosts } from "./splitCostsKept";
import { GROUP, keptCostEdit, LISBON, TRAM, TRAM_COST, VERSION } from "./splitCostsTestData";

// 11 December 2026, 20:00 UTC.
const NOW = Date.UTC(2026, 11, 11, 20, 0, 0);
const V1 = "2026-12-10T10:00:00.000Z";
const V2 = "2026-12-11T09:00:00.000Z";
const V3 = "2026-12-11T21:00:00.000Z";
const OWNER = "owner_hash_a";

const gym = (over: EditFields = {}) => ({
  id: "11111111-1111-4111-8111-111111111111",
  name: "Gym",
  category: "expenses",
  amount: 35,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
  updatedAt: V1,
  ...over,
});

/** Flump refuses the first change to the gym row (412), then saves; the list reads `row`. */
function refusedOnce(row: ReturnType<typeof gym>) {
  let first = true;
  return {
    "PATCH /budget-entries/11111111-1111-4111-8111-111111111111": (body: unknown) => {
      if (first) {
        first = false;
        fail("client", 412, "precondition_failed");
      }
      return { ...row, ...fieldValues(body), updatedAt: V3 };
    },
    "GET /budget-entries": () => [row],
  };
}

/** Lets a test hold an answer back until it says so. */
interface Gate {
  release: (value: unknown) => void;
}

/** Stands in for a callback not set yet. */
const ignore = (_value: unknown) => undefined;

/** One turn of the event loop. */
const tick = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

function memoryStore() {
  const state = { text: null as string | null, owner: null as string | null, wipes: 0 };
  const store: CacheStore & typeof state = Object.assign(state, {
    read: jest.fn(async (owner: string) => (owner === state.owner ? state.text : null)),
    write: jest.fn(async (text: string, owner: string) => {
      state.text = text;
      state.owner = owner;
    }),
    wipe: jest.fn(async () => {
      state.wipes += 1;
      state.text = null;
      return true;
    }),
  });
  return store;
}

/** A store whose next write, once `slowOnce` is called, ends only when `gate.release` is. */
function slowStore() {
  const store = memoryStore();
  const { write } = store;
  const gate: { release: () => void } = { release: () => undefined };
  const slowOnce = () => {
    store.write = async (text, owner) => {
      store.write = write;
      await new Promise<void>((resolve) => {
        gate.release = resolve;
      });
      await write(text, owner);
    };
  };
  return { store, gate, slowOnce };
}

function setup(routes: Record<string, FakeRoute> = {}, store = memoryStore()) {
  const api = fakeApi(routes);
  const queryClient = testQueryClient();
  const clock = { now: NOW };
  let ids = 0;
  const owner = jest.fn(async (): Promise<string | null> => OWNER);
  const outbox = createOutbox({
    store,
    owner,
    api: api.client,
    queryClient,
    kinds: OUTBOX_KINDS,
    now: () => clock.now,
    newId: () => {
      ids += 1;
      return `id${ids}`;
    },
  });
  return { outbox, api, queryClient, store, clock, owner };
}

const budget = (queryClient: QueryClient) =>
  queryClient.getQueryData<ReadonlyArray<AppBudgetEntry>>(queryKeys.budgetEntries()) ?? [];

type Months = ReturnType<typeof AppAccountDetailList.parse>;
/** The cached monthly figures. */
const months = (queryClient: QueryClient) =>
  queryClient.getQueryData<Months>(queryKeys.accountDetails()) ?? [];

const savedEdits = (store: { text: string | null }) =>
  store.text === null ? null : readOutboxFile(store.text);

const ENTRY_ID = "8c1d3c1e-3f0a-4f6e-9a57-6d1f0c2b7a99";
const NEW_ROW = {
  category: "expenses",
  name: "Swimming",
  amount: 20,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
  ownership: "sole",
};

describe("keeping an edit", () => {
  it("an add is sealed for the person, shown at once under its own id, and nothing is sent", async () => {
    const { outbox, api, queryClient, store } = setup();
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: localRowId("k1"),
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    expect(api.calls).toEqual([]);
    expect(budget(queryClient)?.map((row) => row.id)).toEqual([
      "11111111-1111-4111-8111-111111111111",
      "local-k1",
    ]);
    expect(budget(queryClient)?.[1]).toMatchObject({ name: "Swimming", amount: 20 });
    expect(store.owner).toBe(OWNER);
    expect(savedEdits(store)).toEqual([
      expect.objectContaining({
        id: "k1",
        kind: "budget.add",
        queuedAt: NOW,
        idempotencyKey: "k1",
      }),
    ]);
  });

  it("a change shows at once; a second change to the same row joins it, keeping the first values replaced", async () => {
    const { outbox, queryClient, store } = setup();
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 45, name: "Gym and pool" },
      base: { amount: 40, name: "Gym" },
      version: V1,
    });
    expect(budget(queryClient)?.[0]).toMatchObject({ amount: 45, name: "Gym and pool" });
    const edits = savedEdits(store);
    expect(edits).toHaveLength(1);
    expect(edits?.[0]).toMatchObject({
      body: { amount: 45, name: "Gym and pool" },
      base: { amount: 35, name: "Gym" },
    });
  });

  it("a change to a row added offline and not sent yet goes into the add", async () => {
    const { outbox, store } = setup();
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    await outbox.update({
      kind: "budget.update",
      target: "local-k1",
      body: { amount: 25 },
      base: { amount: 20 },
    });
    const edits = savedEdits(store);
    expect(edits).toHaveLength(1);
    expect(edits?.[0]).toMatchObject({ kind: "budget.add", body: { ...NEW_ROW, amount: 25 } });
  });

  it("while the person cannot be read (a locked iPhone) nothing is written over the saved edits", async () => {
    const store = memoryStore();
    store.owner = OWNER;
    store.text = JSON.stringify({ format: OUTBOX_FORMAT, edits: [] });
    const { outbox, owner } = setup({}, store);
    owner.mockRejectedValueOnce(new Error("locked"));
    await expect(
      outbox.add({
        id: "k1",
        kind: "budget.add",
        target: "local-k1",
        body: NEW_ROW,
        idempotencyKey: "k1",
      }),
    ).rejects.toThrow();
    expect(store.write).not.toHaveBeenCalled();
    // Readable again: the file is read first, then written.
    await outbox.add({
      id: "k2",
      kind: "budget.add",
      target: "local-k2",
      body: NEW_ROW,
      idempotencyKey: "k2",
    });
    expect(store.read).toHaveBeenCalledWith(OWNER);
    expect(savedEdits(store)?.map((edit) => edit.id)).toEqual(["k2"]);
  });
});

describe("reading the saved edits back", () => {
  it("shows each saved edit in the cached reads", async () => {
    const store = memoryStore();
    const saved: QueuedEdit = {
      id: "e1",
      kind: "budget.update",
      queuedAt: NOW,
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 50 },
      base: { amount: 35 },
      version: V1,
    };
    store.owner = OWNER;
    store.text = JSON.stringify({ format: OUTBOX_FORMAT, edits: [saved] });
    const { outbox, queryClient } = setup({}, store);
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.load();
    expect(outbox.getState().edits).toEqual([saved]);
    expect(budget(queryClient)?.[0]?.amount).toBe(50);
  });

  it.each([
    ["another format", { format: OUTBOX_FORMAT + 1, edits: [] }],
    [
      "an edit of an unknown kind",
      { format: OUTBOX_FORMAT, edits: [{ id: "e", kind: "tax.seal" }] },
    ],
    ["not JSON", "{"],
  ])("drops a file of %s, never sending what it holds", async (_name, content) => {
    const store = memoryStore();
    store.owner = OWNER;
    store.text = typeof content === "string" ? content : JSON.stringify(content);
    const { outbox } = setup({}, store);
    await outbox.load();
    expect(outbox.getState().edits).toEqual([]);
    expect(store.wipes).toBe(1);
  });
});

describe("sending", () => {
  it("sends in the order made, an add with its own key, and puts Flump's answers in place", async () => {
    const created = gym({
      id: "22222222-2222-4222-8222-222222222222",
      name: "Swimming",
      amount: 20,
      updatedAt: V3,
    });
    const { outbox, api, queryClient, store } = setup({
      "POST /budget-entries": () => created,
      "PATCH /budget-entries/11111111-1111-4111-8111-111111111111": () =>
        gym({ amount: 40, updatedAt: V3 }),
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.flush();
    expect(api.calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      "POST /budget-entries",
      "PATCH /budget-entries/11111111-1111-4111-8111-111111111111",
    ]);
    expect(api.calls[0]?.idempotencyKey).toBe("k1");
    expect(api.calls[1]?.ifMatch).toBe(`"${V1}"`);
    expect(budget(queryClient)?.map((row) => [row.id, row.amount])).toEqual([
      ["11111111-1111-4111-8111-111111111111", 40],
      ["22222222-2222-4222-8222-222222222222", 20],
    ]);
    expect(outbox.getState().edits).toEqual([]);
    expect(store.text).toBeNull();
  });

  it("a send answered after the session's cache was let go lands in that cache, never the next one", async () => {
    let answer: (row: unknown) => void = ignore;
    const { outbox, queryClient } = setup({
      "PATCH /budget-entries/11111111-1111-4111-8111-111111111111": () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    const sending = outbox.flush();
    await tick();
    // Signed out while Flump answered: the next session has a cache of its own.
    const next = testQueryClient();
    outbox.setQueryClient(next);
    answer(gym({ amount: 40, updatedAt: V3 }));
    await sending;
    expect(next.getQueryCache().getAll()).toEqual([]);
    expect(budget(queryClient).map((row) => row.amount)).toEqual([40]);
  });

  it("shows a waiting edit in the cache it was last given", async () => {
    const { outbox } = setup();
    const next = testQueryClient();
    outbox.setQueryClient(next);
    next.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    expect(budget(next).map((row) => row.amount)).toEqual([40]);
  });

  it("stops when Flump cannot be reached and keeps every edit for the next run", async () => {
    let reachable = false;
    const { outbox, api } = setup({
      "POST /budget-entries": () =>
        reachable ? gym({ id: "22222222-2222-4222-8222-222222222222" }) : fail("unavailable"),
    });
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    await outbox.add({
      id: "k2",
      kind: "budget.add",
      target: "local-k2",
      body: NEW_ROW,
      idempotencyKey: "k2",
    });
    await outbox.flush();
    // The second waits behind the first: nothing is sent out of order.
    expect(api.calls).toHaveLength(1);
    expect(outbox.getState().edits.map((edit) => edit.id)).toEqual(["k1", "k2"]);
    reachable = true;
    await outbox.flush();
    // The same key again, so an add that landed unseen is replayed, not made twice.
    expect(api.calls.map((call) => call.idempotencyKey)).toEqual(["k1", "k1", "k2"]);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a 429 loses nothing: every edit waits as typed and goes on the next run, under the same key", async () => {
    let held = true;
    const { outbox, api } = setup({
      "POST /budget-entries": () =>
        held
          ? fail("rate-limited", 429)
          : gym({ id: "22222222-2222-4222-8222-222222222222", ...NEW_ROW }),
    });
    const add = (id: string) =>
      outbox.add({
        id,
        kind: "budget.add",
        target: `local-${id}`,
        body: NEW_ROW,
        idempotencyKey: id,
      });
    await add("k1");
    await add("k2");
    await outbox.flush();
    // The run stops at the first, so waiting edits do not add to the count.
    expect(api.calls).toHaveLength(1);
    expect(outbox.getState().edits).toEqual([
      expect.objectContaining({ id: "k1", body: NEW_ROW }),
      expect.objectContaining({ id: "k2", body: NEW_ROW }),
    ]);
    expect(outbox.getState().edits.every((edit) => edit.check === undefined)).toBe(true);
    held = false;
    await outbox.flush();
    expect(api.calls.map((call) => call.idempotencyKey)).toEqual(["k1", "k1", "k2"]);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("an add first sent more than a day ago is not sent blind: the person is asked, and the list read again", async () => {
    const { outbox, api, clock } = setup({
      "POST /budget-entries": () => fail("unavailable"),
      "GET /budget-entries": () => [gym()],
    });
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    await outbox.flush();
    expect(outbox.getState().edits[0]?.sentAt).toBe(NOW);
    // Just inside: sent again under the same key.
    clock.now = NOW + LOST_ADD_AFTER_MS;
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "POST")).toHaveLength(2);
    // Past it: asked, not sent.
    clock.now = NOW + LOST_ADD_AFTER_MS + 1;
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "POST")).toHaveLength(2);
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "maybeSaved" });
  });

  it("asked about a lost add, 'mine' sends it with a new key and 'theirs' drops it", async () => {
    const { outbox, api, clock } = setup({ "POST /budget-entries": () => fail("unavailable") });
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    await outbox.add({
      id: "k2",
      kind: "budget.add",
      target: "local-k2",
      body: NEW_ROW,
      idempotencyKey: "k2",
    });
    await outbox.flush();
    clock.now = NOW + LOST_ADD_AFTER_MS + 1;
    // k2 was never sent, so it goes (and fails) while k1 is asked about.
    await outbox.flush();
    expect(outbox.getState().edits.map((e) => e.check?.reason ?? "waits")).toEqual([
      "maybeSaved",
      "waits",
    ]);
    await outbox.resolve("k1", "mine");
    await outbox.flush();
    const k1 = outbox.getState().edits.find((edit) => edit.id === "k1");
    expect(k1?.idempotencyKey).not.toBe("k1");
    // Sent first, under its new key (and, Flump still unreachable, nothing after it).
    expect(api.calls.at(-1)?.idempotencyKey).toBe(k1?.idempotencyKey);
    await outbox.resolve("k2", "theirs");
    expect(outbox.getState().edits.map((edit) => edit.id)).toEqual(["k1", "k2"]);
  });

  it("'It is already there' to a lost add keeps a later change to its row for the person, never dropped unseen", async () => {
    const { outbox, api, clock, store } = setup({
      "POST /budget-entries": () => fail("unavailable"),
    });
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    await outbox.flush();
    // Made after the add's first send, so kept on its own, not folded in.
    await outbox.update({
      kind: "budget.update",
      target: "local-k1",
      body: { amount: 25 },
      base: { amount: 20 },
    });
    clock.now = NOW + LOST_ADD_AFTER_MS + 1;
    await outbox.flush();
    expect(outbox.getState().edits.map((e) => e.check?.reason ?? "waits")).toEqual([
      "maybeSaved",
      "waits",
    ]);
    const posts = api.calls.length;
    await outbox.resolve("k1", "theirs");
    await outbox.flush();
    const expected = [
      expect.objectContaining({
        id: "id1",
        target: "local-k1",
        body: { amount: 25 },
        check: { reason: "unmatched" },
      }),
    ];
    expect(outbox.getState().edits).toEqual(expected);
    expect(savedEdits(store)).toEqual(expected);
    // Nothing more is sent: the id Flump gave the row is not known here.
    expect(api.calls).toHaveLength(posts);
    // The person removes it.
    await outbox.resolve("id1", "theirs");
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a change to a row added offline after the add was sent goes to the id Flump gave it", async () => {
    let up = false;
    const { outbox, api } = setup({
      "POST /budget-entries": () =>
        up
          ? gym({ id: "99999999-9999-4999-8999-999999999999", amount: 20, updatedAt: V3 })
          : fail("unavailable"),
      "PATCH /budget-entries/99999999-9999-4999-8999-999999999999": () =>
        gym({ id: "99999999-9999-4999-8999-999999999999", amount: 25, updatedAt: V3 }),
    });
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    await outbox.flush();
    await outbox.update({
      kind: "budget.update",
      target: "local-k1",
      body: { amount: 25 },
      base: { amount: 20 },
    });
    expect(outbox.getState().edits).toHaveLength(2);
    up = true;
    await outbox.flush();
    expect(api.calls.at(-1)).toMatchObject({
      method: "PATCH",
      path: "/budget-entries/99999999-9999-4999-8999-999999999999",
      ifMatch: `"${V3}"`,
    });
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a body Flump refuses waits for the person and holds back later changes to the same row only", async () => {
    const { outbox, api } = setup({
      "PATCH /budget-entries/11111111-1111-4111-8111-111111111111": () =>
        fail("client", 400, "validation_failed"),
      "PATCH /budget-entries/22222222-2222-4222-8222-222222222222": () =>
        gym({ id: "22222222-2222-4222-8222-222222222222" }),
    });
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.update({
      kind: "budget.update",
      target: "22222222-2222-4222-8222-222222222222",
      body: { amount: 10 },
      base: { amount: 5 },
      version: V1,
    });
    await outbox.flush();
    expect(outbox.getState().edits).toEqual([
      expect.objectContaining({
        target: "11111111-1111-4111-8111-111111111111",
        check: { reason: "refused", kind: "client" },
      }),
    ]);
    await outbox.flush();
    // Not sent again until the person chooses.
    expect(
      api.calls.filter(
        (call) => call.path === "/budget-entries/11111111-1111-4111-8111-111111111111",
      ),
    ).toHaveLength(1);
  });
});

describe("a row changed elsewhere (412): merged field by field", () => {
  it("another field changed elsewhere: sent again with the new version, both changes kept", async () => {
    const { outbox, api } = setup(refusedOnce(gym({ name: "Gym (web)", updatedAt: V2 })));
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.flush();
    const patches = api.calls.filter((call) => call.method === "PATCH");
    expect(patches.map((call) => call.ifMatch)).toEqual([`"${V1}"`, `"${V2}"`]);
    expect(patches[1]?.body).toEqual({ amount: 40 });
    expect(outbox.getState().edits).toEqual([]);
  });

  it("the same field changed elsewhere to something else: asks, with the saved value", async () => {
    const { outbox, api } = setup(refusedOnce(gym({ amount: 38, updatedAt: V2 })));
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.flush();
    expect(outbox.getState().edits[0]?.check).toEqual({
      reason: "clash",
      theirs: { amount: 38 },
      version: V2,
    });
    expect(api.calls.filter((call) => call.method === "PATCH")).toHaveLength(1);
  });

  it("the same field changed elsewhere to the same value (or the first send landed unseen): nothing sent again", async () => {
    const { outbox, api } = setup(refusedOnce(gym({ amount: 40, updatedAt: V2 })));
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH")).toHaveLength(1);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("the row was deleted elsewhere: asks, and never sends again", async () => {
    const { outbox } = setup({
      "PATCH /budget-entries/11111111-1111-4111-8111-111111111111": () =>
        fail("client", 412, "precondition_failed"),
      "GET /budget-entries": () => [],
    });
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.flush();
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "gone" });
  });

  it("the area is not open to this person yet (rollout flags): the change waits, never dropped as gone", async () => {
    const { api, outbox } = setup({
      "PATCH /budget-entries/11111111-1111-4111-8111-111111111111": () =>
        fail("not-found", 404, "feature_disabled"),
    });
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH")).toHaveLength(1);
    const [edit] = outbox.getState().edits;
    expect(edit?.body).toEqual({ amount: 40 });
    expect(edit?.check).toBeUndefined();
  });

  it("a change held by a closed area does not hold up changes in other areas behind it", async () => {
    const { api, outbox } = setup({
      "PATCH /budget-entries/11111111-1111-4111-8111-111111111111": () =>
        fail("not-found", 404, "feature_disabled"),
      "PATCH /budget-entries/22222222-2222-4222-8222-222222222222": () => gym({ amount: 7 }),
    });
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.update({
      kind: "budget.update",
      target: "22222222-2222-4222-8222-222222222222",
      body: { amount: 7 },
      base: { amount: 6 },
      version: V1,
    });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH")).toHaveLength(2);
    expect(outbox.getState().edits.map((edit) => edit.target)).toEqual([
      "11111111-1111-4111-8111-111111111111",
    ]);
  });

  it("'mine' sends the phone's value over the saved one; 'theirs' drops that field and sends the rest", async () => {
    const mine = setup(refusedOnce(gym({ amount: 38, updatedAt: V2 })));
    await mine.outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await mine.outbox.flush();
    await mine.outbox.resolve(mine.outbox.getState().edits[0]?.id ?? "", "mine");
    await mine.outbox.flush();
    const sent = mine.api.calls.filter((call) => call.method === "PATCH").at(-1);
    expect(sent?.body).toEqual({ amount: 40 });
    // Against the version the person saw, not blind.
    expect(sent?.ifMatch).toBe(`"${V2}"`);
    expect(mine.outbox.getState().edits).toEqual([]);

    const theirs = setup({
      "PATCH /budget-entries/11111111-1111-4111-8111-111111111111": (() => {
        let first = true;
        return (body: unknown) => {
          if (first) {
            first = false;
            fail("client", 412, "precondition_failed");
          }
          return gym({ ...fieldValues(body), updatedAt: V3 });
        };
      })(),
      "GET /budget-entries": () => [gym({ amount: 38, updatedAt: V2 })],
    });
    await theirs.outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40, name: "Gym and pool" },
      base: { amount: 35, name: "Gym" },
      version: V1,
    });
    await theirs.outbox.flush();
    await theirs.outbox.resolve(theirs.outbox.getState().edits[0]?.id ?? "", "theirs");
    await theirs.outbox.flush();
    const last = theirs.api.calls.filter((call) => call.method === "PATCH").at(-1);
    expect(last?.body).toEqual({ name: "Gym and pool" });
    expect(last?.ifMatch).toBe(`"${V2}"`);
  });
});

describe("dropping and forgetting", () => {
  it("discarding a change puts the replaced values back on screen at once", async () => {
    const { outbox, queryClient } = setup();
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    expect(budget(queryClient)?.[0]?.amount).toBe(40);
    await outbox.discard(outbox.getState().edits[0]?.id ?? "");
    expect(budget(queryClient)?.[0]?.amount).toBe(35);
  });

  it("discarding an add takes its row away, with any change waiting on it", async () => {
    const { outbox, queryClient, store } = setup({
      "POST /budget-entries": () => fail("unavailable"),
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    await outbox.flush();
    await outbox.update({
      kind: "budget.update",
      target: "local-k1",
      body: { amount: 25 },
      base: { amount: 20 },
    });
    await outbox.discard("k1");
    expect(budget(queryClient)?.map((row) => row.id)).toEqual([
      "11111111-1111-4111-8111-111111111111",
    ]);
    expect(outbox.getState().edits).toEqual([]);
    expect(store.text).toBeNull();
  });

  it("a wipe forgets everything, in memory and on the phone, and a run under way stops", async () => {
    const answer = gym({ id: "22222222-2222-4222-8222-222222222222" });
    const gate: Gate = { release: ignore };
    const { outbox, api, store } = setup({
      "POST /budget-entries": () =>
        new Promise((resolve) => {
          gate.release = resolve;
        }),
    });
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    await outbox.add({
      id: "k2",
      kind: "budget.add",
      target: "local-k2",
      body: NEW_ROW,
      idempotencyKey: "k2",
    });
    const run = outbox.flush();
    while (api.calls.length === 0) {
      await tick();
    }
    await outbox.wipe();
    gate.release(answer);
    await run;
    expect(outbox.getState().edits).toEqual([]);
    expect(store.text).toBeNull();
    expect(api.calls).toHaveLength(1);
  });
});

describe("edits made while a run is sending (review, 11 December 2026)", () => {
  const GYM = "11111111-1111-4111-8111-111111111111";

  it("a change to the row being sent is kept and sent after, never dropped by the answer", async () => {
    const gate: Gate = { release: ignore };
    const { outbox, api, store } = setup({
      [`PATCH /budget-entries/${GYM}`]: (body: unknown) =>
        api.calls.filter((c) => c.method === "PATCH").length === 1
          ? new Promise((resolve) => {
              gate.release = resolve;
            })
          : gym({ ...fieldValues(body), updatedAt: V3 }),
    });
    await outbox.update({
      kind: "budget.update",
      target: GYM,
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    const run = outbox.flush();
    while (api.calls.length === 0) {
      await tick();
    }
    // The person changes the name while the amount is on its way.
    await outbox.update({
      kind: "budget.update",
      target: GYM,
      body: { name: "Pool" },
      base: { name: "Gym" },
      version: V1,
    });
    expect(outbox.getState().edits).toHaveLength(2);
    gate.release(gym({ amount: 40, updatedAt: V2 }));
    await run;
    await outbox.flush();
    const patches = api.calls.filter((c) => c.method === "PATCH").map((c) => c.body);
    expect(patches).toEqual([{ amount: 40 }, { name: "Pool" }]);
    expect(outbox.getState().edits).toEqual([]);
    expect(store.text).toBeNull();
  });

  it("an add kept while another send lands is not lost, in memory or on the phone", async () => {
    const gate: Gate = { release: ignore };
    const { outbox, api, store } = setup({
      "POST /budget-entries": () =>
        new Promise((resolve) => {
          gate.release = resolve;
        }),
    });
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    const run = outbox.flush();
    while (api.calls.length === 0) {
      await tick();
    }
    // The connection drops; the person adds another entry, kept here.
    const second = outbox.add({
      id: "k2",
      kind: "budget.add",
      target: "local-k2",
      body: { ...NEW_ROW, name: "Cinema" },
      idempotencyKey: "k2",
    });
    gate.release(gym({ id: "22222222-2222-4222-8222-222222222222" }));
    await second;
    // The run sends k2 too once k1 lands; held here, so it stays.
    expect(outbox.getState().edits.map((e) => e.id)).toContain("k2");
    expect(savedEdits(store)?.map((e) => e.id)).toContain("k2");
    gate.release(gym({ id: "33333333-3333-4333-8333-333333333333", name: "Cinema" }));
    await run;
  });

  it("a flush asked for while a run goes on runs again once it ends", async () => {
    const gate: Gate = { release: ignore };
    let posts = 0;
    const { outbox } = setup({
      "POST /budget-entries": () => {
        posts += 1;
        return posts === 1
          ? new Promise((resolve) => {
              gate.release = resolve;
            })
          : gym({ id: "33333333-3333-4333-8333-333333333333" });
      },
    });
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    const run = outbox.flush();
    while (posts === 0) {
      await tick();
    }
    // Added after the run read its list: only a second run sends it.
    await outbox.add({
      id: "k2",
      kind: "budget.add",
      target: "local-k2",
      body: NEW_ROW,
      idempotencyKey: "k2",
    });
    void outbox.flush();
    gate.release(gym({ id: "22222222-2222-4222-8222-222222222222" }));
    await run;
    while (outbox.getState().edits.length > 0) {
      await tick();
    }
    expect(posts).toBe(2);
  });
});

describe("showIn", () => {
  it("shows every waiting edit for that read again after a fetch, and leaves other reads alone", async () => {
    const { outbox, queryClient } = setup();
    await outbox.update({
      kind: "budget.update",
      target: "11111111-1111-4111-8111-111111111111",
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    await outbox.add({
      id: "k1",
      kind: "budget.add",
      target: "local-k1",
      body: NEW_ROW,
      idempotencyKey: "k1",
    });
    // A fetch lands with the row as saved, and nothing of the add.
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()], { updatedAt: 1234 });
    expect(outbox.shownKeys()).toEqual([queryKeys.budgetEntries()]);
    outbox.showIn(queryKeys.budgetEntries(), 1234);
    const shown = () => budget(queryClient).map((row) => [row.id, row.amount]);
    expect(shown()).toEqual([
      ["11111111-1111-4111-8111-111111111111", 40],
      ["local-k1", 20],
    ]);
    // The read keeps the time it was fetched.
    expect(queryClient.getQueryState(queryKeys.budgetEntries())?.dataUpdatedAt).toBe(1234);
    // Twice gives the same.
    outbox.showIn(queryKeys.budgetEntries());
    expect(shown()).toEqual([
      ["11111111-1111-4111-8111-111111111111", 40],
      ["local-k1", 20],
    ]);
    const accounts = [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", type: "Current", balance: 10 }];
    queryClient.setQueryData(queryKeys.accounts(), accounts);
    outbox.showIn(queryKeys.accounts());
    expect(queryClient.getQueryData(queryKeys.accounts())).toBe(accounts);
  });
});

describe("account changes", () => {
  it("a balance changed offline shows in the accounts and goes with If-Match; months are read again", async () => {
    const { outbox, api, queryClient } = setup({
      "PATCH /accounts/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa": () => ({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        balance: 1500,
        updatedAt: V3,
      }),
      "GET /accounts": () => [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          type: "current",
          balance: 1500,
          updatedAt: V3,
        },
      ],
    });
    queryClient.setQueryData(queryKeys.accounts(), [
      { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", type: "current", balance: 1200, updatedAt: V1 },
    ]);
    await outbox.update({
      kind: "account.update",
      target: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      body: { balance: 1500 },
      base: { balance: 1200 },
      version: V1,
    });
    expect(
      queryClient.getQueryData<Array<{ balance: number }>>(queryKeys.accounts())?.[0]?.balance,
    ).toBe(1500);
    await outbox.flush();
    expect(api.calls[0]).toMatchObject({
      method: "PATCH",
      path: "/accounts/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      body: { balance: 1500 },
      ifMatch: `"${V1}"`,
    });
    expect(queryClient.getQueryState(queryKeys.accounts())?.isInvalidated).toBe(true);
  });

  const ACCOUNT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const SEPTEMBER_ROW = {
    id: 7,
    accountId: ACCOUNT,
    year: 2026,
    month: 9,
    value: 1200,
    asOfDate: "2026-09-30",
    source: "manual",
  };
  it("a kept balance is shown as the London month's figure, as Flump records it: 23:30 UTC on 30 September is 1 October", async () => {
    const { outbox, queryClient, clock } = setup();
    // 30 September 2026 23:30 UTC is 1 October 00:30 in London (BST): Flump's month is October.
    clock.now = Date.UTC(2026, 8, 30, 23, 30);
    queryClient.setQueryData(queryKeys.accounts(), [
      { id: ACCOUNT, type: "Current", balance: 1200, updatedAt: V1 },
    ]);
    queryClient.setQueryData(queryKeys.accountDetails(), [SEPTEMBER_ROW]);
    await outbox.update({
      kind: "account.update",
      target: ACCOUNT,
      body: { balance: 1500 },
      base: { balance: 1200 },
      version: V1,
    });
    expect(months(queryClient)).toEqual([
      SEPTEMBER_ROW,
      {
        accountId: ACCOUNT,
        year: 2026,
        month: 10,
        value: 1500,
        asOfDate: "2026-10-01",
        source: "manual",
        importBatchId: null,
        updatedAt: "2026-09-30T23:30:00.000Z",
        shownBalance: { edit: "id1", month: "2026-10", saved: null },
      },
    ]);
    // Dropped: the month it added goes, and the balance is back.
    await outbox.discard("id1");
    expect(months(queryClient)).toEqual([SEPTEMBER_ROW]);
    expect(
      queryClient.getQueryData<Array<{ balance: number }>>(queryKeys.accounts())?.[0]?.balance,
    ).toBe(1200);
  });

  it("a kept balance in a month already recorded writes over that month's figure", async () => {
    const { outbox, queryClient, clock } = setup();
    // 30 September 2026 12:00 UTC: still September in London.
    clock.now = Date.UTC(2026, 8, 30, 12, 0);
    queryClient.setQueryData(queryKeys.accounts(), [
      { id: ACCOUNT, type: "Current", balance: 1200, updatedAt: V1 },
    ]);
    // Saved by an import on 2 September: Flump's write makes it the person's own again.
    const saved = {
      ...SEPTEMBER_ROW,
      asOfDate: "2026-09-02",
      source: "agent",
      importBatchId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      updatedAt: "2026-09-02T08:00:00.000Z",
    };
    queryClient.setQueryData(queryKeys.accountDetails(), [saved]);
    await outbox.update({
      kind: "account.update",
      target: ACCOUNT,
      body: { balance: 1500 },
      base: { balance: 1200 },
      version: V1,
    });
    // As `upsertCurrentMonthHistory` writes it: today's London date, by hand, no import's, now.
    expect(months(queryClient)).toEqual([
      {
        ...SEPTEMBER_ROW,
        value: 1500,
        asOfDate: "2026-09-30",
        source: "manual",
        importBatchId: null,
        updatedAt: "2026-09-30T12:00:00.000Z",
        shownBalance: { edit: "id1", month: "2026-09", saved },
      },
    ]);
    // Dropped offline (the months cannot be read again): the saved row is back as it was.
    await outbox.discard("id1");
    expect(months(queryClient)).toEqual([saved]);
  });

  it("a dropped balance takes out only its own month's row, not another month's at the same figure", async () => {
    const { outbox, queryClient, clock } = setup();
    clock.now = Date.UTC(2026, 9, 15, 12, 0);
    queryClient.setQueryData(queryKeys.accounts(), [
      { id: ACCOUNT, type: "Current", balance: 1200, updatedAt: V1 },
    ]);
    // September's figure not yet given an id (a check-in kept here), at the figure typed now.
    const september = { accountId: ACCOUNT, year: 2026, month: 9, value: 1500 };
    queryClient.setQueryData(queryKeys.accountDetails(), [september]);
    await outbox.update({
      kind: "account.update",
      target: ACCOUNT,
      body: { balance: 1500 },
      base: { balance: 1200 },
      version: V1,
    });
    expect(months(queryClient).map((row) => row.month)).toEqual([9, 10]);
    await outbox.discard("id1");
    expect(months(queryClient)).toEqual([september]);
  });

  it("a change with no balance (a rename) leaves the months as they are", async () => {
    const { outbox, queryClient } = setup();
    queryClient.setQueryData(queryKeys.accounts(), [
      { id: ACCOUNT, type: "Current", name: "Bank", balance: 1200, updatedAt: V1 },
    ]);
    queryClient.setQueryData(queryKeys.accountDetails(), [SEPTEMBER_ROW]);
    await outbox.update({
      kind: "account.update",
      target: ACCOUNT,
      body: { name: "Main bank" },
      base: { name: "Bank" },
      version: V1,
    });
    expect(months(queryClient)).toEqual([SEPTEMBER_ROW]);
  });
});

/** A waiting change to `target` setting `body`'s fields. */
const waitingChange = (target: string, body: EditFields): QueuedEdit => ({
  id: "e1",
  kind: "profile.update",
  queuedAt: NOW,
  target,
  body,
});

describe("changesWatched: what a page's 'Not sent yet' mark follows", () => {
  const edit = waitingChange;
  it("a whole row: any change to it", () => {
    expect(changesWatched(edit(PROFILE_ROW, { firstName: "Ann" }), [PROFILE_ROW])).toBe(true);
    expect(changesWatched(edit("other", { firstName: "Ann" }), [PROFILE_ROW])).toBe(false);
  });

  it("some fields of a row: only a change to one of them", () => {
    const watched = [{ row: PROFILE_ROW, fields: ["pensionPercent", "birthYear"] }];
    expect(changesWatched(edit(PROFILE_ROW, { annualSalary: 60_000 }), watched)).toBe(false);
    expect(
      changesWatched(edit(PROFILE_ROW, { annualSalary: 60_000, birthYear: 1980 }), watched),
    ).toBe(true);
    // The same field of another row is not this one.
    expect(changesWatched(edit("other", { pensionPercent: 5 }), watched)).toBe(false);
  });
});

describe("sameValue", () => {
  it.each([
    [40, "40.00", true],
    [40, "40.01", false],
    [null, undefined, true],
    ["Gym", "gym", false],
    [false, null, false],
  ])("%p and %p are the same: %p", (a, b, same) => {
    expect(sameValue(a, b)).toBe(same);
  });
});

describe("sameValue on lists and groups", () => {
  it.each([
    [["plan_1"], ["plan_1"], true],
    [["plan_1"], ["plan_2"], false],
    [["plan_1", "plan_2"], ["plan_2", "plan_1"], false],
    [["plan_1"], [], false],
    [[], null, false],
    [{ lower: 0.02, middle: 0.05 }, { middle: "0.05", lower: 0.02 }, true],
    [{ lower: 0.02, middle: 0.05 }, { lower: 0.02 }, false],
    [{ kind: "typed", yearlyAmount: 20_000 }, { kind: "typed", yearlyAmount: 21_000 }, false],
    [{ kind: "typed" }, ["typed"], false],
  ])("%p and %p are the same: %p", (a, b, same) => {
    expect(sameValue(a, b)).toBe(same);
  });
});

describe("pay and profile details (owner, 11 December 2026)", () => {
  const PROFILE = { annualSalary: 42_000, studentLoanPlans: ["PLAN_2"], updatedAt: V1 };

  it("a change with a list in it is kept whole on the phone and read back the same", async () => {
    const { outbox, store } = setup();
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: { studentLoanPlans: ["PLAN_1"] },
      base: { studentLoanPlans: ["PLAN_2"] },
      version: V1,
    });
    expect(savedEdits(store)?.[0]).toMatchObject({
      body: { studentLoanPlans: ["PLAN_1"] },
      base: { studentLoanPlans: ["PLAN_2"] },
    });
  });

  it("a tax pot choice whose area has closed never holds up the other edits kept with it", async () => {
    const { outbox, api } = setup({
      "PATCH /user-profile": (body: unknown) =>
        fieldValues(body)?.taxPotAccountId || fieldValues(body)?.taxPotPaymentsOnAccount
          ? fail("not-found", 404, "feature_disabled")
          : { ...PROFILE, ...fieldValues(body), updatedAt: V2 },
    });
    const keep = (body: EditFields, base: EditFields) =>
      outbox.update({ kind: "profile.update", target: "profile", body, base, version: V1 });
    const pot = { taxPotAccountId: "11111111-1111-4111-8111-111111111111" };
    await keep(pot, { taxPotAccountId: null });
    await outbox.flush();
    // On its own it waits, as any edit in a closed area does: it is never said to be saved.
    expect(outbox.getState().edits.map((edit) => edit.body)).toEqual([pot]);
    await keep({ annualSalary: 45_000 }, { annualSalary: 42_000 });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH").at(-1)?.body).toEqual({
      annualSalary: 45_000,
    });
    expect(outbox.getState().edits).toEqual([]);
    await keep(
      { taxPotPaymentsOnAccount: true, annualSalary: 46_000 },
      { taxPotPaymentsOnAccount: false, annualSalary: 45_000 },
    );
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH").at(-1)?.body).toEqual({
      annualSalary: 46_000,
    });
    expect(outbox.getState().edits).toEqual([]);
  });

  it.each([
    [{ taxPotAccountId: null, taxPotPaymentsOnAccount: true }, { taxPotAccountId: null }],
    [
      { taxPotAccountId: "11111111-1111-4111-8111-111111111111", taxPotPaymentsOnAccount: false },
      { taxPotPaymentsOnAccount: false },
    ],
  ])("still sends the part of a tax pot change that needs no area: %j", async (body, sent) => {
    const { outbox, api } = setup({
      "PATCH /user-profile": (update: unknown) => {
        const fields = fieldValues(update);
        return fields?.taxPotAccountId || fields?.taxPotPaymentsOnAccount
          ? fail("not-found", 404, "feature_disabled")
          : { ...PROFILE, ...fields, updatedAt: V2 };
      },
    });
    const base = { taxPotAccountId: null, taxPotPaymentsOnAccount: true };
    await outbox.update({ kind: "profile.update", target: "profile", body, base, version: V1 });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH").at(-1)?.body).toEqual(sent);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("shows at once in the profile, goes with If-Match, and merges with a salary changed elsewhere", async () => {
    let first = true;
    const { outbox, api, queryClient } = setup({
      "PATCH /user-profile": (body: unknown) => {
        if (first) {
          first = false;
          fail("client", 412, "precondition_failed");
        }
        return { ...PROFILE, annualSalary: 45_000, ...fieldValues(body), updatedAt: V3 };
      },
      "GET /user-profile": () => ({ ...PROFILE, annualSalary: 45_000, updatedAt: V2 }),
    });
    queryClient.setQueryData(queryKeys.userProfile(), PROFILE);
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: { studentLoanPlans: ["PLAN_1"] },
      base: { studentLoanPlans: ["PLAN_2"] },
      version: V1,
    });
    expect(queryClient.getQueryData(queryKeys.userProfile())).toMatchObject({
      studentLoanPlans: ["PLAN_1"],
    });
    await outbox.flush();
    const patches = api.calls.filter((call) => call.method === "PATCH");
    expect(patches.map((call) => call.ifMatch)).toEqual([`"${V1}"`, `"${V2}"`]);
    expect(patches[1]?.body).toEqual({ studentLoanPlans: ["PLAN_1"] });
    expect(outbox.getState().edits).toEqual([]);
    expect(queryClient.getQueryData(queryKeys.userProfile())).toMatchObject({
      annualSalary: 45_000,
      studentLoanPlans: ["PLAN_1"],
      updatedAt: V3,
    });
  });

  it.each([
    [
      "an amount per pay day",
      { payBasis: "salary", payFrequency: "weekly", payDayAmount: 520, annualSalary: 27_040 },
      { annualSalary: 45_000, payFrequency: "monthly", payDayAmount: null },
    ],
    [
      "hourly pay",
      {
        payFrequency: "weekly",
        payBasis: "hourly",
        hourlyRate: 12.5,
        usualHoursAWeek: 30,
        annualSalary: 19_500,
      },
      {
        annualSalary: 45_000,
        payFrequency: "monthly",
        payBasis: "salary",
        hourlyRate: null,
        usualHoursAWeek: null,
      },
    ],
  ])(
    "keeping a salary saved elsewhere drops all of %s, and sends the rest",
    async (_, pay, shown) => {
      let sends = 0;
      const saved = { ...PROFILE, annualSalary: 45_000, updatedAt: V2 };
      const { outbox, api } = setup({
        "PATCH /user-profile": (body: unknown) => {
          sends += 1;
          if (sends === 1) {
            fail("client", 412, "precondition_failed");
          }
          return { ...saved, ...fieldValues(body), updatedAt: V3 };
        },
        "GET /user-profile": () => ({ ...saved, payBasis: "salary", payFrequency: "monthly" }),
      });
      await outbox.update({
        kind: "profile.update",
        target: "profile",
        body: { ...pay, taxRegion: "SCOTLAND" },
        base: { annualSalary: 42_000, payBasis: "salary", payFrequency: "monthly" },
        version: V1,
      });
      await outbox.flush();
      const [edit] = outbox.getState().edits;
      // Only the salary clashes, yet every pay answer that would go with it is shown.
      expect(edit?.check?.reason === "clash" && edit.check.theirs).toEqual(shown);
      await outbox.resolve(edit?.id ?? "", "theirs");
      await outbox.flush();
      // Any of the pay answers alone would have Flump work out a salary over the 45,000 kept.
      expect(api.calls.filter((call) => call.method === "PATCH").at(-1)?.body).toEqual({
        taxRegion: "SCOTLAND",
      });
    },
  );

  it.each([
    // Web picked twice a month, which Flump still sends as "monthly".
    ["weekly, picked here from monthly", "monthly", "weekly"],
    ["monthly, picked here from weekly", "weekly", "monthly"],
  ])("pay twice a month saved elsewhere clashes with %s", async (_, was, picked) => {
    const { outbox, api } = setup({
      "PATCH /user-profile": () => fail("client", 412, "precondition_failed"),
      "GET /user-profile": () => ({
        ...PROFILE,
        payFrequency: "monthly",
        paidTwiceAMonth: true,
        updatedAt: V2,
      }),
    });
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: { payFrequency: picked, paidTwiceAMonth: false },
      base: { payFrequency: was, paidTwiceAMonth: false },
      version: V1,
    });
    await outbox.flush();
    expect(outbox.getState().edits[0]?.check).toMatchObject({
      reason: "clash",
      theirs: { paidTwiceAMonth: true },
    });
    // Sent as an older backend takes it: "not twice a month" was already so.
    expect(api.calls.find((call) => call.method === "PATCH")?.body).toEqual({
      payFrequency: picked,
    });
  });

  const WEEKLY = { payFrequency: "weekly", paidTwiceAMonth: false };
  const MONTHLY = { payFrequency: "monthly", paidTwiceAMonth: false };
  const TWICE = { payFrequency: "monthly", paidTwiceAMonth: true };

  it.each([
    // Each field alone matches what was there before or what was picked here.
    ["monthly, over weekly to twice a month", WEEKLY, MONTHLY, TWICE, TWICE],
    ["monthly, over twice a month to weekly", TWICE, MONTHLY, WEEKLY, { payFrequency: "weekly" }],
    // Kept by an app from before pay twice a month, with the one field.
    [
      "twice a month, over an older app's monthly to weekly",
      { payFrequency: "monthly" },
      TWICE,
      { payFrequency: "weekly" },
      WEEKLY,
    ],
    [
      "twice a month, over an older app's weekly to monthly",
      { payFrequency: "weekly" },
      TWICE,
      { payFrequency: "monthly" },
      MONTHLY,
    ],
  ])("asks about a pay frequency saved elsewhere: %s", async (_, base, saved, body, sent) => {
    let sends = 0;
    const row = { ...PROFILE, ...saved, updatedAt: V2 };
    const { outbox, api } = setup({
      "PATCH /user-profile": (change: unknown) => {
        sends += 1;
        if (sends === 1) {
          fail("client", 412, "precondition_failed");
        }
        return { ...row, ...fieldValues(change), updatedAt: V3 };
      },
      "GET /user-profile": () => row,
    });
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body,
      base,
      version: V1,
    });
    await outbox.flush();
    const [edit] = outbox.getState().edits;
    expect(edit?.check?.reason === "clash" && edit.check.theirs).toEqual(saved);
    await outbox.resolve(edit?.id ?? "", "mine");
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH").at(-1)?.body).toEqual(sent);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("does not ask about pay when the profile was read before Flump had twice a month", async () => {
    let sends = 0;
    const row = { ...PROFILE, ...MONTHLY, taxRegion: "WALES", updatedAt: V2 };
    const { outbox, api } = setup({
      "PATCH /user-profile": (change: unknown) => {
        sends += 1;
        if (sends === 1) {
          fail("client", 412, "precondition_failed");
        }
        return { ...row, ...fieldValues(change), updatedAt: V3 };
      },
      "GET /user-profile": () => row,
    });
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: TWICE,
      base: { payFrequency: "monthly", paidTwiceAMonth: null },
      version: V1,
    });
    await outbox.flush();
    expect(outbox.getState().edits).toEqual([]);
    expect(api.calls.filter((call) => call.method === "PATCH").at(-1)?.body).toEqual(TWICE);
  });

  it("puts back a profile Pay can read when a dropped change replaced no twice a month", () => {
    const { queryClient } = setup({});
    queryClient.setQueryData(queryKeys.userProfile(), { ...PROFILE, ...TWICE });
    OUTBOX_KINDS["profile.update"].hide(queryClient, {
      id: "e",
      kind: "profile.update",
      target: "profile",
      body: TWICE,
      base: { payFrequency: "monthly", paidTwiceAMonth: null },
      version: V1,
      queuedAt: 0,
    });
    expect(queryClient.getQueryData(queryKeys.userProfile())).toMatchObject(MONTHLY);
  });

  it("sends that pay is no longer twice a month", async () => {
    const { outbox, api } = setup({
      "PATCH /user-profile": (body: unknown) => ({
        ...PROFILE,
        ...fieldValues(body),
        updatedAt: V2,
      }),
    });
    const body = { payFrequency: "monthly", paidTwiceAMonth: false };
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body,
      base: { payFrequency: "monthly", paidTwiceAMonth: true },
      version: V1,
    });
    await outbox.flush();
    expect(api.calls.find((call) => call.method === "PATCH")?.body).toEqual(body);
  });

  it("sends one month for two changes of pay, the second putting right the first", async () => {
    const { outbox, api } = setup({
      "PATCH /user-profile": (body: unknown) => ({
        ...PROFILE,
        ...fieldValues(body),
        updatedAt: V2,
      }),
    });
    const change = { kind: "profile.update", target: "profile", version: V1 } as const;
    await outbox.update({
      ...change,
      body: { annualSalary: 54_000, payPaidFrom: "2026-10", payCorrection: false },
      base: { annualSalary: 42_000 },
    });
    await outbox.update({
      ...change,
      body: { annualSalary: 45_000, payCorrection: true },
      base: { annualSalary: 54_000 },
    });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH").map((call) => call.body)).toEqual([
      { annualSalary: 45_000, payPaidFrom: "2026-10" },
    ]);
  });

  it("keeps pay put right and new pay after it as two changes, each a row of the history", async () => {
    let version = V1;
    const { outbox, api } = setup({
      "PATCH /user-profile": (body: unknown) => {
        version = version === V1 ? V2 : V3;
        return { ...PROFILE, ...fieldValues(body), updatedAt: version };
      },
    });
    const change = { kind: "profile.update", target: "profile", version: V1 } as const;
    await outbox.update({
      ...change,
      body: { annualSalary: 45_000, payCorrection: true },
      base: { annualSalary: 42_000 },
    });
    await outbox.update({
      ...change,
      body: { annualSalary: 50_000, payPaidFrom: "2026-12", payCorrection: false },
      base: { annualSalary: 45_000 },
    });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH").map((call) => call.body)).toEqual([
      { annualSalary: 45_000, payCorrection: true },
      { annualSalary: 50_000, payPaidFrom: "2026-12" },
    ]);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("still saves new pay whose month Flump refuses, from this month", async () => {
    const { outbox, api } = setup({
      "PATCH /user-profile": (body: unknown) =>
        fieldValues(body)?.payPaidFrom === undefined
          ? { ...PROFILE, ...fieldValues(body), updatedAt: V2 }
          : fail("client", 400, "pay_month_too_early"),
    });
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: { annualSalary: 45_000, payPaidFrom: "2026-10", payCorrection: false },
      base: { annualSalary: 42_000 },
      version: V1,
    });
    await outbox.flush();
    expect(api.calls.at(-1)?.body).toEqual({ annualSalary: 45_000 });
    expect(outbox.getState().edits).toEqual([]);
  });

  it("drops the month new pay began with the pay, when the saved pay is kept", async () => {
    let sends = 0;
    const saved = { ...PROFILE, annualSalary: 50_000, updatedAt: V2 };
    const { outbox, api } = setup({
      "PATCH /user-profile": (body: unknown) => {
        sends += 1;
        if (sends === 1) {
          fail("client", 412, "precondition_failed");
        }
        return { ...saved, ...fieldValues(body), updatedAt: V3 };
      },
      "GET /user-profile": () => saved,
    });
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: {
        annualSalary: 45_000,
        taxRegion: "SCOTLAND",
        payPaidFrom: "2026-10",
        payCorrection: false,
      },
      base: { annualSalary: 42_000, taxRegion: null },
      version: V1,
    });
    await outbox.flush();
    await outbox.resolve(outbox.getState().edits[0]?.id ?? "", "theirs");
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH").at(-1)?.body).toEqual({
      taxRegion: "SCOTLAND",
    });
  });

  it("a clash on something else shows only that, and keeps the pay changes", async () => {
    let sends = 0;
    const saved = { ...PROFILE, taxRegion: "WALES", updatedAt: V2 };
    const { outbox, api } = setup({
      "PATCH /user-profile": (body: unknown) => {
        sends += 1;
        if (sends === 1) {
          fail("client", 412, "precondition_failed");
        }
        return { ...saved, ...fieldValues(body), updatedAt: V3 };
      },
      "GET /user-profile": () => saved,
    });
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: { annualSalary: 45_000, taxRegion: "SCOTLAND" },
      base: { annualSalary: 42_000, taxRegion: "ENGLAND" },
      version: V1,
    });
    await outbox.flush();
    const [edit] = outbox.getState().edits;
    expect(edit?.check).toMatchObject({ reason: "clash" });
    expect(edit?.check?.reason === "clash" && edit.check.theirs).toEqual({ taxRegion: "WALES" });
    await outbox.resolve(edit?.id ?? "", "theirs");
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH").at(-1)?.body).toEqual({
      annualSalary: 45_000,
    });
  });

  it("a change kept with no version is read against the saved profile first, then goes with its If-Match", async () => {
    const { outbox, api } = setup({
      "GET /user-profile": () => ({ ...PROFILE, annualSalary: 45_000, updatedAt: V2 }),
      "PATCH /user-profile": (body: unknown) => ({
        ...PROFILE,
        annualSalary: 45_000,
        ...fieldValues(body),
        updatedAt: V3,
      }),
    });
    // No profile was held when the change was made: no version, and each base value null. The
    // saved profile has no pension contribution either, so nothing clashes.
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: { pensionPercent: 6 },
      base: { pensionPercent: null },
      version: null,
    });
    await outbox.flush();
    expect(api.calls.map((call) => call.method)).toEqual(["GET", "PATCH"]);
    expect(api.calls[1]).toMatchObject({ ifMatch: `"${V2}"`, body: { pensionPercent: 6 } });
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a change kept with no version, to a field saved since as something else: asks, sends nothing", async () => {
    const { outbox, api } = setup({
      "GET /user-profile": () => ({ ...PROFILE, updatedAt: V2 }),
    });
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: { annualSalary: 50_000 },
      base: { annualSalary: null },
      version: null,
    });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PATCH")).toEqual([]);
    expect(outbox.getState().edits[0]?.check).toEqual({
      reason: "clash",
      theirs: { annualSalary: 42_000 },
      version: V2,
    });
  });

  it("a change kept with no version and no profile saved yet is a first save, sent with no If-Match", async () => {
    const { outbox, api } = setup({
      // No profile saved: an empty answer.
      "GET /user-profile": () => undefined,
      "PATCH /user-profile": (body: unknown) => ({ ...PROFILE, ...fieldValues(body) }),
    });
    await outbox.update({
      kind: "profile.update",
      target: "profile",
      body: { annualSalary: 50_000 },
      base: { annualSalary: null },
      version: null,
    });
    await outbox.flush();
    expect(api.calls.map((call) => call.method)).toEqual(["GET", "PATCH"]);
    expect(api.calls[1]?.ifMatch).toBeUndefined();
    expect(outbox.getState().edits).toEqual([]);
  });
});

describe("the retirement plan (owner, 11 December 2026)", () => {
  const PLAN = {
    retirementAge: 67,
    growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 },
    updatedAt: V1,
  };

  it("growth rates changed both here and elsewhere to different values: asks, with the saved group", async () => {
    const saved = {
      ...PLAN,
      growthRates: { lower: 0.01, middle: 0.03, higher: 0.05 },
      updatedAt: V2,
    };
    const { outbox, api } = setup({
      "PUT /retirement-plan": () => fail("client", 412, "precondition_failed"),
      "GET /retirement-plan": () => ({ plan: saved }),
    });
    await outbox.update({
      kind: "retirementPlan.update",
      target: "retirement-plan",
      body: { growthRates: { lower: 0.03, middle: 0.05, higher: 0.07 } },
      base: { growthRates: PLAN.growthRates },
      version: V1,
    });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PUT").map((c) => c.ifMatch)).toEqual([
      `"${V1}"`,
    ]);
    expect(outbox.getState().edits[0]?.check).toEqual({
      reason: "clash",
      theirs: { growthRates: saved.growthRates },
      version: V2,
    });
  });

  it("a group changed elsewhere to the same values as here: nothing sent again", async () => {
    const rates = { lower: 0.03, middle: 0.05, higher: 0.07 };
    const { outbox, api } = setup({
      "PUT /retirement-plan": () => fail("client", 412, "precondition_failed"),
      "GET /retirement-plan": () => ({ plan: { ...PLAN, growthRates: rates, updatedAt: V2 } }),
    });
    await outbox.update({
      kind: "retirementPlan.update",
      target: "retirement-plan",
      body: { growthRates: rates },
      base: { growthRates: PLAN.growthRates },
      version: V1,
    });
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PUT")).toHaveLength(1);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("shown and put back field by field: a base value that does not parse leaves the rest to go back", async () => {
    const { outbox, queryClient } = setup();
    queryClient.setQueryData(queryKeys.retirementPlan(), PLAN);
    const rates = { lower: 0.03, middle: 0.05, higher: 0.07 };
    await outbox.update({
      kind: "retirementPlan.update",
      target: "retirement-plan",
      body: { retirementAge: 60, growthRates: rates },
      // Read as null growth rates, which the plan's schema refuses.
      base: { retirementAge: 67, growthRates: null },
      version: V1,
    });
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toMatchObject({
      retirementAge: 60,
      growthRates: rates,
    });
    const [edit] = outbox.getState().edits;
    await outbox.discard(edit?.id ?? "");
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toMatchObject({
      retirementAge: 67,
    });
  });

  it("a change with one field that does not parse still shows the others", async () => {
    const { outbox, queryClient } = setup();
    queryClient.setQueryData(queryKeys.retirementPlan(), PLAN);
    await outbox.update({
      kind: "retirementPlan.update",
      target: "retirement-plan",
      body: { retirementAge: 61, growthRates: null },
      base: { retirementAge: 67, growthRates: PLAN.growthRates },
      version: V1,
    });
    expect(queryClient.getQueryData(queryKeys.retirementPlan())).toMatchObject({
      retirementAge: 61,
      growthRates: PLAN.growthRates,
    });
  });

  it("a save kept with no version, when Flump now has a plan: read first, merged, sent with its If-Match", async () => {
    const { outbox, api } = setup({
      "GET /retirement-plan": () => ({ plan: { ...PLAN, retirementAge: 66, updatedAt: V2 } }),
      "PUT /retirement-plan": (body: unknown) => ({
        plan: { ...PLAN, retirementAge: 66, ...fieldValues(body), updatedAt: V3 },
      }),
    });
    const rates = { lower: 0.03, middle: 0.05, higher: 0.07 };
    await outbox.update({
      kind: "retirementPlan.update",
      target: "retirement-plan",
      body: { growthRates: rates },
      base: { growthRates: PLAN.growthRates },
      version: null,
    });
    await outbox.flush();
    expect(api.calls.map((call) => call.method)).toEqual(["GET", "PUT"]);
    // The age set elsewhere is left alone: only the growth band goes, against that plan's version.
    expect(api.calls[1]).toMatchObject({ ifMatch: `"${V2}"`, body: { growthRates: rates } });
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a save kept with no version while Flump still has no plan: a first save, sent with no If-Match", async () => {
    const { outbox, api } = setup({
      "GET /retirement-plan": () => ({ plan: { ...PLAN, updatedAt: null } }),
      "PUT /retirement-plan": (body: unknown) => ({
        plan: { ...PLAN, ...fieldValues(body), updatedAt: V3 },
      }),
    });
    await outbox.update({
      kind: "retirementPlan.update",
      target: "retirement-plan",
      body: { retirementAge: 60 },
      base: { retirementAge: 67 },
      version: null,
    });
    await outbox.flush();
    expect(api.calls.map((call) => call.method)).toEqual(["GET", "PUT"]);
    expect(api.calls[1]?.ifMatch).toBeUndefined();
    expect(api.calls[1]?.body).toEqual({ retirementAge: 60 });
    expect(outbox.getState().edits).toEqual([]);
  });
});

describe("work log adds and changes (owner, 11 December 2026)", () => {
  const ENTRY = {
    id: "22222222-2222-4222-8222-222222222201",
    date: "2026-11-18",
    description: "Design review",
    hoursWorked: 2,
    hourlyRate: 80,
    amount: 160,
    clientName: null,
    incomeSource: "self-employed",
    invoiceId: null,
    notes: null,
    createdAt: "2026-11-18T17:00:00.000Z",
    updatedAt: V1,
  };
  const workLogs = (queryClient: QueryClient) =>
    queryClient.getQueryData<ReadonlyArray<typeof ENTRY>>(queryKeys.workLogs()) ?? [];

  it("an add shows at once with its amount worked out, then goes once under its key and takes Flump's id", async () => {
    const SAVED_ID = "22222222-2222-4222-8222-222222222209";
    const { outbox, api, queryClient } = setup({
      "POST /work-logs": (body: unknown) => ({
        entry: { ...ENTRY, ...fieldValues(body), id: SAVED_ID, amount: 200, updatedAt: V3 },
      }),
    });
    queryClient.setQueryData(queryKeys.workLogs(), [ENTRY]);
    await outbox.add({
      id: "w1",
      kind: "workLog.add",
      target: localRowId("w1"),
      body: { date: "2026-12-11", description: "Workshop", hoursWorked: 2.5, hourlyRate: 80 },
      idempotencyKey: "w1",
    });
    // 2.5 hours at £80 an hour: 2.5 x 80 = £200.
    expect(workLogs(queryClient)[0]).toMatchObject({
      id: "local-w1",
      amount: 200,
      invoiceId: null,
    });
    await outbox.flush();
    expect(api.calls.filter((c) => c.method === "POST").map((c) => c.idempotencyKey)).toEqual([
      "w1",
    ]);
    expect(workLogs(queryClient).map((row) => row.id)).toEqual([SAVED_ID, ENTRY.id]);
  });

  describe("an add whose answer was lost (a 502) when a list read again lands (review, 12 December 2026)", () => {
    const SAVED_ID = "22222222-2222-4222-8222-222222222209";
    const BODY = { date: "2026-12-11", description: "Workshop", hoursWorked: 2.5, hourlyRate: 80 };
    const SAVED = { ...ENTRY, ...BODY, id: SAVED_ID, amount: 200, updatedAt: V3 };
    async function lostAdd(landed: boolean, fetched = true) {
      let release: (value: unknown) => void = ignore;
      const { outbox, api, queryClient } = setup({
        "POST /work-logs": () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      });
      queryClient.setQueryData(queryKeys.workLogs(), [ENTRY]);
      // Its first send left the phone a minute ago; Flump's answer never came.
      await outbox.add({
        id: "w1",
        kind: "workLog.add",
        target: localRowId("w1"),
        body: BODY,
        idempotencyKey: "w1",
        sentAt: NOW - 60_000,
      });
      // The list is read again: with Flump's row when the lost send had landed.
      queryClient.setQueryData(queryKeys.workLogs(), landed ? [SAVED, ENTRY] : [ENTRY]);
      outbox.showIn(queryKeys.workLogs(), NOW, fetched);
      return { outbox, api, queryClient, release: () => release({ entry: SAVED }) };
    }

    it("it had landed: the list shows Flump's row alone while the add goes again under its key", async () => {
      const { outbox, api, queryClient, release } = await lostAdd(true);
      expect(workLogs(queryClient).map((row) => row.id)).toEqual([SAVED_ID, ENTRY.id]);
      await tick();
      expect(api.calls.filter((c) => c.method === "POST").map((c) => c.idempotencyKey)).toEqual([
        "w1",
      ]);
      // Flump replays its answer under the key: still one row.
      release();
      await outbox.flush();
      await tick();
      expect(outbox.getState().edits).toEqual([]);
      expect(workLogs(queryClient).map((row) => row.id)).toEqual([SAVED_ID, ENTRY.id]);
    });

    it("it had not landed: once sent it shows under Flump's id, once", async () => {
      const { outbox, queryClient, release } = await lostAdd(false);
      await tick();
      release();
      await outbox.flush();
      await tick();
      expect(workLogs(queryClient).map((row) => row.id)).toEqual([SAVED_ID, ENTRY.id]);
    });

    it("a list put back (not read from Flump) shows the add at once, and sends nothing", async () => {
      const { api, queryClient } = await lostAdd(false, false);
      await tick();
      expect(workLogs(queryClient).map((row) => row.id)).toEqual(["local-w1", ENTRY.id]);
      expect(api.calls.filter((c) => c.method === "POST")).toEqual([]);
    });

    it("a run already going when the list lands: the add shows only once its own send is answered (review, 12 December 2026)", async () => {
      const gate: Gate = { release: ignore };
      let releasePost: (value: unknown) => void = ignore;
      const { outbox, api, queryClient } = setup({
        [`PATCH /budget-entries/${gym().id}`]: () =>
          new Promise((resolve) => {
            gate.release = resolve;
          }),
        "POST /work-logs": () =>
          new Promise((resolve) => {
            releasePost = resolve;
          }),
      });
      queryClient.setQueryData(queryKeys.workLogs(), [ENTRY]);
      await outbox.update({
        kind: "budget.update",
        target: gym().id,
        body: { amount: 40 },
        base: { amount: 35 },
        version: V1,
      });
      // A run is sending the budget change when the add's lost send is kept.
      const run = outbox.flush();
      while (api.calls.length === 0) {
        await tick();
      }
      await outbox.add({
        id: "w1",
        kind: "workLog.add",
        target: localRowId("w1"),
        body: BODY,
        idempotencyKey: "w1",
        sentAt: NOW - 60_000,
      });
      // The list is read again with Flump's row: the lost send had landed.
      queryClient.setQueryData(queryKeys.workLogs(), [SAVED, ENTRY]);
      outbox.showIn(queryKeys.workLogs(), NOW, true);
      // The run going ends; it never sent the add, so the add is still not shown.
      gate.release(gym({ amount: 40, updatedAt: V3 }));
      await run;
      await tick();
      expect(workLogs(queryClient).map((row) => row.id)).toEqual([SAVED_ID, ENTRY.id]);
      while (!api.calls.some((c) => c.method === "POST")) {
        await tick();
      }
      expect(workLogs(queryClient).map((row) => row.id)).toEqual([SAVED_ID, ENTRY.id]);
      // Flump replays its answer under the key: one row, never two.
      releasePost({ entry: SAVED });
      while (outbox.getState().edits.length > 0) {
        await tick();
      }
      await tick();
      expect(workLogs(queryClient).map((row) => row.id)).toEqual([SAVED_ID, ENTRY.id]);
      expect(api.calls.filter((c) => c.method === "POST").map((c) => c.idempotencyKey)).toEqual([
        "w1",
      ]);
    });
  });

  it("a change shows at once with its amount worked out again, and goes with If-Match", async () => {
    const { outbox, api, queryClient } = setup({
      "PATCH /work-logs/22222222-2222-4222-8222-222222222201": (body: unknown) => ({
        entry: { ...ENTRY, ...fieldValues(body), amount: 240, updatedAt: V3 },
      }),
    });
    queryClient.setQueryData(queryKeys.workLogs(), [ENTRY]);
    await outbox.update({
      kind: "workLog.update",
      target: ENTRY.id,
      body: { hoursWorked: 3 },
      base: { hoursWorked: 2 },
      version: V1,
    });
    // 3 hours at £80 an hour: 3 x 80 = £240.
    expect(workLogs(queryClient)[0]).toMatchObject({ hoursWorked: 3, amount: 240 });
    await outbox.flush();
    expect(api.calls[0]).toMatchObject({ method: "PATCH", ifMatch: `"${V1}"` });
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a change Flump's rule refuses (409, the entry is now on an invoice) asks the person and is not sent again", async () => {
    const { outbox, api } = setup({
      "PATCH /work-logs/22222222-2222-4222-8222-222222222201": () =>
        fail("client", 409, "work_log_locked"),
    });
    await outbox.update({
      kind: "workLog.update",
      target: ENTRY.id,
      body: { hoursWorked: 3 },
      base: { hoursWorked: 2 },
      version: V1,
    });
    await outbox.flush();
    await outbox.flush();
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "refused", kind: "client" });
    expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(1);
  });

  it("a change to a row added offline after the add was sent goes to the id Flump gave it, with its version", async () => {
    const SAVED_ID = "22222222-2222-4222-8222-222222222209";
    let up = false;
    const { outbox, api, queryClient } = setup({
      "POST /work-logs": (body: unknown) =>
        up
          ? { entry: { ...ENTRY, ...fieldValues(body), id: SAVED_ID, amount: 200, updatedAt: V3 } }
          : fail("unavailable"),
      [`PATCH /work-logs/${SAVED_ID}`]: (body: unknown) => ({
        entry: { ...ENTRY, ...fieldValues(body), id: SAVED_ID, amount: 240, updatedAt: V3 },
      }),
    });
    queryClient.setQueryData(queryKeys.workLogs(), [ENTRY]);
    await outbox.add({
      id: "w1",
      kind: "workLog.add",
      target: localRowId("w1"),
      body: { date: "2026-12-11", description: "Workshop", hoursWorked: 2.5, hourlyRate: 80 },
      idempotencyKey: "w1",
    });
    await outbox.flush();
    // Made after the add's first send left the phone: kept on its own, against the local row.
    await outbox.update({
      kind: "workLog.update",
      target: localRowId("w1"),
      body: { hoursWorked: 3 },
      base: { hoursWorked: 2.5 },
      version: null,
    });
    expect(outbox.getState().edits.map((e) => e.kind)).toEqual(["workLog.add", "workLog.update"]);
    up = true;
    await outbox.flush();
    expect(api.calls.at(-1)).toMatchObject({
      method: "PATCH",
      path: `/work-logs/${SAVED_ID}`,
      ifMatch: `"${V3}"`,
      body: { hoursWorked: 3 },
    });
    expect(outbox.getState().edits).toEqual([]);
    // 3 hours at £80 an hour: 3 x 80 = £240.
    expect(workLogs(queryClient).find((row) => row.id === SAVED_ID)).toMatchObject({
      hoursWorked: 3,
      amount: 240,
    });
  });

  it("an add first sent more than 23 hours ago is not sent blind: the person is asked, the list read again", async () => {
    const { outbox, api, clock } = setup({
      "POST /work-logs": () => fail("unavailable"),
    });
    await outbox.add({
      id: "w1",
      kind: "workLog.add",
      target: localRowId("w1"),
      body: { date: "2026-12-11", description: "Workshop", hoursWorked: 2.5, hourlyRate: 80 },
      idempotencyKey: "w1",
    });
    await outbox.flush();
    expect(outbox.getState().edits[0]?.sentAt).toBe(NOW);
    // 23 hours (24 hours for the server's key, less one): just inside, sent again under its key.
    expect(LOST_ADD_AFTER_MS).toBe(23 * 60 * 60 * 1000);
    clock.now = NOW + LOST_ADD_AFTER_MS;
    await outbox.flush();
    const posts = () => api.calls.filter((call) => call.method === "POST");
    expect(posts().map((call) => call.idempotencyKey)).toEqual(["w1", "w1"]);
    // One millisecond past it: asked, not sent.
    clock.now = NOW + LOST_ADD_AFTER_MS + 1;
    await outbox.flush();
    expect(posts()).toHaveLength(2);
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "maybeSaved" });
  });

  it("an add answered 409 (its key still being handled) waits for the next run, unasked", async () => {
    const { outbox } = setup({
      "POST /work-logs": () => fail("client", 409, "idempotency_in_progress"),
    });
    await outbox.add({
      id: "w1",
      kind: "workLog.add",
      target: localRowId("w1"),
      body: { date: "2026-12-11", description: "Workshop", hoursWorked: 2.5, hourlyRate: 80 },
      idempotencyKey: "w1",
    });
    await outbox.flush();
    expect(outbox.getState().edits[0]?.check).toBeUndefined();
  });

  it("a change with no version to send is never sent without If-Match: the person is asked", async () => {
    const { outbox, api } = setup();
    await outbox.update({
      kind: "workLog.update",
      target: ENTRY.id,
      body: { hoursWorked: 3 },
      base: { hoursWorked: 2 },
      version: null,
    });
    await outbox.flush();
    expect(api.calls).toEqual([]);
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "refused", kind: "invalid" });
  });
});

// The monthly check-ins (11 December 2026).
const MONTH = "2026-11";
const PUT = `PUT /snapshots/${MONTH}`;
const CURRENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CARD = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ISA = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const row = (
  accountId: string,
  month: number,
  value: number,
  updatedAt = V1,
  source = "manual",
) => ({
  id: month * 10 + accountId.charCodeAt(0),
  accountId,
  year: 2026,
  month,
  value,
  asOfDate: `2026-${String(month).padStart(2, "0")}-28`,
  source,
  importBatchId: null,
  updatedAt,
});
const step = (accountId: string, isLiability = false) => ({ accountId, isLiability });
const STEPS = [step(CURRENT), step(CARD, true), step(ISA)];
const ACCOUNTS = [
  { id: CURRENT, type: "Current", balance: 1204 },
  { id: CARD, type: "Credit Card", balance: -650 },
  { id: ISA, type: "Investment", balance: 15_500 },
];
/** November is started: the current account and the card have a figure, read at V1. */
const READ = [
  row(CURRENT, 10, 1100),
  row(CURRENT, 11, 1204),
  row(CARD, 11, -650),
  row(ISA, 10, 15_500),
];
const answer = (values: SnapshotPayload["values"], complete?: boolean): SnapshotPayload => ({
  values,
  checkIn: true,
  ...(complete && { complete: true }),
});
const answered = (queryClient: QueryClient) => ({
  details: queryClient.getQueryData<Array<{ accountId: string; month: number; value: number }>>(
    queryKeys.accountDetails(),
  ),
  accounts: queryClient.getQueryData<Array<{ id: string; balance: number }>>(queryKeys.accounts()),
});
const figure = (queryClient: QueryClient, accountId: string) =>
  answered(queryClient).details?.find((r) => r.accountId === accountId && r.month === 11)?.value;
/** Flump's answer to a PUT, as `PUT /snapshots/:month` sends it. */
const saved = (body: unknown) => {
  const request = UpsertSnapshotRequest.parse(body);
  return {
    month: MONTH,
    values: request.values.map((v) => ({
      accountId: v.accountId,
      value: v.value,
      asOfDate: "2026-11-30",
      source: v.source ?? "manual",
    })),
    completed: request.complete === true,
  };
};

/** The calls Flump has had so far, the latest last: a route reads the `If-Match` it was sent. */
type Calls = ReadonlyArray<{ ifMatch?: string }>;

function seeded(
  given: Record<string, FakeRoute> | ((calls: Calls) => Record<string, FakeRoute>) = {},
) {
  // The fake looks a route up when it is called, so routes that read the calls go in once made.
  const routes: Record<string, FakeRoute> = typeof given === "function" ? {} : given;
  const ctx = setup(routes);
  if (typeof given === "function") {
    Object.assign(routes, given(ctx.api.calls));
  }
  ctx.queryClient.setQueryData(queryKeys.accountDetails(), READ);
  ctx.queryClient.setQueryData(queryKeys.accounts(), ACCOUNTS);
  ctx.queryClient.setQueryData(queryKeys.checkIns(), {
    latestCompletedMonth: "2026-10",
    latestStartedMonth: "2026-11",
  });
  return ctx;
}

/**
 * Flump's month as `PUT /snapshots/:month` keeps it (`balance-writes.ts`): an account that is not
 * the person's is 404, before any version check. With `If-Match`, a list that does not parse is
 * refused, and so is a stored row of a named account whose version is not in the list, unless it
 * already holds the same figure and source (a repeat). A save writes its rows at V3. With no
 * `If-Match` the write is unchecked, as on the server.
 */
function flumpMonth(
  rows: ReadonlyArray<ReturnType<typeof row>>,
  options: {
    accounts?: ReadonlyArray<string>;
    /** Closed on this day: a figure for that month or later is refused (409). */
    closed?: Readonly<Record<string, string>>;
    latestStartedMonth?: string;
  } = {},
) {
  const held = [...rows];
  const accounts = options.accounts ?? ACCOUNTS.map((a) => a.id);
  return (calls: Calls) => ({
    [PUT]: (body: unknown) => {
      const request = UpsertSnapshotRequest.parse(body);
      if (request.values.some((v) => !accounts.includes(v.accountId))) {
        fail("not-found", 404);
      }
      if (
        request.values.some((v) => MONTH >= (options.closed?.[v.accountId] ?? "9999").slice(0, 7))
      ) {
        fail("client", 409, "conflict");
      }
      // This PUT is the latest call.
      const ifMatch = calls.at(-1)?.ifMatch;
      if (ifMatch !== undefined) {
        const read = parseEtagList(ifMatch);
        if (!read) {
          fail("client", 412, "precondition_failed");
        }
        const versions = new Set(read.map((date) => date.toISOString()));
        for (const value of request.values) {
          const stored = held.find((r) => r.accountId === value.accountId && r.month === 11);
          const repeat =
            stored?.value === value.value && stored.source === (value.source ?? "manual");
          if (stored && !versions.has(stored.updatedAt) && !repeat) {
            fail("client", 412, "precondition_failed");
          }
        }
      }
      for (const value of request.values) {
        const at = held.findIndex((r) => r.accountId === value.accountId && r.month === 11);
        const next = row(value.accountId, 11, value.value, V3, value.source ?? "manual");
        held.splice(at === -1 ? held.length : at, at === -1 ? 0 : 1, next);
      }
      return saved(body);
    },
    "GET /account-details": () => held,
    "GET /accounts": () =>
      ACCOUNTS.flatMap((a) =>
        accounts.includes(a.id) ? [{ ...a, closedOn: options.closed?.[a.id] ?? null }] : [],
      ),
    "GET /snapshots/check-ins": () => ({
      latestCompletedMonth: "2026-10",
      latestStartedMonth: options.latestStartedMonth ?? MONTH,
    }),
  });
}

describe("monthly check-ins (11 December 2026)", () => {
  it("a save is kept with each figure as Flump stores it, the figures it replaced and the month's version", () => {
    const { queryClient } = seeded();
    const edit = checkInEdit(
      queryClient,
      MONTH,
      answer([
        { accountId: CURRENT, value: 1500, source: "manual" },
        // A card is answered as what is owed and stored as minus it.
        { accountId: CARD, value: 700, source: "manual" },
        { accountId: ISA, value: 15_500, source: "confirmed" },
      ]),
      STEPS,
    );
    expect(edit).toEqual({
      kind: "checkIn.save",
      target: "check-in-2026-11",
      body: {
        [CURRENT]: 1500,
        [`source:${CURRENT}`]: "manual",
        [CARD]: -700,
        [`source:${CARD}`]: "manual",
        [ISA]: 15_500,
        [`source:${ISA}`]: "confirmed",
        checkIn: true,
      },
      // The ISA had no November figure: nothing replaced.
      base: { [CURRENT]: 1204, [CARD]: -650, [ISA]: null },
      // Only November's rows, each version once.
      version: `"${V1}"`,
    });
  });

  it("a save names the versions read, says when it read none, and says neither of figures with no version", () => {
    expect(snapshotCondition(`"${V1}"`, false)).toEqual({ ifMatch: `"${V1}"` });
    expect(snapshotCondition(null, true)).toEqual({ ifNoneMatch: "*" });
    expect(snapshotCondition(null, false)).toEqual({});
  });

  it("a month with no figure read has no version", () => {
    const { queryClient } = seeded();
    queryClient.setQueryData(queryKeys.accountDetails(), [row(ISA, 10, 15_500)]);
    const edit = checkInEdit(
      queryClient,
      MONTH,
      answer([{ accountId: ISA, value: 1, source: "manual" }]),
      STEPS,
    );
    expect(edit.version).toBeNull();
  });

  it("shows at once in the month's figures, the balances and the check-in months", async () => {
    const { outbox, queryClient } = seeded();
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer(
          [
            { accountId: CARD, value: 700, source: "manual" },
            { accountId: ISA, value: 16_000, source: "manual" },
          ],
          true,
        ),
        STEPS,
      ),
    );
    expect(figure(queryClient, CARD)).toBe(-700);
    // A new November row for the ISA, the newest month, so its balance follows.
    expect(figure(queryClient, ISA)).toBe(16_000);
    expect(answered(queryClient).accounts?.map((a) => a.balance)).toEqual([1204, -700, 16_000]);
    expect(queryClient.getQueryData(queryKeys.checkIns())).toEqual({
      latestCompletedMonth: MONTH,
      latestStartedMonth: MONTH,
    });
  });

  it("a figure for an older month under a newer one leaves the balance alone", async () => {
    const { outbox, queryClient } = seeded();
    await outbox.update(
      checkInEdit(
        queryClient,
        "2026-10",
        answer([{ accountId: CURRENT, value: 900, source: "manual" }]),
        STEPS,
      ),
    );
    expect(
      answered(queryClient).details?.find((r) => r.accountId === CURRENT && r.month === 10)?.value,
    ).toBe(900);
    expect(answered(queryClient).accounts?.[0]?.balance).toBe(1204);
  });

  it("several saves of one month fold into one kept change; the first replaced figures and the finish stay", async () => {
    const { outbox, queryClient } = seeded();
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: CURRENT, value: 1500, source: "manual" }]),
        STEPS,
      ),
    );
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: CARD, value: 700, source: "manual" }], true),
        STEPS,
      ),
    );
    // Changed again: the latest figure goes, against the figure first replaced.
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: CURRENT, value: 1600, source: "manual" }]),
        STEPS,
      ),
    );
    const { edits } = outbox.getState();
    expect(edits).toHaveLength(1);
    expect(edits[0]?.body).toMatchObject({ [CURRENT]: 1600, [CARD]: -700, complete: true });
    expect(edits[0]?.base).toEqual({ [CURRENT]: 1204, [CARD]: -650 });
  });

  it("goes with the month's If-Match list; the reads are fetched again once it lands", async () => {
    const { outbox, api, queryClient } = seeded({ [PUT]: saved });
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: CARD, value: 700, source: "manual" }], true),
        STEPS,
      ),
    );
    await outbox.flush();
    expect(api.calls).toEqual([
      expect.objectContaining({
        method: "PUT",
        path: `/snapshots/${MONTH}`,
        ifMatch: `"${V1}"`,
        body: {
          values: [{ accountId: CARD, value: -700, source: "manual" }],
          checkIn: true,
          complete: true,
        },
      }),
    ]);
    expect(outbox.getState().edits).toEqual([]);
    expect(queryClient.getQueryState(queryKeys.accountDetails())?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(queryKeys.checkIns())?.isInvalidated).toBe(true);
  });

  it("412: an account changed only elsewhere keeps its figure, the phone's go through with the new versions", async () => {
    // Elsewhere: the card changed to the same figure as here, and the ISA got a November figure.
    const { outbox, api, queryClient } = seeded(
      flumpMonth([
        row(CURRENT, 11, 1204),
        // The same figure, given another way: not a repeat of this save, so it is refused.
        row(CARD, 11, -700, V2, "confirmed"),
        row(ISA, 11, 16_000, V2),
      ]),
    );
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([
          { accountId: CURRENT, value: 1500, source: "manual" },
          { accountId: CARD, value: 700, source: "manual" },
        ]),
        STEPS,
      ),
    );
    await outbox.flush();
    const puts = api.calls.filter((call) => call.method === "PUT");
    expect(puts.map((call) => call.ifMatch)).toEqual([`"${V1}"`, `"${V1}", "${V2}"`]);
    // The ISA, changed only elsewhere, is never sent over.
    expect(puts[1]?.body).toEqual({
      values: [
        { accountId: CURRENT, value: 1500, source: "manual" },
        { accountId: CARD, value: -700, source: "manual" },
      ],
      checkIn: true,
    });
    expect(outbox.getState().edits).toEqual([]);
  });

  it("412: only an account changed both ways to different figures asks, with the saved figure", async () => {
    const { outbox, api, queryClient } = seeded(
      flumpMonth([row(CURRENT, 11, 1300, V2), row(CARD, 11, -650)]),
    );
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([
          { accountId: CURRENT, value: 1500, source: "manual" },
          { accountId: CARD, value: 700, source: "manual" },
        ]),
        STEPS,
      ),
    );
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PUT")).toHaveLength(1);
    expect(outbox.getState().edits[0]?.check).toEqual({
      reason: "clash",
      theirs: { [CURRENT]: 1300 },
      version: `"${V2}", "${V1}"`,
    });
  });

  it("'theirs' keeps the saved figure for the clashing account and sends the rest", async () => {
    const { outbox, api, queryClient } = seeded(
      flumpMonth([row(CURRENT, 11, 1300, V2), row(CARD, 11, -650)]),
    );
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([
          { accountId: CURRENT, value: 1500, source: "manual" },
          { accountId: CARD, value: 700, source: "manual" },
        ]),
        STEPS,
      ),
    );
    await outbox.flush();
    const [kept] = outbox.getState().edits;
    await outbox.resolve(kept?.id ?? "", "theirs");
    await outbox.flush();
    const puts = api.calls.filter((call) => call.method === "PUT");
    expect(puts).toHaveLength(2);
    expect(puts[1]?.body).toEqual({
      values: [{ accountId: CARD, value: -700, source: "manual" }],
      checkIn: true,
    });
    expect(puts[1]?.ifMatch).toBe(`"${V2}", "${V1}"`);
  });

  it("kept with no version, a month Flump has figures for: read first and merged, never written blind", async () => {
    const { outbox, api, queryClient } = seeded(flumpMonth([row(CURRENT, 11, 1300, V2)]));
    queryClient.setQueryData(queryKeys.accountDetails(), []);
    const edit = checkInEdit(
      queryClient,
      MONTH,
      answer([{ accountId: CURRENT, value: 1500, source: "manual" }]),
      STEPS,
    );
    expect(edit.version).toBeNull();
    await outbox.update(edit);
    await outbox.flush();
    expect(api.calls.map((call) => call.method)).toEqual(["GET", "GET"]);
    expect(outbox.getState().edits[0]?.check).toEqual({
      reason: "clash",
      theirs: { [CURRENT]: 1300 },
      version: `"${V2}"`,
    });
  });

  it("kept with no version, a month with no figure anywhere: a first save, which says it read none", async () => {
    const { outbox, api, queryClient } = seeded(flumpMonth([row(CURRENT, 10, 1100)]));
    queryClient.setQueryData(queryKeys.accountDetails(), []);
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: CURRENT, value: 1500, source: "manual" }]),
        STEPS,
      ),
    );
    await outbox.flush();
    expect(api.calls.map((call) => call.method)).toEqual(["GET", "GET", "PUT"]);
    expect(api.calls[2]).toMatchObject({ ifNoneMatch: "*" });
    expect(api.calls[2]?.ifMatch).toBeUndefined();
    expect(outbox.getState().edits).toEqual([]);
  });

  it("recorded elsewhere between that read and the save: refused, and it asks", async () => {
    let recorded = false;
    const rows = () => (recorded ? [row(CURRENT, 11, 1300, V2)] : []);
    const { outbox, api, queryClient } = seeded((calls) => ({
      ...flumpMonth([])(calls),
      "GET /account-details": rows,
      [PUT]: () => {
        recorded = true;
        return fail("client", 412, "precondition_failed");
      },
    }));
    queryClient.setQueryData(queryKeys.accountDetails(), []);
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: CURRENT, value: 1500, source: "manual" }]),
        STEPS,
      ),
    );
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PUT")).toHaveLength(1);
    expect(outbox.getState().edits[0]?.check).toEqual({
      reason: "clash",
      theirs: { [CURRENT]: 1300 },
      version: `"${V2}"`,
    });
  });

  it("a kept version that is no list of Flump's ETags is read as none: the month is read and merged, never written blind", async () => {
    const { outbox, api, queryClient } = seeded(flumpMonth([row(CURRENT, 11, 1300, V2)]));
    const edit = checkInEdit(
      queryClient,
      MONTH,
      answer([{ accountId: CURRENT, value: 1500, source: "manual" }]),
      STEPS,
    );
    // One more ETag than an If-Match list may carry (MAX_ETAG_LIST).
    const tooLong = Array.from({ length: MAX_ETAG_LIST + 1 }, () => `"${V1}"`).join(", ");
    await outbox.update({ ...edit, version: tooLong });
    await outbox.flush();
    expect(api.calls.map((call) => call.method)).toEqual(["GET", "GET"]);
    expect(outbox.getState().edits[0]?.check).toEqual({
      reason: "clash",
      theirs: { [CURRENT]: 1300 },
      version: `"${V2}"`,
    });
  });

  it("the fake month refuses a list that names none of its rows' versions, and an empty one", async () => {
    // The guard on the tests above: a wrong or empty If-Match list never passes for a right one.
    const calls: Array<{ ifMatch?: string }> = [];
    const routes = flumpMonth([row(CURRENT, 11, 1204)])(calls);
    const body = { values: [{ accountId: CURRENT, value: 1500, source: "manual" }] };
    calls.push({ ifMatch: `"${V2}"` });
    expect(() => routes[PUT](body)).toThrow(BackendError);
    calls.push({ ifMatch: "" });
    expect(() => routes[PUT](body)).toThrow(BackendError);
    calls.push({ ifMatch: `"${V1}"` });
    expect(routes[PUT](body)).toMatchObject({ month: MONTH });
  });

  it("404 for an account deleted elsewhere: that account is dropped and the others are sent", async () => {
    const { outbox, api, queryClient } = seeded(flumpMonth(READ, { accounts: [CURRENT, CARD] }));
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([
          { accountId: CURRENT, value: 1500, source: "manual" },
          { accountId: CARD, value: 700, source: "manual" },
          { accountId: ISA, value: 16_000, source: "manual" },
        ]),
        STEPS,
      ),
    );
    await outbox.flush();
    const puts = api.calls.filter((call) => call.method === "PUT");
    expect(puts).toHaveLength(2);
    expect(puts[1]?.body).toEqual({
      values: [
        { accountId: CURRENT, value: 1500, source: "manual" },
        { accountId: CARD, value: -700, source: "manual" },
      ],
      checkIn: true,
    });
    expect(puts[1]?.ifMatch).toBe(`"${V1}"`);
    expect(outbox.getState().edits).toEqual([]);
  });

  it.each([
    ["in that month", "2026-11-30"],
    ["before it", "2026-10-05"],
  ])("409 for an account closed elsewhere %s: the others are sent", async (_, closedOn) => {
    const { outbox, api, queryClient } = seeded(flumpMonth(READ, { closed: { [ISA]: closedOn } }));
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([
          { accountId: CURRENT, value: 1500, source: "manual" },
          { accountId: ISA, value: 16_000, source: "manual" },
        ]),
        STEPS,
      ),
    );
    await outbox.flush();
    const puts = api.calls.filter((call) => call.method === "PUT");
    expect(puts).toHaveLength(2);
    expect(puts[1]?.body).toEqual({
      values: [{ accountId: CURRENT, value: 1500, source: "manual" }],
      checkIn: true,
    });
    expect(outbox.getState().edits).toEqual([]);
  });

  it("409 with only the closed account in it: nothing is left, so it asks", async () => {
    const { outbox, api, queryClient } = seeded(
      flumpMonth(READ, { closed: { [ISA]: "2026-11-30" } }),
    );
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: ISA, value: 16_000, source: "manual" }]),
        STEPS,
      ),
    );
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PUT")).toHaveLength(1);
    expect(outbox.getState().edits[0]?.check).toMatchObject({ reason: "refused" });
  });

  it("404 with every account in it deleted elsewhere: nothing is left, so it asks", async () => {
    const { outbox, api, queryClient } = seeded(flumpMonth(READ, { accounts: [CURRENT, CARD] }));
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: ISA, value: 16_000, source: "manual" }]),
        STEPS,
      ),
    );
    await outbox.flush();
    expect(api.calls.filter((call) => call.method === "PUT")).toHaveLength(1);
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "gone" });
  });

  it("a check-in whose every figure Flump already holds is dropped as landed, not sent again", async () => {
    // Its first send landed and the answer was lost: November holds the phone's figure.
    const { outbox, api, queryClient } = seeded(flumpMonth([row(CURRENT, 11, 1500, V3)]));
    queryClient.setQueryData(queryKeys.accountDetails(), []);
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: CURRENT, value: 1500, source: "manual" }]),
        STEPS,
      ),
    );
    await outbox.flush();
    expect(api.calls.map((call) => call.method)).toEqual(["GET", "GET"]);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("the same figures, but a finish Flump does not have yet: still sent", async () => {
    const { outbox, api, queryClient } = seeded(flumpMonth([row(CURRENT, 11, 1500, V3)]));
    queryClient.setQueryData(queryKeys.accountDetails(), []);
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([{ accountId: CURRENT, value: 1500, source: "manual" }], true),
        STEPS,
      ),
    );
    await outbox.flush();
    expect(api.calls.map((call) => call.method)).toEqual(["GET", "GET", "PUT"]);
    expect(api.calls[2]?.ifMatch).toBe(`"${V3}"`);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a student loan is kept as minus the balance given, as Flump stores it", () => {
    const { queryClient } = seeded();
    const edit = checkInEdit(
      queryClient,
      MONTH,
      answer([{ accountId: ISA, value: 41_500, source: "manual" }]),
      [{ accountId: ISA, isLiability: false, type: "Student Loan" }],
    );
    expect(edit.body[ISA]).toBe(-41_500);
  });

  it("discarded: each figure goes back to the one it replaced, and a row it added goes", async () => {
    const { outbox, queryClient } = seeded();
    await outbox.update(
      checkInEdit(
        queryClient,
        MONTH,
        answer([
          { accountId: CURRENT, value: 1500, source: "manual" },
          { accountId: ISA, value: 16_000, source: "manual" },
        ]),
        STEPS,
      ),
    );
    await outbox.discard(outbox.getState().edits[0]?.id ?? "");
    expect(figure(queryClient, CURRENT)).toBe(1204);
    expect(figure(queryClient, ISA)).toBeUndefined();
    expect(answered(queryClient).accounts?.map((a) => a.balance)).toEqual([1204, -650, 15_500]);
  });

  it("an online save's answer is written into the month's figures, without a version it does not know", () => {
    const { queryClient } = seeded();
    landSnapshot(queryClient, {
      month: MONTH,
      values: [{ accountId: CURRENT, value: 1500, asOfDate: "2026-11-30", source: "manual" }],
      completed: false,
    });
    const rows = queryClient.getQueryData<ReturnType<typeof AppAccountDetailList.parse>>(
      queryKeys.accountDetails(),
    );
    const november = rows?.find((r) => r.accountId === CURRENT && r.month === 11);
    expect(november).toMatchObject({ value: 1500, source: "manual" });
    expect(november?.updatedAt).toBeUndefined();
    // A later keep of the card sends only the versions it still knows.
    expect(monthVersion(rows, MONTH)).toBe(`"${V1}"`);
    expect(answered(queryClient).accounts?.[0]?.balance).toBe(1500);
  });
});

/** Flump's month, plus a balance update that records the account's figure for this month. */
const withBalanceUpdate = (calls: Calls) => {
  const month = flumpMonth(READ)(calls);
  return {
    ...month,
    [`PATCH /accounts/${CURRENT}`]: (body: unknown) => {
      const balance = fieldValues(body)?.balance;
      // As `upsertCurrentMonthHistory`: the new balance is November's figure, written at V3.
      void month[PUT]({ values: [{ accountId: CURRENT, value: balance }] });
      return { id: CURRENT, balance, updatedAt: V3 };
    },
  };
};

/** Flump's month with a balance update, where the account PATCHes after the first fail as `later`. */
const balanceThen = (rows: ReadonlyArray<ReturnType<typeof row>>, later: () => never) => {
  let patches = 0;
  return (calls: Calls) => {
    const month = flumpMonth(rows)(calls);
    return {
      ...month,
      [`PATCH /accounts/${CURRENT}`]: (body: unknown) => {
        patches += 1;
        if (patches > 1) {
          later();
        }
        const balance = fieldValues(body)?.balance;
        void month[PUT]({ values: [{ accountId: CURRENT, value: balance }] });
        return { id: CURRENT, balance, updatedAt: V3 };
      },
    };
  };
};

/** November's current account figure saved as 1,300 on another device, at V2. */
const ELSEWHERE_1300 = [
  row(CURRENT, 10, 1100),
  row(CURRENT, 11, 1300, V2),
  row(CARD, 11, -650),
  row(ISA, 10, 15_500),
];

const quickBalance = (balance: number, base: number) => ({
  kind: "account.update" as const,
  target: CURRENT,
  body: { balance },
  base: { balance: base },
  version: V1,
});
const novemberCheckIn = (queryClient: QueryClient) =>
  checkInEdit(
    queryClient,
    MONTH,
    answer([{ accountId: CURRENT, value: 1350, source: "manual" }]),
    STEPS,
  );
const lastPut = (api: ReturnType<typeof setup>["api"]) =>
  api.calls.filter((call) => call.method === "PUT").at(-1);

describe("bases from what this phone landed (device check and review, 12 December 2026)", () => {
  /** 20 November 2026, noon in London: November is this month, as MONTH is. */
  const IN_NOVEMBER = Date.UTC(2026, 10, 20, 12, 0, 0);
  it("a quick balance update then a check-in of the same month: the phone's own balance is no clash", async () => {
    const { outbox, api, queryClient, clock } = seeded(withBalanceUpdate);
    clock.now = IN_NOVEMBER;
    // The quick update: 1,204 to 1,300, kept first. Then the check-in gives 1,350.
    await outbox.update(quickBalance(1300, 1204));
    await outbox.update(novemberCheckIn(queryClient));
    // Kept as read from Flump: nothing has landed yet.
    expect(outbox.getState().edits[1]?.base).toEqual({ [CURRENT]: 1204 });
    await outbox.flush();
    // The balance lands (November now 1,300 at V3), so the check-in's base becomes 1,300. It is
    // refused once (412), read again and merged: 1,300 is the phone's own, so 1,350 goes with the
    // new version and nothing asks.
    expect(lastPut(api)).toMatchObject({
      ifMatch: `"${V3}", "${V1}"`,
      body: { values: [{ accountId: CURRENT, value: 1350, source: "manual" }], checkIn: true },
    });
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a balance update kept on 31 October that lands on 1 November is November's figure: no clash", async () => {
    const { outbox, api, queryClient, clock } = seeded(withBalanceUpdate);
    // 23:30 on 31 October in London (GMT since 25 October).
    clock.now = Date.UTC(2026, 9, 31, 23, 30, 0);
    await outbox.update(quickBalance(1300, 1204));
    await outbox.update(novemberCheckIn(queryClient));
    // Sent at 00:30 on 1 November: Flump records 1,300 as November's figure.
    clock.now = Date.UTC(2026, 10, 1, 0, 30, 0);
    await outbox.flush();
    expect(outbox.getState().edits).toEqual([]);
    expect(lastPut(api)).toMatchObject({
      ifMatch: `"${V3}", "${V1}"`,
      body: { values: [{ accountId: CURRENT, value: 1350, source: "manual" }] },
    });
  });

  it("balance X, a check-in, then balance Y: Y is not folded ahead of the check-in, and takes its figure as base", async () => {
    // Y's own send cannot reach Flump, so it stays to be looked at.
    const { outbox, api, queryClient, clock } = seeded(
      balanceThen(READ, () => fail("unavailable")),
    );
    clock.now = IN_NOVEMBER;
    await outbox.update(quickBalance(1300, 1204));
    await outbox.update(novemberCheckIn(queryClient));
    await outbox.update(quickBalance(1400, 1350));
    expect(outbox.getState().edits.map((e) => [e.kind, e.body.balance ?? e.body[CURRENT]])).toEqual(
      [
        ["account.update", 1300],
        ["checkIn.save", 1350],
        ["account.update", 1400],
      ],
    );
    await outbox.flush();
    // Sent in the order made: 1,300, then the check-in (merged with no clash), then 1,400.
    const sent = api.calls.filter((call) => call.method !== "GET").map((call) => call.method);
    expect(sent).toEqual(["PATCH", "PUT", "PUT", "PATCH"]);
    // What waits is Y alone, its base the check-in's 1,350 as November's balance now stands.
    const [left] = outbox.getState().edits;
    expect(outbox.getState().edits).toHaveLength(1);
    expect(left).toMatchObject({ body: { balance: 1400 }, base: { balance: 1350 } });
    expect(left?.check).toBeUndefined();
  });

  it("an earlier balance update discarded changes no base: a figure saved elsewhere still asks", async () => {
    const { outbox, queryClient, clock } = seeded(flumpMonth(ELSEWHERE_1300));
    clock.now = IN_NOVEMBER;
    await outbox.update(quickBalance(1300, 1204));
    await outbox.update(novemberCheckIn(queryClient));
    const [balance] = outbox.getState().edits;
    await outbox.discard(balance?.id ?? "");
    await outbox.flush();
    // 1,300 was saved on another device, not by this phone: a real clash.
    const [checkIn] = outbox.getState().edits;
    expect(checkIn?.base).toEqual({ [CURRENT]: 1204 });
    expect(checkIn?.check).toMatchObject({ reason: "clash", theirs: { [CURRENT]: 1300 } });
  });

  it("an earlier balance update refused and held changes no base: a figure saved elsewhere still asks", async () => {
    const { outbox, queryClient, clock } = seeded((calls) => ({
      ...flumpMonth(ELSEWHERE_1300)(calls),
      [`PATCH /accounts/${CURRENT}`]: () => fail("client", 400),
    }));
    clock.now = IN_NOVEMBER;
    await outbox.update(quickBalance(1300, 1204));
    await outbox.update(novemberCheckIn(queryClient));
    await outbox.flush();
    const [held, checkIn] = outbox.getState().edits;
    expect(held?.check?.reason).toBe("refused");
    expect(checkIn?.base).toEqual({ [CURRENT]: 1204 });
    expect(checkIn?.check).toMatchObject({ reason: "clash", theirs: { [CURRENT]: 1300 } });
  });

  it("a check-in of this month lands, then a balance update waits: the balance's base is the check-in's figure", async () => {
    const { outbox, queryClient, clock } = seeded((calls) => ({
      ...flumpMonth(READ)(calls),
      [`PATCH /accounts/${CURRENT}`]: () => fail("unavailable"),
    }));
    clock.now = IN_NOVEMBER;
    await outbox.update(novemberCheckIn(queryClient));
    // Read from Flump's figures (1,204), as a balance update could be made from a stale read.
    await outbox.update(quickBalance(1400, 1204));
    expect(outbox.getState().edits[1]?.base).toEqual({ balance: 1204 });
    await outbox.flush();
    expect(outbox.getState().edits).toEqual([
      expect.objectContaining({ body: { balance: 1400 }, base: { balance: 1350 } }),
    ]);
  });

  it("a change to a row whose earlier change is held for the person keeps its base as read", async () => {
    const { outbox, queryClient } = setup(refusedOnce(gym({ amount: 50, updatedAt: V2 })));
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update({
      kind: "budget.update",
      target: gym().id,
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    // Flump has 50 elsewhere: a clash, held for the person, which may never be sent.
    await outbox.flush();
    expect(outbox.getState().edits[0]?.check?.reason).toBe("clash");
    await outbox.update({
      kind: "budget.update",
      target: gym().id,
      body: { amount: 45 },
      base: { amount: 35 },
      version: V1,
    });
    expect(outbox.getState().edits[1]?.base).toEqual({ amount: 35 });
  });

  it("a change kept behind the same row's change being sent takes that change's value once it lands", async () => {
    let release: (value: unknown) => void = ignore;
    let patches = 0;
    const { outbox, queryClient } = setup({
      [`PATCH /budget-entries/${gym().id}`]: () => {
        patches += 1;
        if (patches > 1) {
          fail("unavailable");
        }
        return new Promise((resolve) => {
          release = resolve;
        });
      },
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update({
      kind: "budget.update",
      target: gym().id,
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    const run = outbox.flush();
    await tick();
    // Read from a list fetched again meanwhile (35): kept as read until the 40 lands.
    await outbox.update({
      kind: "budget.update",
      target: gym().id,
      body: { amount: 45 },
      base: { amount: 35 },
      version: V1,
    });
    expect(outbox.getState().edits[1]?.base).toEqual({ amount: 35 });
    release(gym({ amount: 40, updatedAt: V3 }));
    await run;
    expect(outbox.getState().edits).toEqual([
      expect.objectContaining({ body: { amount: 45 }, base: { amount: 40 } }),
    ]);
  });
});

describe("an edit being sent (review, 12 December 2026)", () => {
  const GYM = "11111111-1111-4111-8111-111111111111";

  it("is not discarded: it may land, and it lands as kept", async () => {
    const gate: Gate = { release: ignore };
    const { outbox, api, queryClient, store } = setup({
      [`PATCH /budget-entries/${GYM}`]: () =>
        new Promise((resolve) => {
          gate.release = resolve;
        }),
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update({
      kind: "budget.update",
      target: GYM,
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    const [sending] = outbox.getState().edits;
    const run = outbox.flush();
    while (api.calls.length === 0) {
      await tick();
    }
    expect(await outbox.discard(sending?.id ?? "")).toBe(false);
    expect(outbox.getState().edits.map((e) => e.id)).toEqual([sending?.id]);
    expect(budget(queryClient)[0]?.amount).toBe(40);
    gate.release(gym({ amount: 40, updatedAt: V3 }));
    await run;
    expect(outbox.getState().edits).toEqual([]);
    expect(store.text).toBeNull();
  });

  it("a waiting edit is still discarded, and says so", async () => {
    const { outbox, queryClient } = setup();
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update({
      kind: "budget.update",
      target: GYM,
      body: { amount: 40 },
      base: { amount: 35 },
      version: V1,
    });
    expect(await outbox.discard(outbox.getState().edits[0]?.id ?? "")).toBe(true);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("one no longer kept when it lands changes no base, earlier or later", () => {
    const edit = (id: string, amount: number, base: number): QueuedEdit => ({
      id,
      kind: "budget.update",
      queuedAt: NOW,
      target: GYM,
      body: { amount },
      base: { amount: base },
      version: V1,
    });
    const held: QueuedEdit = { ...edit("h", 30, 35), check: { reason: "refused", kind: "client" } };
    const later = edit("b", 45, 35);
    // `a` (35 to 40) landed after it had left the list: neither base takes its 40.
    expect(withLanded(OUTBOX_KINDS, [held, later], edit("a", 40, 35), NOW)).toEqual([held, later]);
  });
});

describe("a new change's base is what Flump holds, not this phone's own kept value (review, 12 December 2026)", () => {
  const GYM = "11111111-1111-4111-8111-111111111111";
  /** The change as a screen makes it: its base read from the list as shown. */
  const fromScreen = (queryClient: QueryClient, amount: number) => ({
    kind: "budget.update" as const,
    target: GYM,
    body: { amount },
    base: valuesReplaced(fieldValues(budget(queryClient)[0]), { amount }),
    version: V1,
  });

  it("an earlier change being sent, then refused: the later base stays Flump's 35", async () => {
    // Released, the send is refused (400).
    const gate: Gate = { release: ignore };
    const { outbox, api, queryClient } = setup({
      [`PATCH /budget-entries/${GYM}`]: () =>
        new Promise((_resolve, reject) => {
          gate.release = () => {
            reject(new BackendError("client", "/fake", 400));
          };
        }),
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update(fromScreen(queryClient, 40));
    const run = outbox.flush();
    while (api.calls.length === 0) {
      await tick();
    }
    // The list shows the phone's 40 while it is on its way; Flump holds 35.
    expect(budget(queryClient)[0]?.amount).toBe(40);
    await outbox.update(fromScreen(queryClient, 45));
    expect(outbox.getState().edits[1]).toMatchObject({
      body: { amount: 45 },
      base: { amount: 35 },
    });
    gate.release(null);
    await run;
    const [refused, later] = outbox.getState().edits;
    expect(refused?.check).toMatchObject({ reason: "refused" });
    expect(later).toMatchObject({ body: { amount: 45 }, base: { amount: 35 } });
  });

  it("an earlier change held for the person: the later base is Flump's 35, not the 40 shown", async () => {
    const { outbox, queryClient } = setup({
      [`PATCH /budget-entries/${GYM}`]: () => fail("client", 400),
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update(fromScreen(queryClient, 40));
    await outbox.flush();
    expect(outbox.getState().edits[0]?.check?.reason).toBe("refused");
    expect(budget(queryClient)[0]?.amount).toBe(40);
    await outbox.update(fromScreen(queryClient, 45));
    expect(outbox.getState().edits[1]).toMatchObject({
      body: { amount: 45 },
      base: { amount: 35 },
    });
  });

  it("an earlier change that lands gives the later one its value, as before", async () => {
    const gate: Gate = { release: ignore };
    let patches = 0;
    const { outbox, api, queryClient } = setup({
      [`PATCH /budget-entries/${GYM}`]: () => {
        patches += 1;
        if (patches > 1) {
          fail("unavailable");
        }
        return new Promise((resolve) => {
          gate.release = resolve;
        });
      },
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), [gym()]);
    await outbox.update(fromScreen(queryClient, 40));
    const run = outbox.flush();
    while (api.calls.length === 0) {
      await tick();
    }
    await outbox.update(fromScreen(queryClient, 45));
    gate.release(gym({ amount: 40, updatedAt: V3 }));
    await run;
    expect(outbox.getState().edits).toEqual([
      expect.objectContaining({ body: { amount: 45 }, base: { amount: 40 } }),
    ]);
  });
});

const SPLIT_PATH = `/split-groups/${GROUP}`;
const DAY = 24 * 60 * 60 * 1000;
const SAVED_TRAM = {
  ...LISBON.costs[1],
  id: TRAM,
  what: "Tram",
  amount: 12,
  createdAt: VERSION,
  updatedAt: VERSION,
};
const splitCostIds = (queryClient: QueryClient) =>
  queryClient
    .getQueryData<SplitGroupRead>(queryKeys.splitGroup(GROUP))
    ?.group.costs.map((c) => c.id) ?? [];

async function keptTram(routes: Record<string, FakeRoute>, over: Partial<QueuedEdit> = {}) {
  const all = setup({ [`GET ${SPLIT_PATH}`]: () => LISBON, ...routes });
  all.queryClient.setQueryData(queryKeys.splitGroup(GROUP), { group: LISBON, activity: [] });
  await all.outbox.add(keptCostEdit(over));
  return all;
}
const postsOf = (api: ReturnType<typeof fakeApi>) => api.calls.filter((c) => c.method === "POST");

describe("a cost added to a group with no signal (owner, 22 December 2026)", () => {
  it("goes to its group as it was typed, and is in the group before it stops waiting", async () => {
    const { outbox, api, queryClient, store } = await keptTram({
      [`POST ${SPLIT_PATH}/costs`]: () => ({ cost: SAVED_TRAM }),
    });
    expect(savedEdits(store)).toHaveLength(1);
    // Never written into the read, so the sealed copy is only what Flump sent.
    expect(splitCostIds(queryClient)).not.toContain(TRAM);
    const drawn: Array<boolean> = [];
    outbox.subscribe(({ edits }) => {
      const read = queryClient.getQueryData<SplitGroupRead>(queryKeys.splitGroup(GROUP));
      drawn.push(!!read && withKeptCosts(read.group, edits).costs.some((c) => c.id === TRAM));
    });
    await outbox.flush();
    expect(postsOf(api).map((c) => c.body)).toEqual([TRAM_COST]);
    expect(outbox.getState().edits).toEqual([]);
    expect(splitCostIds(queryClient)).toEqual([TRAM, ...LISBON.costs.map((c) => c.id)]);
    expect(drawn).not.toContain(false);
  });

  it("first sent days ago with no answer, it goes again without asking: its id saves it once", async () => {
    const { outbox, api } = await keptTram(
      { [`POST ${SPLIT_PATH}/costs`]: () => ({ cost: SAVED_TRAM }) },
      { sentAt: NOW - 3 * DAY },
    );
    await outbox.flush();
    expect(postsOf(api)).toHaveLength(1);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("landed unseen, untouched since: what is kept here corrects it, with its version", async () => {
    const landed = { ...SAVED_TRAM, amount: 10 };
    const { outbox, api } = await keptTram({
      [`GET ${SPLIT_PATH}`]: () => ({ ...LISBON, costs: [landed, ...LISBON.costs] }),
      [`PATCH ${SPLIT_PATH}/costs/${TRAM}`]: () => ({ cost: SAVED_TRAM }),
    });
    await outbox.flush();
    const { id: _id, ...details } = TRAM_COST;
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([
      expect.objectContaining({ method: "PATCH", body: details, ifMatch: `"${VERSION}"` }),
    ]);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("landed unseen and changed since by somebody else: theirs stays, and nothing is sent", async () => {
    const theirs = { ...SAVED_TRAM, what: "Tram and bus", updatedAt: V3 };
    const { outbox, api, queryClient } = await keptTram({
      [`GET ${SPLIT_PATH}`]: () => ({ ...LISBON, costs: [theirs, ...LISBON.costs] }),
    });
    await outbox.flush();
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(outbox.getState().edits).toEqual([]);
    expect(
      queryClient.getQueryData<SplitGroupRead>(queryKeys.splitGroup(GROUP))?.group.costs[0]?.what,
    ).toBe("Tram and bus");
  });

  it("the group's currency changed since it was typed: the person is asked, and nothing is sent", async () => {
    const { outbox, api } = await keptTram({
      [`GET ${SPLIT_PATH}`]: () => ({ ...LISBON, currency: "EUR" }),
    });
    await outbox.flush();
    expect(postsOf(api)).toEqual([]);
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "refused", kind: "client" });
  });

  it("refused (409, deleted since it landed): the person is asked, and it is not sent again", async () => {
    const { outbox, api } = await keptTram({
      [`POST ${SPLIT_PATH}/costs`]: () => fail("client", 409),
    });
    await outbox.flush();
    await outbox.flush();
    expect(postsOf(api)).toHaveLength(1);
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "refused", kind: "client" });
  });

  it("Flump fails on it (500): the edits behind it still go, and after a day the person can choose", async () => {
    const { outbox, api, clock, queryClient } = await keptTram({
      [`POST ${SPLIT_PATH}/costs`]: () => fail("server", 500),
      "POST /budget-entries": () => ({ ...NEW_ROW, id: ENTRY_ID }),
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), []);
    await outbox.add({
      id: "x",
      kind: "budget.add",
      target: localRowId("x"),
      body: NEW_ROW,
      idempotencyKey: "x",
    });
    await outbox.flush();
    expect(api.calls.filter((c) => c.path === "/budget-entries")).toHaveLength(1);
    expect(outbox.getState().edits.map((e) => [e.id, e.check])).toEqual([[TRAM, undefined]]);
    clock.now = NOW + DAY;
    await outbox.flush();
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "maybeSaved" });
  });

  it("its group gone (404): the person is told", async () => {
    const { outbox } = await keptTram({
      [`POST ${SPLIT_PATH}/costs`]: () => fail("not-found", 404),
    });
    await outbox.flush();
    expect(outbox.getState().edits[0]?.check).toEqual({ reason: "gone" });
  });

  it("still no signal: it waits", async () => {
    const { outbox } = await keptTram({ [`POST ${SPLIT_PATH}/costs`]: () => fail("unavailable") });
    await outbox.flush();
    expect(outbox.getState().edits).toEqual([expect.objectContaining({ id: TRAM, sentAt: NOW })]);
  });

  it("the signal goes while its group is read: it never left, so it can still be changed here", async () => {
    const { outbox, api, store } = await keptTram({
      [`GET ${SPLIT_PATH}`]: () => fail("unavailable"),
    });
    await outbox.flush();
    expect(postsOf(api)).toEqual([]);
    expect(savedEdits(store)).toHaveLength(1);
    expect(outbox.getState().edits.map(isStillHere)).toEqual([true]);
  });

  it("wiped (sign-out) while its group is read: it does not leave the phone", async () => {
    let answer: (value: unknown) => void = ignore;
    const { outbox, api } = await keptTram({
      [`GET ${SPLIT_PATH}`]: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    const run = outbox.flush();
    while (api.calls.length === 0) {
      await tick();
    }
    const wiped = outbox.wipe();
    answer(LISBON);
    await Promise.all([run, wiped]);
    expect(postsOf(api)).toEqual([]);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a group this version cannot read: the edits behind it still go, and it can be changed or deleted", async () => {
    const { outbox, api, queryClient } = await keptTram({
      [`GET ${SPLIT_PATH}`]: () => fail("bad-response", 200),
      "POST /budget-entries": () => ({ ...NEW_ROW, id: ENTRY_ID }),
    });
    queryClient.setQueryData(queryKeys.budgetEntries(), []);
    await outbox.add({
      id: "x",
      kind: "budget.add",
      target: localRowId("x"),
      body: NEW_ROW,
      idempotencyKey: "x",
    });
    await outbox.flush();
    expect(postsOf(api).map((c) => c.path)).toEqual(["/budget-entries"]);
    expect(outbox.getState().edits.map((e) => [e.id, isStillHere(e)])).toEqual([[TRAM, true]]);
    expect(await outbox.discard(TRAM)).toBe(true);
  });

  it("once it is there, its group is the one just read, never the old copy dated as new", async () => {
    const { outbox, queryClient } = await keptTram({
      [`GET ${SPLIT_PATH}`]: () => ({ ...LISBON, name: "Lisbon in May" }),
      [`POST ${SPLIT_PATH}/costs`]: () => ({ cost: SAVED_TRAM }),
    });
    await outbox.flush();
    expect(queryClient.getQueryData<SplitGroupRead>(queryKeys.splitGroup(GROUP))?.group.name).toBe(
      "Lisbon in May",
    );
  });

  it("the page read the group again while it was on its way: that newer read stays", async () => {
    let answer: (value: unknown) => void = ignore;
    const { outbox, api, queryClient } = await keptTram({
      [`POST ${SPLIT_PATH}/costs`]: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    const run = outbox.flush();
    while (postsOf(api).length === 0) {
      await tick();
    }
    queryClient.setQueryData(
      queryKeys.splitGroup(GROUP),
      { group: { ...LISBON, name: "Newer" }, activity: [] },
      { updatedAt: Date.now() + 60_000 },
    );
    answer({ cost: SAVED_TRAM });
    await run;
    expect(queryClient.getQueryData<SplitGroupRead>(queryKeys.splitGroup(GROUP))?.group.name).toBe(
      "Newer",
    );
    expect(splitCostIds(queryClient)).toContain(TRAM);
  });

  it("changed by somebody in the moment before the correction (412): theirs stays", async () => {
    const landed = { ...SAVED_TRAM, amount: 10 };
    const { outbox, api } = await keptTram({
      [`GET ${SPLIT_PATH}`]: () => ({ ...LISBON, costs: [landed, ...LISBON.costs] }),
      [`PATCH ${SPLIT_PATH}/costs/${TRAM}`]: () => fail("client", 412),
    });
    await outbox.flush();
    expect(postsOf(api)).toEqual([]);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("added again after a day of failures: it never reads as one that has not been sent", async () => {
    const { outbox } = await keptTram(
      { [`POST ${SPLIT_PATH}/costs`]: () => fail("unavailable") },
      { sentAt: NOW - 3 * DAY, check: { reason: "maybeSaved" } },
    );
    await outbox.resolve(TRAM, "mine");
    expect(outbox.getState().edits.map(isStillHere)).toEqual([false]);
  });
});

describe("a change kept just as a send begins (review, 22 December 2026)", () => {
  it("a correction still being written to the phone is what is sent, never the add as it was", async () => {
    const { store, gate, slowOnce } = slowStore();
    const { outbox, api } = setup(
      { "POST /budget-entries": () => ({ ...NEW_ROW, amount: 25, id: ENTRY_ID }) },
      store,
    );
    await outbox.add({
      id: "x",
      kind: "budget.add",
      target: localRowId("x"),
      body: NEW_ROW,
      idempotencyKey: "x",
    });
    slowOnce();
    const change = outbox.update({
      kind: "budget.update",
      target: localRowId("x"),
      body: { amount: 25 },
      base: { amount: 20 },
      version: null,
    });
    await tick();
    const run = outbox.flush();
    await tick();
    gate.release();
    await Promise.all([change, run]);
    expect(api.calls.filter((c) => c.method !== "GET").map((c) => c.body)).toEqual([
      { ...NEW_ROW, amount: 25 },
    ]);
    expect(outbox.getState().edits).toEqual([]);
  });

  it("a correction to a cost already on its way is not kept, so its form can say so", async () => {
    let answer: (value: unknown) => void = ignore;
    const { outbox, api } = await keptTram({
      [`POST ${SPLIT_PATH}/costs`]: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    const run = outbox.flush();
    await tick();
    const { body } = keptCostEdit({}, { ...TRAM_COST, amount: 15 });
    await expect(outbox.update({ kind: "splitCost.add", target: TRAM, body })).rejects.toThrow(
      "being sent",
    );
    answer({ cost: SAVED_TRAM });
    await run;
    expect(postsOf(api)).toHaveLength(1);
    expect(outbox.getState().edits).toEqual([]);
  });
});
