import { BackendError } from "@flump/api-client";
import {
  BUSINESS_DETAILS_PREVIEW,
  CHANGE_COMMITTED_BATCH,
  CHANGE_PREVIEW,
  CHANGE_REVERTED_BATCH,
  CHANGE_STAGED_BATCH,
  COMMITTED_BATCH,
  DISCARDED_BATCH,
  EXISTING_ACCOUNTS,
  PREVIEW,
  REVERTED_BATCH,
  STAGED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { ApiProvider } from "./ApiProvider";
import { fail, fakeApi, fakePage, testQueryClient } from "./fakeApi";
import {
  IMPORT_WRITE_TIMEOUT_MS,
  isImportConflict,
  isImportId,
  useImportActions,
  useImportReviewQuery,
  useImportsQuery,
  useWaitingImports,
} from "./imports";
import { cursorOf, onTheWire } from "./importsTestData";
import { queryKeys } from "./queryKeys";

const BALANCES = STAGED_BATCH.batchId;
const NO_CHOICES = { accountMap: {}, overwriteManual: [] };
const CHANGES = CHANGE_STAGED_BATCH.batchId;
const SAVER = EXISTING_ACCOUNTS[1]?.id ?? "";

function setUp(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi(routes);
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiProvider client={api.client} importWriteClient={api.client} queryClient={queryClient}>
      {children}
    </ApiProvider>
  );
  return { api, queryClient, wrapper };
}

/** Two fakes over the same routes: `api` is the 15 second client, `writeApi` the 60 second one. */
function setUpSplit(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi(routes);
  const writeApi = fakeApi(routes);
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiProvider client={api.client} importWriteClient={writeApi.client} queryClient={queryClient}>
      {children}
    </ApiProvider>
  );
  return { api, writeApi, queryClient, wrapper };
}

const bodiesTo = (api: ReturnType<typeof fakeApi>, suffix: string) =>
  api.calls.filter((c) => c.method === "POST" && c.path.endsWith(suffix)).map((c) => c.body);

describe("isImportId", () => {
  it.each([
    [BALANCES, true],
    ["B0000000-0000-4000-8000-00000000000A", true],
    ["not-an-import", false],
    ["b0000000-0000-4000-8000-00000000000", false],
    ["../accounts", false],
    ["", false],
    [undefined, false],
  ])("%s is %s", (id, expected) => {
    expect(isImportId(id)).toBe(expected);
  });
});

