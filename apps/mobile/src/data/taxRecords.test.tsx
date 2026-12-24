import {
  BulkCreateTaxRecordsRequest,
  CreateTaxRecordRequest,
  MAX_BULK_TAX_RECORDS,
  UpdateTaxRecordRequest,
} from "@flump/api-contract";
import { QueryObserver } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react-native";
import { useEffect } from "react";
import { fail, fakeApi, testQueryClient, withApi } from "./fakeApi";
import { queryKeys } from "./queryKeys";
import type { ReadyReceipt, ReceiptDevice } from "./receiptFiles";
import { useTaxRecordWrites } from "./taxRecords";
import type { AppTaxRecord, TaxRecordValues, TaxRecordWrites } from "./taxRecords";
import { forgetUnansweredTaxWrites } from "./unansweredTaxWrites";

const ID = "11111111-1111-4111-8111-111111111111";
const VERSION = "2026-12-01T09:00:00.000Z";
const AFTER = "2026-12-01T09:05:00.000Z";

const RECORD: AppTaxRecord = {
  id: ID,
  type: "expense",
  source: "self-employed",
  category: "office_costs",
  name: "Printer ink",
  amount: 40,
  frequency: "one-off",
  date: "2026-05-01",
  endDate: null,
  notes: null,
  accountId: null,
  hasReceipt: false,
  receiptFilename: null,
  receiptMimeType: null,
  updatedAt: VERSION,
};

const VALUES: TaxRecordValues = {
  name: "Printer ink",
  source: "self-employed",
  type: "expense",
  category: "office_costs",
  amount: 40,
  date: "2026-05-01",
  frequency: "one-off",
  endDate: "",
  notes: "",
  accountId: null,
};

const FILE: ReadyReceipt = {
  uri: "file:///cache/manipulated/1.jpg",
  name: "ink & toner.jpg",
  mimeType: "image/jpeg",
  sourceUri: "file:///cache/ImagePicker/1.heic",
};

const BYTES = new Blob(["jpeg"]);

function Harness({ onReady }: { onReady: (writes: TaxRecordWrites) => void }) {
  const writes = useTaxRecordWrites();
  useEffect(() => onReady(writes), [writes, onReady]);
  return null;
}

async function setUp(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi(routes);
  const uploadApi = fakeApi(routes);
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.taxRecords(), [RECORD]);
  const device: ReceiptDevice = {
    uploadApi: uploadApi.client,
    bytesOf: jest.fn(async () => BYTES),
    pick: jest.fn(),
    prepare: jest.fn(),
    download: jest.fn(),
    discard: jest.fn(),
    discardChosen: jest.fn(async () => undefined),
    open: jest.fn(),
  };
  let writes: TaxRecordWrites | undefined;
  const { ui } = withApi(
    <Harness
      onReady={(w) => {
        writes = w;
      }}
    />,
    api.client,
    queryClient,
    device,
  );
  await render(ui);
  await waitFor(() => expect(writes).not.toBeUndefined());
  if (!writes) {
    throw new Error("no writes");
  }
  const rows = () => queryClient.getQueryData<Array<AppTaxRecord>>(queryKeys.taxRecords());
  return { api, uploadApi, device, writes, rows, queryClient };
}

const copyOf = (name: string) => ({
  name,
  source: "rental" as const,
  type: "income" as const,
  category: "rental_income",
  amount: 100,
  date: "2026-04-06",
  frequency: "monthly" as const,
  endDate: null,
  notes: null,
  accountId: null,
  receiptFilename: null,
  receiptMimeType: null,
});

describe("update", () => {
  const LINKED = "00000000-0000-4000-8000-0000000000b1";
  const values = { ...copyOf("Rent"), endDate: "", notes: "" };

  it.each([
    ["a new link", LINKED, { accountId: LINKED }],
    ["no link when it is the saved one", null, {}],
  ])("sends %s", async (_name, accountId, link) => {
    const { api, writes } = await setUp({ [`PATCH /tax-records/${ID}`]: () => RECORD });
    await act(async () => {
      await writes.update(ID, { ...values, accountId });
    });
    expect(api.calls.map((c) => c.body)).toEqual([
      {
        name: "Rent",
        source: "rental",
        type: "income",
        category: "rental_income",
        amount: 100,
        date: "2026-04-06",
        frequency: "monthly",
        endDate: null,
        notes: null,
        ...link,
      },
    ]);
  });
});

