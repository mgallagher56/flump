import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "./fakeApi";
import type { FakeRoute } from "./fakeApi";
import {
  useInvoicesQuery,
  useInvoicingSettingsQuery,
  useWorkLogsQuery,
  useWorkLogWrites,
} from "./invoicing";
import { CACHED_READS } from "./offlineCache";
import { queryKeys } from "./queryKeys";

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
    withApi(<>{children}</>, api.client, queryClient).ui;
  return { api, queryClient, wrapper };
}

describe("invoicing data door", () => {
  it("never joins the sealed offline cache (CACHED_READS)", () => {
    const cachedKeys = Object.values(CACHED_READS).map((entry) => JSON.stringify(entry.key));
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.invoicingSettings()));
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.workLogs()));
    expect(cachedKeys).not.toContain(JSON.stringify(queryKeys.invoices()));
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
