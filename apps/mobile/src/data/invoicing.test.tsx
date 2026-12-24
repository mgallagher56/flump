import { INVOICE_REFUSALS, INVOICE_RESTORE_REFUSALS } from "@flump/finance-engine/invoicing";
import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { memoryOutboxDevice } from "../testing/outboxDevice";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "./fakeApi";
import type { FakeRoute } from "./fakeApi";
import {
  useInvoiceWrites,
  useInvoicesQuery,
  useInvoicingSettingsQuery,
  useWorkLogsQuery,
  useWorkLogWrites,
} from "./invoicing";
import type { InvoiceWriteOutcome, InvoicingWriteResult } from "./invoicing";
import { CACHED_READS } from "./offlineCache";
import type { QueuedEdit } from "./outbox";
import { OutboxProvider } from "./OutboxProvider";
import { queryKeys } from "./queryKeys";

const resultOf = (written: InvoicingWriteResult | InvoiceWriteOutcome) =>
  typeof written === "string" ? written : written.result;

const SETTINGS = {
  id: "11111111-1111-4111-8111-111111111111",
  defaultHourlyRate: 80,
  businessName: "Studio North Ltd",
  businessAddress: "14 King Street, Manchester",
  businessEmail: "billing@studionorth.example",
  vatNumber: "GB123456789",
  invoicePrefix: "INV-",
  nextInvoiceSequence: 3,
  defaultPaymentTermsDays: 30,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-15T10:00:00.000Z",
};

const ENTRY_1 = {
  id: "22222222-2222-4222-8222-222222222201",
  date: "2026-11-18",
  description: "Design review",
  hoursWorked: 2,
  hourlyRate: 80,
  amount: 160,
  clientName: "Britannia Media Ltd",
  incomeSource: "self-employed" as const,
  invoiceId: null,
  notes: null,
  createdAt: "2026-11-18T17:00:00.000Z",
  updatedAt: "2026-11-18T17:00:00.000Z",
};

const ENTRY_2 = {
  ...ENTRY_1,
  id: "22222222-2222-4222-8222-222222222202",
  date: "2026-11-19",
  description: "API wiring",
  updatedAt: "2026-11-19T17:00:00.000Z",
};

const INVOICE_1 = {
  id: "33333333-3333-4333-8333-333333333301",
  invoiceNumber: "INV-0001",
  status: "issued" as const,
  clientName: "Britannia Media Ltd",
  clientEmail: null,
  clientAddress: null,
  issueDate: "2026-11-10",
  dueDate: "2026-12-10",
  paidDate: null,
  taxYear: "2026/27",
  lineCount: 1,
  totalHours: 2,
  subtotal: 160,
  vatRatePct: null,
  vatAmount: 0,
  total: 160,
  notes: null,
  taxRecordId: null,
  entries: [],
  createdAt: "2026-11-10T09:00:00.000Z",
  updatedAt: "2026-11-10T09:00:00.000Z",
};

const cursorOf = (query: unknown): string | undefined =>
  typeof query === "object" &&
  query !== null &&
  "cursor" in query &&
  typeof query.cursor === "string"
    ? query.cursor
    : undefined;

function setup(routes: Record<string, FakeRoute>) {
  const api = fakeApi(routes);
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    withApi(children, api.client, queryClient).ui;
  return { api, queryClient, wrapper };
}