const CHOICE = { from: [ID], endEarlier: true };

describe("copyYear", () => {
  it("sends the copies and the ends together", async () => {
    const { api, writes } = await setUp({ "POST /tax-records/bulk": () => [RECORD] });
    const request = {
      records: [copyOf("Rent")],
      capPreviousRecordIds: [{ id: ID, endDate: "2026-03-31" }],
    };
    let result: unknown;
    await act(async () => {
      result = await writes.copyYear(request, CHOICE);
    });
    expect(result).toEqual({ result: "saved", done: 1 });
    expect(api.calls.map((c) => c.body)).toEqual([request]);
  });

  it("stops at the part that fails and says how many were copied", async () => {
    let sent = 0;
    const { api, writes } = await setUp({
      "POST /tax-records/bulk": () => {
        sent += 1;
        return sent === 1 ? [RECORD] : fail("unavailable", 503);
      },
    });
    let result: unknown;
    await act(async () => {
      result = await writes.copyYear(
        {
          records: Array.from({ length: MAX_BULK_TAX_RECORDS + 1 }, (_, i) => copyOf(`Rent ${i}`)),
          capPreviousRecordIds: [{ id: ID, endDate: "2026-03-31" }],
        },
        CHOICE,
      );
    });
    expect(result).toEqual({ result: "failed", done: MAX_BULK_TAX_RECORDS });
    // The ends never go after a failed part, so no record ends without the one that follows it.
    expect(api.calls).toHaveLength(2);
  });
});

describe("copyYear, tried again after part of it landed", () => {
  it("sends only the record that is missing, with the ends as they are now", async () => {
    const records = Array.from({ length: MAX_BULK_TAX_RECORDS + 1 }, (_, i) => copyOf(`Rent ${i}`));
    const server: { rows: Array<AppTaxRecord>; sent: number } = { rows: [RECORD], sent: 0 };
    const { writes, queryClient } = await setUp({
      "GET /tax-records": () => server.rows,
      "POST /tax-records/bulk": (body) => {
        server.sent += 1;
        if (server.sent === 2) {
          return fail("unavailable", 503);
        }
        const made = BulkCreateTaxRecordsRequest.parse(body).records.map((r, i) => ({
          ...RECORD,
          name: r.name,
          source: r.source,
          type: r.type,
          category: r.category,
          amount: r.amount,
          frequency: r.frequency ?? "monthly",
          date: r.date,
          id: `00000000-0000-4000-8${server.sent}00-${String(i).padStart(12, "0")}`,
        }));
        server.rows = [...server.rows, ...made];
        return made;
      },
    });
    const list = new QueryObserver(queryClient, {
      queryKey: queryKeys.taxRecords(),
      queryFn: () => server.rows,
      staleTime: Infinity,
    });
    const stop = list.subscribe(() => undefined);
    const results: Array<unknown> = [];
    await act(async () => {
      for (const capPreviousRecordIds of [[{ id: ID, endDate: "2026-03-31" }], []]) {
        results.push(
          await writes.copyYear(
            { records, capPreviousRecordIds },
            { from: [ID], endEarlier: capPreviousRecordIds.length > 0 },
          ),
        );
      }
    });
    stop();
    expect(results).toEqual([
      { result: "failed", done: MAX_BULK_TAX_RECORDS },
      { result: "saved", done: MAX_BULK_TAX_RECORDS + 1 },
    ]);
    expect(server.rows.slice(1).map((r) => r.name)).toEqual(records.map((r) => r.name));
  });
});