describe("useImportsQuery", () => {
  it("follows X-Next-Cursor to the last page, in the order sent", async () => {
    const second = { ...STAGED_BATCH, batchId: "b0000000-0000-4000-8000-000000000002" };
    const third = { ...STAGED_BATCH, batchId: "b0000000-0000-4000-8000-000000000003" };
    const { api, wrapper } = setUp({
      "GET /imports": (query) => {
        const cursor = cursorOf(query);
        return cursor === undefined
          ? fakePage([onTheWire(STAGED_BATCH)], "c1")
          : cursor === "c1"
            ? fakePage([onTheWire(second)], "c2")
            : fakePage([onTheWire(third)], null);
      },
    });
    const { result } = await renderHook(() => useImportsQuery(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.map((b) => b.batchId)).toEqual([
      BALANCES,
      second.batchId,
      third.batchId,
    ]);
    expect(api.calls.map((c) => c.body)).toEqual([{}, { cursor: "c1" }, { cursor: "c2" }]);
  });

  it("a failed page fails the whole read, never a shorter list", async () => {
    const { wrapper } = setUp({
      "GET /imports": (query) =>
        cursorOf(query) ? fail("client", 400) : fakePage([onTheWire(STAGED_BATCH)], "c1"),
    });
    const { result } = await renderHook(() => useImportsQuery(), { wrapper });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.data).toBeUndefined();
  });

  it("ignores a field it does not know, and refuses a batch without its id", async () => {
    const { wrapper } = setUp({
      "GET /imports": () => [{ ...onTheWire(STAGED_BATCH), someNewField: 1 }],
    });
    const { result } = await renderHook(() => useImportsQuery(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    const bad = setUp({ "GET /imports": () => [{ status: "staged" }] });
    const again = await renderHook(() => useImportsQuery(), { wrapper: bad.wrapper });
    await waitFor(() => expect(again.result.current.error).not.toBeNull());
  });

  it("sends nothing while offline", async () => {
    const { api, wrapper } = setUp({ "GET /imports": () => [] });
    const { result } = await renderHook(() => useImportsQuery({ enabled: false }), { wrapper });
    expect(result.current.data).toBeUndefined();
    expect(api.calls).toEqual([]);
  });
});

describe("useImportReviewQuery", () => {
  const reads = {
    "GET /accounts": () => EXISTING_ACCOUNTS,
  };

  it("does not offer a closed account to import into", async () => {
    const [first, ...rest] = EXISTING_ACCOUNTS;
    const { wrapper } = setUp({
      ...reads,
      "GET /accounts": () => [{ ...first, closedOn: "2026-10-14" }, ...rest],
      [`GET /imports/${BALANCES}`]: () => onTheWire(STAGED_BATCH),
      [`POST /imports/${BALANCES}/preview`]: () => PREVIEW,
    });
    const { result } = await renderHook(() => useImportReviewQuery(BALANCES), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(rest.length).toBeGreaterThan(0);
    expect(result.current.data?.existingAccounts).toEqual(rest);
  });

  it("for an open import asks for the suggested matches, then runs the dry run with them", async () => {
    const { api, wrapper } = setUp({
      ...reads,
      [`GET /imports/${BALANCES}`]: () => onTheWire(STAGED_BATCH),
      [`POST /imports/${BALANCES}/preview`]: () => PREVIEW,
    });
    const { result } = await renderHook(() => useImportReviewQuery(BALANCES), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(bodiesTo(api, "/preview")).toEqual([
      { accountMap: {} },
      // The saver account is suggested for Easy access saver; Stocks ISA gets a new account.
      { accountMap: { saver: SAVER, isa: null } },
    ]);
    expect(result.current.data?.initialPreview).toMatchObject(PREVIEW);
    expect(result.current.data?.existingAccounts).toEqual(EXISTING_ACCOUNTS);
    // The accounts are read without their details, as web's loader does.
    expect(api.calls.find((c) => c.path === "/accounts")?.body).toEqual({ details: "none" });
  });

  it("runs the dry run once when no match is suggested", async () => {
    const none = {
      ...PREVIEW,
      accounts: PREVIEW.accounts.map((a) => ({
        ...a,
        mappedAccountId: null,
        suggestedAccountId: null,
      })),
    };
    const { api, wrapper } = setUp({
      ...reads,
      [`GET /imports/${BALANCES}`]: () => onTheWire(STAGED_BATCH),
      [`POST /imports/${BALANCES}/preview`]: () => none,
    });
    const { result } = await renderHook(() => useImportReviewQuery(BALANCES), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(bodiesTo(api, "/preview")).toEqual([{ accountMap: {} }]);
  });

  it("for a change set sends one dry run with no account map", async () => {
    const { api, wrapper } = setUp({
      ...reads,
      [`GET /imports/${CHANGES}`]: () => onTheWire(CHANGE_STAGED_BATCH),
      [`POST /imports/${CHANGES}/preview`]: () => CHANGE_PREVIEW,
    });
    const { result } = await renderHook(() => useImportReviewQuery(CHANGES), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(bodiesTo(api, "/preview")).toEqual([{}]);
    expect(result.current.data?.initialPreview?.changes).toHaveLength(7);
  });

  it("sends no dry run for an import that is no longer open", async () => {
    const { api, wrapper } = setUp({
      ...reads,
      [`GET /imports/${BALANCES}`]: () => onTheWire(COMMITTED_BATCH),
    });
    const { result } = await renderHook(() => useImportReviewQuery(BALANCES), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.initialPreview).toBeNull();
    expect(bodiesTo(api, "/preview")).toEqual([]);
  });

  it("a 409 from the dry run means it moved on: the import is read again and shown as it is now", async () => {
    let reads_ = 0;
    const { wrapper } = setUp({
      ...reads,
      [`GET /imports/${BALANCES}`]: () =>
        onTheWire(++reads_ === 1 ? STAGED_BATCH : COMMITTED_BATCH),
      [`POST /imports/${BALANCES}/preview`]: () => fail("client", 409, "import_not_staged"),
    });
    const { result } = await renderHook(() => useImportReviewQuery(BALANCES), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.batch.status).toBe("committed");
    expect(result.current.data?.initialPreview).toBeNull();
  });

  it("another failure of the dry run is a failed read, not a review without rows", async () => {
    const { wrapper } = setUp({
      ...reads,
      [`GET /imports/${BALANCES}`]: () => onTheWire(STAGED_BATCH),
      [`POST /imports/${BALANCES}/preview`]: () => fail("client", 400),
    });
    const { result } = await renderHook(() => useImportReviewQuery(BALANCES), { wrapper });
    await waitFor(() => expect(result.current.error).not.toBeNull());
  });

  it("an id that is not a UUID is not found and nothing is sent", async () => {
    const { api, wrapper } = setUp(reads);
    const { result } = await renderHook(() => useImportReviewQuery("../accounts"), { wrapper });
    await waitFor(() => expect(result.current.error).toBeInstanceOf(BackendError));
    expect(result.current.error).toMatchObject({ kind: "not-found" });
    expect(api.calls).toEqual([]);
  });

  it("sends nothing while offline", async () => {
    const { api, wrapper } = setUp(reads);
    await renderHook(() => useImportReviewQuery(BALANCES, { enabled: false }), { wrapper });
    expect(api.calls).toEqual([]);
  });
});

describe("useWaitingImports", () => {
  const list = {
    "GET /imports": () => [STAGED_BATCH, CHANGE_STAGED_BATCH, COMMITTED_BATCH].map(onTheWire),
  };

  it("counts only the imports still waiting for review", async () => {
    const { wrapper } = setUp(list);
    const { result } = await renderHook(
      () => useWaitingImports({ features: ["imports"], online: true }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.waiting).toBe(2));
  });

  it.each([
    ["Imports is closed to the person", { features: ["pay" as const], online: true }],
    ["the open areas are not known yet", { features: undefined, online: true }],
    ["the phone is offline", { features: ["imports" as const], online: false }],
  ])("reads nothing and shows no sign while %s", async (_, given) => {
    const { api, wrapper } = setUp(list);
    const { result } = await renderHook(() => useWaitingImports(given), { wrapper });
    await result.current.refresh();
    expect(result.current.waiting).toBe(0);
    expect(api.calls).toEqual([]);
  });
});

const routes = (over: Parameters<typeof fakeApi>[0] = {}) => ({
  [`POST /imports/${BALANCES}/preview`]: () => PREVIEW,
  [`POST /imports/${BALANCES}/commit`]: () => onTheWire(COMMITTED_BATCH),
  [`POST /imports/${BALANCES}/revert`]: () => onTheWire(REVERTED_BATCH),
  [`POST /imports/${BALANCES}/discard`]: () => onTheWire(DISCARDED_BATCH),
  [`POST /imports/${CHANGES}/preview`]: () => CHANGE_PREVIEW,
  [`POST /imports/${CHANGES}/commit`]: () => onTheWire(CHANGE_COMMITTED_BATCH),
  [`POST /imports/${CHANGES}/revert`]: () => onTheWire(CHANGE_REVERTED_BATCH),
  ...over,
});

const stale = (queryClient: ReturnType<typeof testQueryClient>, key: ReadonlyArray<unknown>) =>
  queryClient.getQueryState(key)?.isInvalidated;

describe("useImportActions", () => {
  it("previews with the account map, as web's `useImportActions` sends it", async () => {
    const { api, wrapper } = setUp(routes());
    const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
    const next = await result.current.preview({ saver: SAVER, isa: null });
    expect(next).toMatchObject(PREVIEW);
    expect(bodiesTo(api, "/preview")).toEqual([{ accountMap: { saver: SAVER, isa: null } }]);
  });

  it("commits an import with the account map and what the person ticked, left out and renamed", async () => {
    const { api, wrapper } = setUp(routes());
    const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
    const done = await result.current.commit(
      {
        accountMap: { saver: SAVER, isa: null },
        overwriteManual: ["saver:2026-09"],
        leaveOutRows: ["isa:2026-08"],
        accountNames: { isa: "House ISA" },
      },
      4,
    );
    expect(done.status).toBe("committed");
    expect(bodiesTo(api, "/commit")).toEqual([
      {
        version: 4,
        accountMap: { saver: SAVER, isa: null },
        overwriteManual: ["saver:2026-09"],
        leaveOutRows: ["isa:2026-08"],
        accountNames: { isa: "House ISA" },
      },
    ]);
  });

  it("previews a change set with an empty body", async () => {
    const { api, wrapper } = setUp(routes());
    const { result } = await renderHook(() => useImportActions(CHANGES), { wrapper });
    await result.current.previewChanges();
    expect(bodiesTo(api, "/preview")).toEqual([{}]);
  });

  it.each([
    ["no confirmation", {}, { rows: ["c1", "c3"] }],
    ["the delete warning", { deletes: true }, { rows: ["c1", "c3"], confirmDeletes: true }],
    [
      "the business details warning",
      { businessDetails: true },
      { rows: ["c1", "c3"], confirmBusinessDetails: true },
    ],
    [
      "both warnings",
      { deletes: true, businessDetails: true },
      { rows: ["c1", "c3"], confirmDeletes: true, confirmBusinessDetails: true },
    ],
    [
      "a confirmation that is false",
      { deletes: false, businessDetails: false },
      { rows: ["c1", "c3"] },
    ],
  ] as const)("commits a change set after %s", async (_name, confirm, body) => {
    const { api, wrapper } = setUp(routes());
    const { result } = await renderHook(() => useImportActions(CHANGES), { wrapper });
    await result.current.commitChanges(["c1", "c3"], confirm, 4);
    expect(bodiesTo(api, "/commit")).toEqual([{ version: 4, ...body }]);
  });

  it("undoes with an empty body", async () => {
    const { api, wrapper } = setUp(routes());
    const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
    const done = await result.current.revert();
    expect(done.status).toBe("reverted");
    expect(bodiesTo(api, "/revert")).toEqual([{}]);
  });

  it("discards with an empty body", async () => {
    const { api, wrapper } = setUp(routes());
    const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
    const done = await result.current.discard();
    expect(done).toMatchObject({ status: "expired", discardedAt: DISCARDED_BATCH.discardedAt });
    expect(bodiesTo(api, "/discard")).toEqual([{}]);
  });

  it("leaves the idempotency key to the client, which adds a new one to each write", async () => {
    const { api, wrapper } = setUp(routes());
    const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
    await result.current.commit(NO_CHOICES, 4);
    const options = api.request.mock.calls.at(-1)?.[1] ?? {};
    // Neither a key of its own nor `false` (opting out): the client names one for a POST.
    expect(options).not.toHaveProperty("idempotencyKey");
  });

  it("refuses to send a body the contract would refuse, before sending it", async () => {
    const { api, wrapper } = setUp(routes());
    const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
    await expect(
      result.current.commit({ accountMap: { saver: "not-a-uuid" }, overwriteManual: [] }, 4),
    ).rejects.toThrow();
    expect(api.calls).toEqual([]);
  });

  describe("after a commit or an undo", () => {
    const AFTER = [
      ["accounts", queryKeys.accounts()],
      ["account details", queryKeys.accountDetails()],
      ["balances", queryKeys.checkIns()],
      ["savings goals", queryKeys.accountGoals()],
      ["budget", queryKeys.budgetEntries()],
      ["tax records", queryKeys.taxRecords()],
      ["work log", queryKeys.workLogs()],
      ["invoices", queryKeys.invoices()],
      ["invoicing settings", queryKeys.invoicingSettings()],
      ["retirement", queryKeys.retirementPlan()],
      ["profile", queryKeys.userProfile()],
      ["the list of imports", queryKeys.importList()],
    ] as const;
    // A read that is not in the list stays as it was.
    const UNTOUCHED = queryKeys.features();

    const prime = (queryClient: ReturnType<typeof testQueryClient>) => {
      for (const [, key] of AFTER) {
        queryClient.setQueryData(key, ["saved"]);
      }
      queryClient.setQueryData(UNTOUCHED, ["saved"]);
    };

    it.each([
      ["commit", (a: ReturnType<typeof useImportActions>) => a.commit(NO_CHOICES, 4)],
      ["commitChanges", (a: ReturnType<typeof useImportActions>) => a.commitChanges(["c1"], {}, 4)],
      ["revert", (a: ReturnType<typeof useImportActions>) => a.revert()],
    ] as const)("%s reads again every kind of record it can touch", async (_name, run) => {
      const { queryClient, wrapper } = setUp(routes());
      prime(queryClient);
      const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
      await act(async () => {
        await run(result.current);
      });
      for (const [name, key] of AFTER) {
        expect([name, stale(queryClient, key)]).toEqual([name, true]);
      }
      expect(stale(queryClient, UNTOUCHED)).toBe(false);
    });

    it("writes the batch the server answered into the review, with no dry run", async () => {
      const { queryClient, wrapper } = setUp(routes());
      queryClient.setQueryData(queryKeys.importReview(BALANCES), {
        batch: STAGED_BATCH,
        initialPreview: PREVIEW,
        existingAccounts: EXISTING_ACCOUNTS,
      });
      const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
      await act(async () => {
        await result.current.commit(NO_CHOICES, 4);
      });
      const cached = queryClient.getQueryData<{
        batch: { status: string };
        initialPreview: unknown;
        existingAccounts: unknown;
      }>(queryKeys.importReview(BALANCES));
      expect(cached?.batch.status).toBe("committed");
      expect(cached?.initialPreview).toBeNull();
      expect(cached?.existingAccounts).toEqual(EXISTING_ACCOUNTS);
    });

    it("a failed write changes nothing: no batch is cached and nothing is read again", async () => {
      const { queryClient, wrapper } = setUp(
        routes({ [`POST /imports/${BALANCES}/commit`]: () => fail("client", 400) }),
      );
      prime(queryClient);
      const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
      await expect(result.current.commit(NO_CHOICES, 4)).rejects.toBeInstanceOf(BackendError);
      for (const [, key] of AFTER) {
        expect(stale(queryClient, key)).toBe(false);
      }
      expect(queryClient.getQueryData(queryKeys.importReview(BALANCES))).toBeUndefined();
    });
  });

  it("a 409 import_conflict is thrown for the review to handle, and nothing is read again", async () => {
    const { queryClient, wrapper } = setUp(
      routes({ [`POST /imports/${CHANGES}/commit`]: () => fail("client", 409, "import_conflict") }),
    );
    queryClient.setQueryData(queryKeys.accounts(), ["saved"]);
    const { result } = await renderHook(() => useImportActions(CHANGES), { wrapper });
    const error = await result.current
      .commitChanges(["c1"], {}, 4)
      .catch((error_: unknown) => error_);
    expect(isImportConflict(error)).toBe(true);
    expect(queryClient.getQueryState(queryKeys.accounts())?.isInvalidated).toBe(false);
  });

  it("waits 60 seconds for a commit or an undo, as web does", () => {
    expect(IMPORT_WRITE_TIMEOUT_MS).toBe(60_000);
  });

  it("sends the commit and the undo on the long client, and the preview and reads on the other", async () => {
    const { api, writeApi, wrapper } = setUpSplit(routes());
    const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
    await result.current.preview({});
    await result.current.previewChanges();
    await result.current.commit(NO_CHOICES, 4);
    await result.current.commitChanges(["c1"], {}, 4);
    await result.current.revert();
    expect(api.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      `POST /imports/${BALANCES}/preview`,
      `POST /imports/${BALANCES}/preview`,
    ]);
    expect(writeApi.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      `POST /imports/${BALANCES}/commit`,
      `POST /imports/${BALANCES}/commit`,
      `POST /imports/${BALANCES}/revert`,
    ]);
  });

  describe("a write that fails with no clear answer", () => {
    const UNCLEAR = [
      ["a timeout", () => fail("unavailable")],
      ["an answer it cannot read", () => fail("bad-response", 200)],
      ["a server error", () => fail("server", 500)],
    ] as const;

    it.each(UNCLEAR)("%s on a commit: a save that landed shows as saved", async (_name, boom) => {
      const { api, queryClient, wrapper } = setUpSplit(
        routes({
          [`POST /imports/${BALANCES}/commit`]: boom,
          [`GET /imports/${BALANCES}`]: () => onTheWire(COMMITTED_BATCH),
        }),
      );
      queryClient.setQueryData(queryKeys.accounts(), ["saved"]);
      queryClient.setQueryData(queryKeys.importReview(BALANCES), {
        batch: STAGED_BATCH,
        initialPreview: PREVIEW,
        existingAccounts: EXISTING_ACCOUNTS,
      });
      const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
      let done: Awaited<ReturnType<typeof result.current.commit>> | undefined;
      await act(async () => {
        done = await result.current.commit(NO_CHOICES, 4);
      });
      expect(done?.status).toBe("committed");
      expect(api.calls.map((c) => `${c.method} ${c.path}`)).toEqual([`GET /imports/${BALANCES}`]);
      const cached = queryClient.getQueryData<{ batch: { status: string } }>(
        queryKeys.importReview(BALANCES),
      );
      expect(cached?.batch.status).toBe("committed");
      expect(stale(queryClient, queryKeys.accounts())).toBe(true);
    });

    it.each(UNCLEAR)(
      "%s on a commit: a batch still staged shows the failure",
      async (_name, boom) => {
        const { api, queryClient, wrapper } = setUpSplit(
          routes({
            [`POST /imports/${BALANCES}/commit`]: boom,
            [`GET /imports/${BALANCES}`]: () => onTheWire(STAGED_BATCH),
          }),
        );
        queryClient.setQueryData(queryKeys.accounts(), ["saved"]);
        const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
        const error = await result.current.commit(NO_CHOICES, 4).catch((error_: unknown) => error_);
        expect(error).toBeInstanceOf(BackendError);
        expect(api.calls.map((c) => c.path)).toEqual([`/imports/${BALANCES}`]);
        expect(stale(queryClient, queryKeys.accounts())).toBe(false);
      },
    );

    it("a change set commit that landed shows as saved too", async () => {
      const { wrapper } = setUpSplit(
        routes({
          [`POST /imports/${CHANGES}/commit`]: () => fail("unavailable"),
          [`GET /imports/${CHANGES}`]: () => onTheWire(CHANGE_COMMITTED_BATCH),
        }),
      );
      const { result } = await renderHook(() => useImportActions(CHANGES), { wrapper });
      const done = await result.current.commitChanges(["c1"], {}, 4);
      expect(done.status).toBe("committed");
    });

    it.each(UNCLEAR)("%s on an undo: an undo that landed shows as undone", async (_name, boom) => {
      const { api, wrapper } = setUpSplit(
        routes({
          [`POST /imports/${BALANCES}/revert`]: boom,
          [`GET /imports/${BALANCES}`]: () => onTheWire(REVERTED_BATCH),
        }),
      );
      const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
      const done = await result.current.revert();
      expect(done.status).toBe("reverted");
      expect(api.calls.map((c) => c.path)).toEqual([`/imports/${BALANCES}`]);
    });

    it.each(UNCLEAR)(
      "%s on an undo: a batch still saved shows the failure",
      async (_name, boom) => {
        const { wrapper } = setUpSplit(
          routes({
            [`POST /imports/${BALANCES}/revert`]: boom,
            [`GET /imports/${BALANCES}`]: () => onTheWire(COMMITTED_BATCH),
          }),
        );
        const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
        await expect(result.current.revert()).rejects.toBeInstanceOf(BackendError);
      },
    );

    it("when the batch cannot be read either, the first failure is thrown", async () => {
      const { wrapper } = setUpSplit(
        routes({
          [`POST /imports/${BALANCES}/commit`]: () => fail("unavailable"),
          [`GET /imports/${BALANCES}`]: () => fail("server", 500),
        }),
      );
      const { result } = await renderHook(() => useImportActions(BALANCES), { wrapper });
      await expect(result.current.commit(NO_CHOICES, 4)).rejects.toMatchObject({
        kind: "unavailable",
      });
    });

    it("a conflict is not read again: the batch is as it was", async () => {
      const { api, wrapper } = setUpSplit(
        routes({
          [`POST /imports/${CHANGES}/commit`]: () => fail("client", 409, "import_conflict"),
          [`GET /imports/${CHANGES}`]: () => onTheWire(CHANGE_COMMITTED_BATCH),
        }),
      );
      const { result } = await renderHook(() => useImportActions(CHANGES), { wrapper });
      const error = await result.current
        .commitChanges(["c1"], {}, 4)
        .catch((error_: unknown) => error_);
      expect(isImportConflict(error)).toBe(true);
      expect(api.calls).toEqual([]);
    });
  });

  it("a business details change set uses the same routes", async () => {
    const { api, wrapper } = setUp(
      routes({ [`POST /imports/${CHANGES}/preview`]: () => BUSINESS_DETAILS_PREVIEW }),
    );
    const { result } = await renderHook(() => useImportActions(CHANGES), { wrapper });
    const next = await result.current.previewChanges();
    expect(next.changes).toHaveLength(8);
    expect(api.calls.map((c) => c.path)).toEqual([`/imports/${CHANGES}/preview`]);
  });
});

describe("isImportConflict", () => {
  it.each([
    [fail409("import_conflict"), true],
    [fail409("import_not_staged"), false],
    [new BackendError("client", "/fake", 400), false],
    [new Error("nope"), false],
    [undefined, false],
  ])("%#", (error, expected) => {
    expect(isImportConflict(error)).toBe(expected);
  });
});

function fail409(code: string): BackendError {
  const error = new BackendError("client", "/fake", 409);
  error.code = code;
  return error;
}