describe("invoicing data door", () => {
  it("only the work log list joins the sealed offline cache (CACHED_READS; owner, 11 December 2026)", () => {
    const cachedKeys = Object.values(CACHED_READS).map((entry) => JSON.stringify(entry.key));
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.invoicingSettings()));
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.invoices()));
    expect(CACHED_READS.workLogs.key).toEqual(queryKeys.workLogs());
    expect(CACHED_READS.workLogs.optional).toBe(true);
  });

  it("reads settings, follows X-Next-Cursor across pages of work logs and invoices, and ignores unknown fields", async () => {
    const { api, wrapper } = setup({
      "GET /invoicing/settings": () => ({ settings: { ...SETTINGS, extraFutureField: 42 } }),
      "GET /work-logs": (q) =>
        cursorOf(q) === "wl-2"
          ? fakePage({ entries: [ENTRY_2], nextCursor: null }, null)
          : fakePage({ entries: [{ ...ENTRY_1, futureTag: "x" }], nextCursor: "wl-2" }, "wl-2"),
      "GET /invoices": (q) =>
        cursorOf(q) === "inv-2"
          ? fakePage(
              {
                invoices: [{ ...INVOICE_1, id: "33333333-3333-4333-8333-333333333302" }],
                nextCursor: null,
              },
              null,
            )
          : fakePage({ invoices: [INVOICE_1], nextCursor: "inv-2" }, "inv-2"),
    });

    const settingsHook = await renderHook(() => useInvoicingSettingsQuery(), { wrapper });
    const logsHook = await renderHook(() => useWorkLogsQuery(), { wrapper });
    const invHook = await renderHook(() => useInvoicesQuery(), { wrapper });

    await waitFor(() => {
      expect(settingsHook.result.current.data?.invoicePrefix).toBe("INV-");
      expect(logsHook.result.current.data?.map((e) => e.id)).toEqual([ENTRY_1.id, ENTRY_2.id]);
      expect(invHook.result.current.data).toHaveLength(2);
    });
    expect(api.calls.filter((c) => c.path === "/work-logs").map((c) => c.body)).toEqual([
      undefined,
      { cursor: "wl-2" },
    ]);
  });

  it("treats a failed page 2 as an error rather than returning a partial list", async () => {
    const { wrapper } = setup({
      "GET /work-logs": (q) =>
        cursorOf(q) === "wl-2"
          ? fail("unavailable", 503)
          : fakePage({ entries: [ENTRY_1], nextCursor: "wl-2" }, "wl-2"),
    });

    const hook = await renderHook(() => useWorkLogsQuery(), { wrapper });
    // A 503 is retried twice (1 s, then 2 s) before the read gives up.
    await waitFor(
      () => {
        expect(hook.result.current.error).toBeTruthy();
      },
      { timeout: 8000 },
    );
    expect(hook.result.current.data).toBeUndefined();
  });

  it("treats a body nextCursor without X-Next-Cursor header as bad-response", async () => {
    const { wrapper } = setup({
      "GET /work-logs": () => fakePage({ entries: [ENTRY_1], nextCursor: "wl-2" }, null),
    });

    const hook = await renderHook(() => useWorkLogsQuery(), { wrapper });
    await waitFor(() => {
      expect(hook.result.current.error).toBeTruthy();
    });
    expect(hook.result.current.data).toBeUndefined();
  });

  it("fails the whole read when the X-Next-Cursor header and the body nextCursor disagree", async () => {
    const { api, wrapper } = setup({
      "GET /work-logs": (q) =>
        cursorOf(q) === "wl-2"
          ? fakePage({ entries: [ENTRY_2], nextCursor: null }, null)
          : fakePage({ entries: [ENTRY_1], nextCursor: "wl-other" }, "wl-2"),
    });

    const hook = await renderHook(() => useWorkLogsQuery(), { wrapper });
    await waitFor(() => {
      expect(hook.result.current.error).toBeTruthy();
    });
    expect(hook.result.current.data).toBeUndefined();
    expect(api.calls.filter((c) => c.path === "/work-logs")).toHaveLength(1);
  });

  it("treats an out-of-step payload missing required fields as bad-response", async () => {
    const { wrapper } = setup({
      "GET /invoicing/settings": () => ({ settings: { defaultHourlyRate: 80 } }),
    });

    const hook = await renderHook(() => useInvoicingSettingsQuery(), { wrapper });
    await waitFor(() => {
      expect(hook.result.current.error).toBeTruthy();
    });
  });

  it("sends Idempotency-Key on POST, If-Match on PATCH and DELETE, and invalidates workLogs", async () => {
    const { api, queryClient, wrapper } = setup({
      "GET /work-logs": () => fakePage({ entries: [ENTRY_1], nextCursor: null }, null),
      "GET /invoices": () => fakePage({ invoices: [], nextCursor: null }, null),
      "POST /work-logs": () => ({ entry: ENTRY_2 }),
      [`PATCH /work-logs/${ENTRY_1.id}`]: () => ({ entry: { ...ENTRY_1, description: "Updated" } }),
      [`DELETE /work-logs/${ENTRY_1.id}`]: () => ({ id: ENTRY_1.id }),
    });
    queryClient.setQueryData(queryKeys.workLogs(), [ENTRY_1]);
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = await renderHook(() => useWorkLogWrites(), { wrapper });

    const addOutcome = await result.current.add(
      {
        date: "2026-11-20",
        description: "New work",
        hoursWorked: 3,
        hourlyRate: 80,
        clientName: null,
        incomeSource: "self-employed",
      },
      "00000000-0000-4000-8000-000000000901",
    );
    expect(addOutcome).toBe("saved");

    const patchOutcome = await result.current.update(ENTRY_1.id, {
      description: "Updated",
      hoursWorked: 4,
      hourlyRate: 80,
    });
    expect(patchOutcome).toBe("saved");

    const deleteOutcome = await result.current.remove(ENTRY_1.id);
    expect(deleteOutcome).toBe("saved");

    const postCall = api.calls.find((c) => c.method === "POST");
    const patchCall = api.calls.find((c) => c.method === "PATCH");
    const deleteCall = api.calls.find((c) => c.method === "DELETE");
    expect(postCall?.idempotencyKey).toBe("00000000-0000-4000-8000-000000000901");
    expect(patchCall?.ifMatch).toBe(`"${ENTRY_1.updatedAt}"`);
    expect(deleteCall?.ifMatch).toBe(`"${ENTRY_1.updatedAt}"`);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.workLogs() });
  });

  it("maps 412 to conflict and 409/400 to refused, invalidating workLogs and invoices", async () => {
    const { queryClient, wrapper } = setup({
      "GET /work-logs": () => fakePage({ entries: [ENTRY_1], nextCursor: null }, null),
      "GET /invoices": () => fakePage({ invoices: [], nextCursor: null }, null),
      [`PATCH /work-logs/${ENTRY_1.id}`]: () => fail("client", 412),
      [`DELETE /work-logs/${ENTRY_1.id}`]: () => fail("client", 409, "entry_locked"),
    });
    queryClient.setQueryData(queryKeys.workLogs(), [ENTRY_1]);
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = await renderHook(() => useWorkLogWrites(), { wrapper });

    expect(
      await result.current.update(ENTRY_1.id, {
        description: "Edited",
        hoursWorked: 2,
        hourlyRate: 80,
      }),
    ).toBe("conflict");
    expect(await result.current.remove(ENTRY_1.id)).toBe("refused");

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.workLogs() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.invoices() });
  });

  it("maps a 404 (entry gone) to refused and reads the lists again after an unknown edit or delete", async () => {
    let status = 404;
    const { queryClient, wrapper } = setup({
      "GET /work-logs": () => fakePage({ entries: [ENTRY_1], nextCursor: null }, null),
      "GET /invoices": () => fakePage({ invoices: [], nextCursor: null }, null),
      [`PATCH /work-logs/${ENTRY_1.id}`]: () => fail("not-found", 404),
      [`DELETE /work-logs/${ENTRY_1.id}`]: () =>
        fail(status >= 500 ? "unavailable" : status === 404 ? "not-found" : "client", status),
    });
    queryClient.setQueryData(queryKeys.workLogs(), [ENTRY_1]);
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = await renderHook(() => useWorkLogWrites(), { wrapper });

    expect(
      await result.current.update(ENTRY_1.id, {
        description: "Edited",
        hoursWorked: 2,
        hourlyRate: 80,
      }),
    ).toBe("refused");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.workLogs() });

    invalidateSpy.mockClear();
    status = 503;
    expect(await result.current.remove(ENTRY_1.id)).toBe("failed");
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.workLogs() });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.invoices() });
    });
  });

  it("answers invalid for a payload the strict request schema refuses, sending and reloading nothing", async () => {
    const { api, queryClient, wrapper } = setup({});
    queryClient.setQueryData(queryKeys.workLogs(), [ENTRY_1]);
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = await renderHook(() => useWorkLogWrites(), { wrapper });

    expect(
      await result.current.add(
        {
          date: "2026-11-20",
          description: "x".repeat(501),
          hoursWorked: 3,
          hourlyRate: 80,
          clientName: null,
          incomeSource: "self-employed",
        },
        "00000000-0000-4000-8000-000000000902",
      ),
    ).toBe("invalid");
    expect(
      await result.current.update(ENTRY_1.id, {
        description: "Edited",
        hoursWorked: -1,
        hourlyRate: 80,
      }),
    ).toBe("invalid");
    expect(api.calls).toEqual([]);
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it("never sends PATCH or DELETE without If-Match: a cached row with no updatedAt is refused and the lists read again", async () => {
    const { api, queryClient, wrapper } = setup({
      "GET /work-logs": () => fakePage({ entries: [ENTRY_1], nextCursor: null }, null),
      "GET /invoices": () => fakePage({ invoices: [], nextCursor: null }, null),
    });
    const { updatedAt: _dropped, ...withoutUpdatedAt } = ENTRY_1;
    queryClient.setQueryData(queryKeys.workLogs(), [withoutUpdatedAt]);
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = await renderHook(() => useWorkLogWrites(), { wrapper });

    expect(
      await result.current.update(ENTRY_1.id, {
        description: "Edited",
        hoursWorked: 2,
        hourlyRate: 80,
      }),
    ).toBe("refused");
    expect(await result.current.remove(ENTRY_1.id)).toBe("refused");
    expect(await result.current.remove("22222222-2222-4222-8222-222222222299")).toBe("refused");

    expect(api.calls.filter((c) => c.method === "PATCH" || c.method === "DELETE")).toEqual([]);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.workLogs() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.invoices() });
  });

  it("answers failed (outcome unknown) for a POST that times out, hits a 5xx, or finds its key busy or reused", async () => {
    let status = 503;
    const { queryClient, wrapper } = setup({
      "GET /work-logs": () => fakePage({ entries: [ENTRY_1], nextCursor: null }, null),
      "POST /work-logs": () =>
        status === 0 ? fail("unavailable") : fail(status >= 500 ? "unavailable" : "client", status),
    });
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = await renderHook(() => useWorkLogWrites(), { wrapper });
    const payload = {
      date: "2026-11-20",
      description: "New work",
      hoursWorked: 3,
      hourlyRate: 80,
      clientName: null,
      incomeSource: "self-employed" as const,
    };

    for (const next of [0, 503, 409, 422]) {
      status = next;
      expect(await result.current.add(payload, "00000000-0000-4000-8000-000000000903")).toBe(
        "failed",
      );
    }
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.workLogs() });
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: queryKeys.invoices() });
  });
});