describe("removeAll", () => {
  const OTHER = "00000000-0000-4000-8000-0000000000ff";

  const DELETE_ALL = "POST /tax-records/bulk-delete";

  it("deletes them all in one request", async () => {
    const { api, writes, rows } = await setUp({ [DELETE_ALL]: () => ({ deleted: 2 }) });
    let result: unknown;
    await act(async () => {
      result = await writes.removeAll([OTHER, ID]);
    });
    expect(result).toEqual({ result: "saved", done: 2 });
    expect(api.calls.map((c) => c.body)).toEqual([{ ids: [OTHER, ID] }]);
    expect(rows()).toEqual([]);
  });

  it("stops at the part that fails, and keeps the records it cannot check", async () => {
    const early = Array.from(
      { length: MAX_BULK_TAX_RECORDS },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    let sent = 0;
    const { api, writes, rows } = await setUp({
      [DELETE_ALL]: () => {
        sent += 1;
        return sent === 1 ? { deleted: MAX_BULK_TAX_RECORDS } : fail("unavailable", 503);
      },
    });
    let result: unknown;
    await act(async () => {
      result = await writes.removeAll([...early, ID]);
    });
    expect(result).toEqual({ result: "failed", done: MAX_BULK_TAX_RECORDS });
    expect(api.calls.map((c) => c.body)).toEqual([{ ids: early }, { ids: [ID] }]);
    expect(rows()?.map((r) => r.id)).toEqual([ID]);
  });
});

const keysOf = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => c.path === "/tax-records").map((c) => c.idempotencyKey);

describe("an add whose answer was lost", () => {
  const OTHER = "00000000-0000-4000-8000-0000000000fe";
  it("is not sent again until the list says whether it landed", async () => {
    const { api, writes } = await setUp({
      "POST /tax-records": () => fail("unavailable", 504),
      [`DELETE /tax-records/${ID}`]: () => ({ success: true }),
    });
    await act(async () => {
      await writes.add(VALUES);
      await writes.remove(ID);
      await writes.add(VALUES);
    });
    expect(keysOf(api)).toEqual([expect.any(String)]);
  });

  it("is not taken for a copy of the same name whose amount was corrected here since", async () => {
    const ID_OF_NEW = "00000000-0000-4000-8000-0000000000fd";
    const figure = { ...VALUES, name: "Rent", date: "2026-04-06", accountId: OTHER };
    let list = [RECORD];
    let down = true;
    const addFigure = () => {
      const made = { ...RECORD, accountId: OTHER, id: ID_OF_NEW };
      list = [...list, made];
      return made;
    };
    const { api, writes, queryClient } = await setUp({
      "POST /tax-records": () => (down ? fail("unavailable", 503) : addFigure()),
      "POST /tax-records/bulk": () => {
        list = [RECORD, { ...RECORD, ...copyOf("Rent"), id: OTHER }];
        return fail("unavailable", 504);
      },
      [`PATCH /tax-records/${OTHER}`]: () => {
        list = list.map((r) => (r.id === OTHER ? { ...r, amount: 120 } : r));
        return list[1];
      },
    });
    const observer = new QueryObserver(queryClient, {
      queryKey: queryKeys.taxRecords(),
      queryFn: () => (down ? Promise.reject(new Error("offline")) : list),
      retry: false,
      staleTime: Infinity,
    });
    const stop = observer.subscribe(() => undefined);
    let result: unknown;
    await act(async () => {
      await writes.add(figure);
      await writes.copyYear({ records: [copyOf("Rent")], capPreviousRecordIds: [] }, CHOICE);
      down = false;
      await observer.refetch();
      await writes.update(OTHER, {
        ...VALUES,
        ...copyOf("Rent"),
        amount: 120,
        endDate: "",
        notes: "",
      });
      result = await writes.add(figure);
    });
    stop();
    expect(result).toEqual({ result: "saved", id: ID_OF_NEW });
    expect(keysOf(api)).toHaveLength(2);
  });

  it("is not taken for a typed record on the same account that was corrected here since", async () => {
    const figure = { ...VALUES, name: "Interest", accountId: OTHER };
    let list = [RECORD];
    let answer: "refuse" | "lose" | "save" = "refuse";
    const { writes, queryClient } = await setUp({
      "POST /tax-records": (body) => {
        const { name } = CreateTaxRecordRequest.parse(body);
        if (answer === "refuse") {
          return fail("unavailable", 503);
        }
        const id = name === "Interest" ? ID.replace(/.$/u, "d") : OTHER;
        const made = { ...RECORD, name, amount: 40, accountId: OTHER, id };
        list = [...list, made];
        return answer === "lose" ? fail("unavailable", 504) : made;
      },
      [`PATCH /tax-records/${OTHER}`]: () => {
        list = list.map((r) => (r.id === OTHER ? { ...r, amount: 45 } : r));
        return list[1];
      },
    });
    const observer = new QueryObserver(queryClient, {
      queryKey: queryKeys.taxRecords(),
      queryFn: () => list,
      staleTime: Infinity,
    });
    const stop = observer.subscribe(() => undefined);
    const typed = { ...VALUES, name: "Agent fee", accountId: OTHER };
    let result: unknown;
    await act(async () => {
      await writes.add(figure);
      answer = "lose";
      await writes.add(typed, "00000000-0000-4000-8000-0000000000aa");
      await observer.refetch();
      await writes.update(OTHER, { ...typed, amount: 45 });
      answer = "save";
      result = await writes.add(figure);
    });
    stop();
    expect(result).toEqual({ result: "saved", id: expect.any(String) });
    expect(list.map((r) => r.name)).toEqual([RECORD.name, "Agent fee", "Interest"]);
  });

  it("writes nothing for the next person when it answers after sign-out", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const { writes, rows, queryClient } = await setUp({
      "POST /tax-records": async () => {
        await promise;
        return { ...RECORD, id: OTHER };
      },
    });
    await act(async () => {
      const adding = writes.add(VALUES);
      queryClient.clear();
      forgetUnansweredTaxWrites(queryClient);
      resolve();
      await adding;
    });
    expect(rows()).toBeUndefined();
  });
});

async function withServer() {
  const server = {
    list: [RECORD],
    answer: "save" as "save" | "refuse" | "lose" | "lose-all" | "save-unread",
  };
  const make = (records: ReadonlyArray<CreateTaxRecordRequest>) => {
    if (server.answer === "refuse") {
      return fail("unavailable", 503);
    }
    const made = records.map((r, i) => ({
      ...RECORD,
      ...r,
      amount: Number(r.amount),
      id: `00000000-0000-4000-8000-${String(server.list.length + i).padStart(12, "0")}`,
    }));
    server.list = [...server.list, ...made];
    return server.answer.startsWith("save") ? made : fail("unavailable", 504);
  };
  const patch = (id: string) => (body: unknown) => {
    server.list = server.list.map((r) =>
      r.id === id ? { ...r, ...UpdateTaxRecordRequest.parse(body) } : r,
    );
    return server.list.find((r) => r.id === id);
  };
  const FIRST = "00000000-0000-4000-8000-000000000001";
  const { writes, queryClient } = await setUp({
    "POST /tax-records": (body) => {
      const made = make([CreateTaxRecordRequest.parse(body)]);
      return Array.isArray(made) ? made[0] : made;
    },
    "POST /tax-records/bulk": (body) => make(BulkCreateTaxRecordsRequest.parse(body).records),
    [`PATCH /tax-records/${FIRST}`]: patch(FIRST),
  });
  const observer = new QueryObserver(queryClient, {
    queryKey: queryKeys.taxRecords(),
    queryFn: () =>
      ["lose-all", "save-unread"].includes(server.answer)
        ? Promise.reject(new Error("offline"))
        : server.list,
    retry: false,
    staleTime: Infinity,
  });
  const stop = observer.subscribe(() => undefined);
  return { server, writes, observer, stop, FIRST };
}