const key = (k: ReadonlyArray<string>) => JSON.stringify(k);

describe("invoice writes (S23 PR C)", () => {
  const DRAFT_INVOICE = {
    ...INVOICE_1,
    id: "33333333-3333-4333-8333-333333333309",
    status: "draft" as const,
    updatedAt: "2026-11-12T09:00:00.000Z",
  };
  type InvoiceRow = Omit<typeof INVOICE_1, "status"> & { status: "draft" | "issued" };
  const answer = (row: InvoiceRow) => () => ({ invoice: row });
  const writeRoutes = (id: string, row: InvoiceRow) => ({
    "GET /work-logs": () => fakePage({ entries: [ENTRY_1], nextCursor: null }, null),
    "GET /invoices": () => fakePage({ invoices: [row], nextCursor: null }, null),
    "GET /invoicing/settings": () => ({ settings: SETTINGS }),
    "GET /tax-records": () => [],
    "POST /invoices": answer(row),
    [`PATCH /invoices/${id}`]: answer(row),
    [`DELETE /invoices/${id}`]: () => ({ id }),
    [`POST /invoices/${id}/issue`]: answer(row),
    [`POST /invoices/${id}/mark-paid`]: answer(row),
    [`POST /invoices/${id}/change-paid-date`]: answer(row),
    [`POST /invoices/${id}/mark-unpaid`]: answer(row),
    [`POST /invoices/${id}/void`]: answer(row),
    [`POST /invoices/${id}/restore-draft`]: answer(row),
    [`POST /invoices/${id}/sync-to-tax`]: answer(row),
  });

  it("sends If-Match on every conditional write, strict bodies, and refreshes the affected keys", async () => {
    const { api, queryClient, wrapper } = setup(writeRoutes(DRAFT_INVOICE.id, DRAFT_INVOICE));
    queryClient.setQueryData(queryKeys.invoices(), [DRAFT_INVOICE]);
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = await renderHook(() => useInvoiceWrites(), { wrapper });
    const id = DRAFT_INVOICE.id;
    const keysFor = async (run: () => Promise<InvoicingWriteResult | InvoiceWriteOutcome>) => {
      invalidateSpy.mockClear();
      expect(resultOf(await run())).toBe("saved");
      return invalidateSpy.mock.calls.map(([filters]) => JSON.stringify(filters?.queryKey));
    };
    const billing = [
      key(queryKeys.invoices()),
      key(queryKeys.workLogs()),
      key(queryKeys.invoicingSettings()),
    ];

    expect(
      await keysFor(() =>
        result.current.create(
          {
            workLogEntryIds: [ENTRY_1.id],
            clientName: "Client",
            clientEmail: null,
            clientAddress: null,
            issueDate: "2026-11-21",
            vatRatePct: null,
            notes: null,
          },
          "00000000-0000-4000-8000-000000000b01",
        ),
      ),
    ).toEqual(billing);
    expect(
      await keysFor(() =>
        result.current.update(id, { clientName: "Client", vatRatePct: 20, notes: null }),
      ),
    ).toEqual([key(queryKeys.invoices())]);
    expect(await keysFor(() => result.current.issue(id))).toEqual([key(queryKeys.invoices())]);
    expect(await keysFor(() => result.current.markPaid(id, "2026-11-21"))).toEqual([
      key(queryKeys.invoices()),
    ]);
    expect(await keysFor(() => result.current.markPaid(id, "2026-11-21", undefined, true))).toEqual(
      [key(queryKeys.invoices()), key(queryKeys.taxRecords())],
    );
    const invoicesAndTax = [key(queryKeys.invoices()), key(queryKeys.taxRecords())];
    expect(await keysFor(() => result.current.changePaidDate(id, "2026-11-20"))).toEqual(
      invoicesAndTax,
    );
    expect(await keysFor(() => result.current.markUnpaid(id))).toEqual(invoicesAndTax);
    expect(await keysFor(() => result.current.voidInvoice(id))).toEqual(billing);
    expect(await keysFor(() => result.current.restoreToDraft(id))).toEqual(billing);
    expect(await keysFor(() => result.current.syncToTax(id))).toEqual([
      key(queryKeys.invoices()),
      key(queryKeys.taxRecords()),
    ]);
    expect(await keysFor(() => result.current.remove(id))).toEqual(billing);

    const writes = api.calls.filter((c) => c.method !== "GET");
    expect(writes.map((c) => [c.method, c.path, c.body])).toEqual([
      [
        "POST",
        "/invoices",
        {
          workLogEntryIds: [ENTRY_1.id],
          clientName: "Client",
          clientEmail: null,
          clientAddress: null,
          issueDate: "2026-11-21",
          vatRatePct: null,
          notes: null,
        },
      ],
      ["PATCH", `/invoices/${id}`, { clientName: "Client", vatRatePct: 20, notes: null }],
      ["POST", `/invoices/${id}/issue`, {}],
      ["POST", `/invoices/${id}/mark-paid`, { paidDate: "2026-11-21" }],
      ["POST", `/invoices/${id}/mark-paid`, { paidDate: "2026-11-21", addToSelfAssessment: true }],
      ["POST", `/invoices/${id}/change-paid-date`, { paidDate: "2026-11-20" }],
      ["POST", `/invoices/${id}/mark-unpaid`, {}],
      ["POST", `/invoices/${id}/void`, {}],
      ["POST", `/invoices/${id}/restore-draft`, {}],
      ["POST", `/invoices/${id}/sync-to-tax`, {}],
      ["DELETE", `/invoices/${id}`, undefined],
    ]);
    expect(writes[0]?.idempotencyKey).toBe("00000000-0000-4000-8000-000000000b01");
    expect(writes[0]?.ifMatch).toBeUndefined();
    for (const call of writes.slice(1)) {
      expect(call.ifMatch).toBe(`"${DRAFT_INVOICE.updatedAt}"`);
    }
  });

  it("restore to draft passes on only the engine's known refusal lines", async () => {
    const id = DRAFT_INVOICE.id;
    let detail = INVOICE_RESTORE_REFUSALS.entryOnAnotherInvoice as string;
    const { queryClient, wrapper } = setup({
      ...writeRoutes(id, DRAFT_INVOICE),
      [`POST /invoices/${id}/restore-draft`]: () => fail("client", 409, "conflict", detail),
    });
    queryClient.setQueryData(queryKeys.invoices(), [DRAFT_INVOICE]);
    const { result } = await renderHook(() => useInvoiceWrites(), { wrapper });
    expect(await result.current.restoreToDraft(id)).toEqual({
      result: "refused",
      refusal: INVOICE_RESTORE_REFUSALS.entryOnAnotherInvoice,
    });
    detail = "raw server text";
    expect(await result.current.restoreToDraft(id)).toEqual({ result: "refused", refusal: null });
  });

  it("says why a number, a date change or an undo was refused, in the engine's words only", async () => {
    const id = DRAFT_INVOICE.id;
    let detail: string = INVOICE_REFUSALS.numberTaken;
    const refuse = () => fail("client", 409, "conflict", detail);
    const { queryClient, wrapper } = setup({
      ...writeRoutes(id, DRAFT_INVOICE),
      "POST /invoices": refuse,
      [`PATCH /invoices/${id}`]: refuse,
      [`POST /invoices/${id}/change-paid-date`]: refuse,
      [`POST /invoices/${id}/mark-unpaid`]: refuse,
    });
    queryClient.setQueryData(queryKeys.invoices(), [DRAFT_INVOICE]);
    const { result } = await renderHook(() => useInvoiceWrites(), { wrapper });
    const draft = { clientName: "Client", vatRatePct: null, notes: null, invoiceNumber: "A-7" };
    const create = () =>
      result.current.create(
        {
          ...draft,
          workLogEntryIds: [ENTRY_1.id],
          clientEmail: null,
          clientAddress: null,
          issueDate: "2026-11-21",
        },
        "00000000-0000-4000-8000-000000000b04",
      );
    expect(await create()).toEqual({ result: "refused", refusal: detail });
    expect(await result.current.update(id, draft)).toEqual({ result: "refused", refusal: detail });
    detail = INVOICE_REFUSALS.recordChanged;
    expect(await result.current.changePaidDate(id, "2026-11-20")).toEqual({
      result: "refused",
      refusal: detail,
    });
    detail = INVOICE_REFUSALS.recordHasReceipt;
    expect(await result.current.markUnpaid(id)).toEqual({ result: "refused", refusal: detail });
    detail = "raw server text";
    expect(await create()).toEqual({ result: "failed", refusal: null });
    expect(await result.current.markUnpaid(id)).toEqual({ result: "refused", refusal: null });
  });

  it("never sends a conditional write without If-Match: it is refused and the lists read again", async () => {
    const { updatedAt: _dropped, ...noVersion } = DRAFT_INVOICE;
    const { api, queryClient, wrapper } = setup(writeRoutes(DRAFT_INVOICE.id, DRAFT_INVOICE));
    queryClient.setQueryData(queryKeys.invoices(), [noVersion]);
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = await renderHook(() => useInvoiceWrites(), { wrapper });
    const id = DRAFT_INVOICE.id;

    for (const run of [
      () => result.current.update(id, { clientName: "Client", vatRatePct: null, notes: null }),
      () => result.current.issue(id),
      () => result.current.markPaid(id, "2026-11-21"),
      () => result.current.changePaidDate(id, "2026-11-20"),
      () => result.current.markUnpaid(id),
      () => result.current.voidInvoice(id),
      () => result.current.syncToTax(id),
      () => result.current.remove(id),
      () => result.current.issue("33333333-3333-4333-8333-333333333399"),
    ]) {
      expect(resultOf(await run())).toBe("refused");
    }
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.invoices() });
  });

  it("maps 412 to conflict, 409 and 400 to refused, an unknown create to failed, and a refused body to invalid", async () => {
    let status = 412;
    const id = DRAFT_INVOICE.id;
    const { api, queryClient, wrapper } = setup({
      ...writeRoutes(id, DRAFT_INVOICE),
      [`POST /invoices/${id}/issue`]: () => fail("client", status),
      "POST /invoices": () => fail(status >= 500 ? "unavailable" : "client", status),
    });
    queryClient.setQueryData(queryKeys.invoices(), [DRAFT_INVOICE]);
    const { result } = await renderHook(() => useInvoiceWrites(), { wrapper });

    expect(await result.current.issue(id)).toBe("conflict");
    status = 409;
    expect(await result.current.issue(id)).toBe("refused");
    status = 400;
    expect(await result.current.issue(id)).toBe("refused");

    const create = {
      workLogEntryIds: [ENTRY_1.id],
      clientName: "Client",
      clientEmail: null,
      clientAddress: null,
      issueDate: "2026-11-21",
      vatRatePct: null,
      notes: null,
    };
    for (const next of [503, 409, 422]) {
      status = next;
      expect(await result.current.create(create, "00000000-0000-4000-8000-000000000b02")).toEqual({
        result: "failed",
        refusal: null,
      });
    }
    status = 400;
    expect(await result.current.create(create, "00000000-0000-4000-8000-000000000b02")).toEqual({
      result: "refused",
      refusal: null,
    });

    const before = api.calls.length;
    expect(
      await result.current.create(
        { ...create, workLogEntryIds: Array.from({ length: 201 }, () => ENTRY_1.id) },
        "00000000-0000-4000-8000-000000000b03",
      ),
    ).toEqual({ result: "invalid", refusal: null });
    expect(
      await result.current.update(id, { clientName: "Client", vatRatePct: 101, notes: null }),
    ).toEqual({ result: "invalid", refusal: null });
    expect(api.calls.slice(before)).toEqual([]);
  });

  it("maps a 404 (invoice gone) to refused, and an unknown outcome on any conditional write reads billing again", async () => {
    let status = 404;
    const id = DRAFT_INVOICE.id;
    const { queryClient, wrapper } = setup({
      ...writeRoutes(id, DRAFT_INVOICE),
      [`POST /invoices/${id}/issue`]: () =>
        fail(status >= 500 ? "unavailable" : status === 404 ? "not-found" : "client", status),
      [`POST /invoices/${id}/sync-to-tax`]: () => fail("unavailable"),
    });
    queryClient.setQueryData(queryKeys.invoices(), [DRAFT_INVOICE]);
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = await renderHook(() => useInvoiceWrites(), { wrapper });
    const refreshed = () => invalidateSpy.mock.calls.map(([filters]) => filters?.queryKey);

    expect(await result.current.issue(id)).toBe("refused");
    expect(refreshed()).toEqual(
      expect.arrayContaining([
        queryKeys.invoices(),
        queryKeys.workLogs(),
        queryKeys.invoicingSettings(),
      ]),
    );

    invalidateSpy.mockClear();
    status = 503;
    expect(await result.current.issue(id)).toBe("failed");
    await waitFor(() =>
      expect(refreshed()).toEqual(
        expect.arrayContaining([
          queryKeys.invoices(),
          queryKeys.workLogs(),
          queryKeys.invoicingSettings(),
        ]),
      ),
    );

    invalidateSpy.mockClear();
    expect(await result.current.syncToTax(id)).toBe("failed");
    await waitFor(() =>
      expect(refreshed()).toEqual(
        expect.arrayContaining([queryKeys.invoices(), queryKeys.taxRecords()]),
      ),
    );
  });

  it("sends If-Match from the version the caller names, not the latest cache", async () => {
    const id = DRAFT_INVOICE.id;
    const { api, queryClient, wrapper } = setup(writeRoutes(id, DRAFT_INVOICE));
    queryClient.setQueryData(queryKeys.invoices(), [
      { ...DRAFT_INVOICE, updatedAt: "2026-11-20T09:00:00.000Z" },
    ]);
    const { result } = await renderHook(() => useInvoiceWrites(), { wrapper });

    expect(await result.current.voidInvoice(id, DRAFT_INVOICE.updatedAt)).toBe("saved");
    expect(await result.current.issue(id)).toBe("saved");
    const writes = api.calls.filter((c) => c.method !== "GET");
    expect(writes.map((c) => c.ifMatch)).toEqual([
      `"${DRAFT_INVOICE.updatedAt}"`,
      '"2026-11-20T09:00:00.000Z"',
    ]);
  });
});