describe("a copy that saved while the list could not be read", () => {
  it("is not taken for a refused copy into another year", async () => {
    const first = copyOf("Rent");
    const second = { ...first, date: "2027-04-06" };
    const { server, writes, observer, stop } = await withServer();
    const results: Array<unknown> = [];
    const copy = async (record: typeof first) => {
      results.push(await writes.copyYear({ records: [record], capPreviousRecordIds: [] }, CHOICE));
    };
    await act(async () => {
      server.answer = "save-unread";
      await copy(first);
      server.answer = "refuse";
      await copy(second);
      server.answer = "save";
      await observer.refetch();
      await copy(second);
    });
    stop();
    expect(results).toEqual([
      { result: "saved", done: 1 },
      { result: "failed", done: 0 },
      { result: "saved", done: 1 },
    ]);
    expect(server.list.map((r) => r.date)).toEqual([RECORD.date, first.date, second.date]);
  });
});

describe("ends sent by a copy that saved while the list could not be read", () => {
  it("do not stop a refused copy into another year once ends are unticked", async () => {
    const ends = [{ id: ID, endDate: "2026-03-31" }];
    const second = { ...copyOf("Rent"), date: "2027-04-06" };
    const { server, writes, observer, stop } = await withServer();
    let result: unknown;
    await act(async () => {
      server.answer = "save-unread";
      await writes.copyYear({ records: [copyOf("Rent")], capPreviousRecordIds: ends }, CHOICE);
      server.list = server.list.map((r) => (r.id === ID ? { ...r, endDate: "2026-03-31" } : r));
      server.answer = "refuse";
      await writes.copyYear({ records: [second], capPreviousRecordIds: ends }, CHOICE);
      server.answer = "save";
      await observer.refetch();
      result = await writes.copyYear(
        { records: [second], capPreviousRecordIds: [] },
        { ...CHOICE, endEarlier: false },
      );
    });
    stop();
    expect(result).toEqual({ result: "saved", done: 1 });
    expect(server.list).toHaveLength(3);
  });
});

describe("a copy answered from an earlier try whose records were deleted since", () => {
  it("counts none of them as copied when the list cannot be read", async () => {
    let sent = 0;
    const { writes, queryClient } = await setUp({
      "POST /tax-records/bulk": () => {
        sent += 1;
        return sent === 1 ? fail("unavailable", 504) : [{ ...RECORD, ...copyOf("Rent") }];
      },
    });
    let listed = false;
    const observer = new QueryObserver(queryClient, {
      queryKey: queryKeys.taxRecords(),
      queryFn: () => {
        const readable = listed;
        listed = false;
        return readable ? [RECORD] : Promise.reject(new Error("offline"));
      },
      retry: false,
      staleTime: Infinity,
    });
    const stop = observer.subscribe(() => undefined);
    const request = { records: [copyOf("Rent")], capPreviousRecordIds: [] };
    let result: unknown;
    await act(async () => {
      await writes.copyYear(request, CHOICE);
      listed = true;
      result = await writes.copyYear(request, CHOICE);
    });
    stop();
    expect(result).toEqual({ result: "failed", done: 0 });
  });
});

describe("a record that landed unseen, then was edited here before the retry", () => {
  const ACCOUNT = "00000000-0000-4000-8000-0000000000fe";
  const FIGURE = { ...VALUES, name: "Interest", date: "2026-04-06", accountId: ACCOUNT };
  const COPY = {
    ...copyOf("Loan"),
    source: FIGURE.source,
    type: FIGURE.type,
    category: FIGURE.category,
  };
  const request = { records: [COPY], capPreviousRecordIds: [] };

  it.each(["copy", "figure"])(
    "a copy linked to the figure's account, %s pressed first",
    async (first) => {
      const { server, writes, observer, stop, FIRST } = await withServer();
      const results: Array<unknown> = [];
      await act(async () => {
        server.answer = "refuse";
        await writes.add(FIGURE);
        server.answer = "lose-all";
        await writes.copyYear(request, CHOICE);
        server.answer = "save";
        await observer.refetch();
        await writes.update(FIRST, {
          ...VALUES,
          ...COPY,
          endDate: "",
          notes: "",
          accountId: ACCOUNT,
        });
        const copy = () => writes.copyYear(request, CHOICE);
        const figure = () => writes.add(FIGURE);
        for (const press of first === "copy" ? [copy, figure] : [figure, copy]) {
          results.push(await press());
        }
      });
      stop();
      expect(results).toEqual([
        expect.objectContaining({ result: "saved" }),
        expect.objectContaining({ result: "saved" }),
      ]);
      expect(server.list.map((r) => r.name)).toEqual([RECORD.name, "Loan", "Interest"]);
    },
  );

  it.each([
    ["renamed and unlinked", { name: "Bank", accountId: null }],
    ["moved to another date", { date: "2026-05-06" }],
  ])("a figure that was %s", async (_, change) => {
    const { server, writes, observer, stop, FIRST } = await withServer();
    const results: Array<unknown> = [];
    await act(async () => {
      server.answer = "refuse";
      await writes.copyYear(request, CHOICE);
      server.answer = "lose";
      await writes.add(FIGURE);
      server.answer = "save";
      await observer.refetch();
      await writes.update(FIRST, { ...FIGURE, ...change });
      results.push(await writes.copyYear(request, CHOICE), await writes.add(FIGURE));
    });
    stop();
    expect(results).toEqual([
      { result: "saved", done: 1 },
      { result: "failed", alreadyAdded: true },
    ]);
    expect(server.list).toHaveLength(3);
    expect(server.list[1]).toMatchObject(change);
  });
});