/** The work log writes on a phone that keeps changes, holding `saved` already. */
function setupKept(
  routes: Record<string, FakeRoute>,
  saved: ReadonlyArray<QueuedEdit>,
  offline: boolean,
) {
  const api = fakeApi(routes);
  const queryClient = testQueryClient();
  const phone = memoryOutboxDevice(saved);
  const wrapper = ({ children }: { children: ReactNode }) =>
    withApi(
      <OutboxProvider
        device={phone.device}
        api={offline ? null : api.client}
        queryClient={queryClient}
        offline={offline}
      >
        {children}
      </OutboxProvider>,
      api.client,
      queryClient,
    ).ui;
  return { api, queryClient, phone, wrapper };
}

describe("work log writes with changes kept on the phone (11 December 2026)", () => {
  it("online, a change to an entry whose earlier change waits for the person is kept behind it, never sent", async () => {
    const { api, queryClient, phone, wrapper } = setupKept(
      { [`PATCH /work-logs/${ENTRY_1.id}`]: () => ({ entry: ENTRY_1 }) },
      [
        {
          id: "waiting",
          kind: "workLog.update",
          queuedAt: 0,
          target: ENTRY_1.id,
          body: { hoursWorked: 3 },
          base: { hoursWorked: 2 },
          version: ENTRY_1.updatedAt,
          check: { reason: "refused", kind: "client" },
        },
      ],
      false,
    );
    queryClient.setQueryData(queryKeys.workLogs(), [ENTRY_1]);
    const { result } = await renderHook(() => useWorkLogWrites(), { wrapper });
    await waitFor(() => expect(phone.saved()).toHaveLength(1));
    const outcome = await result.current.update(ENTRY_1.id, {
      description: "Design review",
      hoursWorked: 4,
      hourlyRate: 80,
    });
    expect(outcome).toBe("kept");
    expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([]);
    expect(phone.saved().map((edit) => edit.kind)).toEqual(["workLog.update", "workLog.update"]);
  });

  it("offline, a change to an entry read with no version is refused here, never kept to send without If-Match", async () => {
    const { api, queryClient, phone, wrapper } = setupKept({}, [], true);
    const { updatedAt: _version, ...unversioned } = ENTRY_1;
    queryClient.setQueryData(queryKeys.workLogs(), [unversioned]);
    const { result } = await renderHook(() => useWorkLogWrites(), { wrapper });
    const outcome = await result.current.update(ENTRY_1.id, {
      description: "Design review",
      hoursWorked: 4,
      hourlyRate: 80,
    });
    expect(outcome).toBe("refused");
    expect(phone.saved()).toEqual([]);
    expect(api.calls).toEqual([]);
  });
});