describe("uploadReceipt", () => {
  it("PUTs the bytes on the 30 second client with the type, the encoded name and If-Match, and caches the answer", async () => {
    const { api, uploadApi, device, writes, rows } = await setUp({
      [`PUT /tax-records/${ID}/receipt`]: () => ({
        ...RECORD,
        hasReceipt: true,
        receiptFilename: "ink & toner.jpg",
        receiptMimeType: "image/jpeg",
        updatedAt: AFTER,
      }),
    });
    let result: unknown;
    await act(async () => {
      result = await writes.uploadReceipt(ID, FILE);
    });
    expect(result).toEqual({ kind: "saved" });
    expect(device.bytesOf).toHaveBeenCalledWith(FILE.uri);
    expect(api.calls).toEqual([]);
    expect(uploadApi.calls).toEqual([
      {
        method: "PUT",
        path: `/tax-records/${ID}/receipt`,
        body: undefined,
        ifMatch: `"${VERSION}"`,
        upload: {
          bytes: BYTES,
          contentType: "image/jpeg",
          headers: { "X-Receipt-Filename": "ink%20%26%20toner.jpg" },
        },
      },
    ]);
    expect(rows()?.[0]).toMatchObject({
      hasReceipt: true,
      receiptFilename: "ink & toner.jpg",
      updatedAt: AFTER,
    });
  });

  it("removes the file and the picker's copy once the upload is saved", async () => {
    const { device, writes } = await setUp({
      [`PUT /tax-records/${ID}/receipt`]: () => ({ ...RECORD, hasReceipt: true, updatedAt: AFTER }),
    });
    await act(async () => {
      await writes.uploadReceipt(ID, FILE);
    });
    expect(device.discardChosen).toHaveBeenCalledTimes(1);
    expect(device.discardChosen).toHaveBeenCalledWith(FILE);
  });

  it.each([
    ["a failure", 500, "internal_error"],
    ["a Plus refusal", 403, "plus_required"],
  ])("removes the file and the picker's copy after %s", async (_name, status, code) => {
    const { device, writes } = await setUp({
      [`PUT /tax-records/${ID}/receipt`]: () => fail("client", status, code),
    });
    await act(async () => {
      await writes.uploadReceipt(ID, FILE);
    });
    expect(device.discardChosen).toHaveBeenCalledTimes(1);
    expect(device.discardChosen).toHaveBeenCalledWith(FILE);
  });

  it("removes the files when the bytes cannot be read, and still answers with an error", async () => {
    const { device, writes } = await setUp({});
    jest.mocked(device.bytesOf).mockRejectedValueOnce(new Error("gone"));
    let result: unknown;
    await act(async () => {
      result = await writes.uploadReceipt(ID, FILE);
    });
    expect(result).toMatchObject({ kind: "error" });
    expect(device.discardChosen).toHaveBeenCalledWith(FILE);
  });

  it("answers as it did when removing the files fails", async () => {
    const { device, writes } = await setUp({
      [`PUT /tax-records/${ID}/receipt`]: () => ({ ...RECORD, hasReceipt: true, updatedAt: AFTER }),
    });
    jest.mocked(device.discardChosen).mockRejectedValueOnce(new Error("busy"));
    let result: unknown;
    await act(async () => {
      result = await writes.uploadReceipt(ID, FILE);
    });
    expect(result).toEqual({ kind: "saved" });
  });

  it.each([
    [
      "receipt_too_large",
      413,
      "We saved the record but not the receipt, because the file is too large. Try a smaller file.",
    ],
    [
      "payload_too_large",
      413,
      "We saved the record but not the receipt, because the file is too large. Try a smaller file.",
    ],
    [
      "receipt_allowance_full",
      409,
      "We saved the record but not the receipt, because this file would take you past your receipt space. Remove a receipt you no longer need, then try again.",
    ],
    [
      "unsupported_media_type",
      415,
      "We saved the record but not the receipt, because we could not read the file. Try a PNG, JPEG, WebP or PDF file.",
    ],
    [
      "internal_error",
      500,
      "We saved the record but not the receipt. Edit the record to add the receipt again.",
    ],
  ])(
    "says web's words for %s, and leaves the cached record as it was",
    async (code, status, words) => {
      const { writes, rows } = await setUp({
        [`PUT /tax-records/${ID}/receipt`]: () => fail("client", status, code),
      });
      let result: unknown;
      await act(async () => {
        result = await writes.uploadReceipt(ID, FILE);
      });
      expect(result).toEqual({ kind: "error", message: words });
      expect(rows()?.[0]).toEqual(RECORD);
    },
  );

  it.each(["plus_required", "plan_limit_reached"])(
    "a 403 %s is web's Plus note, not an error",
    async (code) => {
      const { writes } = await setUp({
        [`PUT /tax-records/${ID}/receipt`]: () => fail("client", 403, code),
      });
      let result: unknown;
      await act(async () => {
        result = await writes.uploadReceipt(ID, FILE);
      });
      expect(result).toEqual({
        kind: "note",
        message:
          "We saved the record without the receipt. You have attached 20 receipts this tax year, the most on the free plan. Flump Plus has no limit.",
      });
    },
  );

  it("a 403 with another code is the plain error", async () => {
    const { writes } = await setUp({
      [`PUT /tax-records/${ID}/receipt`]: () => fail("client", 403, "forbidden"),
    });
    let result: unknown;
    await act(async () => {
      result = await writes.uploadReceipt(ID, FILE);
    });
    expect(result).toMatchObject({ kind: "error" });
  });
});

describe("update with clearReceipt", () => {
  it("sends receiptData: null in the record's own PATCH, with If-Match", async () => {
    const { api, writes } = await setUp({
      [`PATCH /tax-records/${ID}`]: () => ({ ...RECORD, updatedAt: AFTER }),
    });
    await act(async () => {
      await writes.update(ID, VALUES, { clearReceipt: true });
    });
    expect(api.calls[0]).toMatchObject({
      method: "PATCH",
      ifMatch: `"${VERSION}"`,
      body: expect.objectContaining({ receiptData: null }),
    });
  });

  it("leaves receiptData out otherwise, so the stored receipt stays", async () => {
    const { api, writes } = await setUp({
      [`PATCH /tax-records/${ID}`]: () => ({ ...RECORD, updatedAt: AFTER }),
    });
    let saved: unknown;
    await act(async () => {
      saved = await writes.update(ID, VALUES);
    });
    expect(saved).toEqual({ result: "saved", id: ID });
    expect(api.calls[0]?.body).not.toHaveProperty("receiptData");
  });
});
