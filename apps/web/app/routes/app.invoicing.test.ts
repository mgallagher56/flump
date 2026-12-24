// @vitest-environment node
import { INVOICE_RESTORE_REFUSALS, WORK_TIMER_COPY } from "@flump/finance-engine/invoicing";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

type FetchOptions = {
  accessToken?: string;
  method?: string;
  body?: object;
  ifMatch?: string;
  items?: (page: unknown) => Array<object>;
};
const backendFetch = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<object>>();
const backendFetchAll = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<Array<object>>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  backendFetchAll: (...a: Parameters<typeof backendFetchAll>) => backendFetchAll(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "tok" }),
  requireAccessToken: ({ accessToken }: { accessToken?: string }) => accessToken,
}));
vi.mock("~/features/invoicing/components/InvoicingWorkspace/InvoicingWorkspace", () => ({
  InvoicingWorkspace: () => null,
}));

import { BackendError } from "~/services/backend-error";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import {
  action,
  actionErrorFromFetcher,
  INVOICING_REFUSAL_MESSAGE,
  loader,
  shouldRevalidate,
  timerSavedFromFetcher,
} from "./app.invoicing";

/** The status and body of an action's `data()` answer. */
function settled(res: unknown) {
  if (typeof res !== "object" || res === null || !("init" in res) || !("data" in res)) {
    throw new Error("expected a data() answer");
  }
  const init = res.init;
  const status =
    typeof init === "object" && init !== null && "status" in init && typeof init.status === "number"
      ? init.status
      : undefined;
  return { status, data: res.data };
}

/** React Router's argument after a fetcher write on this page that answered `actionStatus`. */
function revalidateArgs(actionStatus: number): Parameters<typeof shouldRevalidate>[0] {
  const url = new URL("http://localhost/app/invoicing");
  return {
    currentUrl: url,
    currentParams: {},
    nextUrl: url,
    nextParams: {},
    formMethod: "POST",
    actionStatus,
    defaultShouldRevalidate: false,
  };
}

const settingsFixture = {
  id: "11111111-1111-4111-8111-111111111111",
  defaultHourlyRate: 75,
  businessName: "Studio North Ltd",
  businessAddress: null,
  businessEmail: null,
  vatNumber: "GB123456789",
  invoicePrefix: "INV-",
  nextInvoiceSequence: 2,
  defaultPaymentTermsDays: 30,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-15T10:00:00.000Z",
};

const routeArgs = (request: Request): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});

const loaderArgs = () => routeArgs(new Request("http://localhost/app/invoicing"));

const actionArgs = (intent: string, fields: Record<string, string>) => {
  const body = new FormData();
  body.set("intent", intent);
  for (const [k, v] of Object.entries(fields)) {
    body.set(k, v);
  }
  return routeArgs(new Request("http://localhost/app/invoicing", { method: "POST", body }));
};

describe("app.invoicing route loader and action (E37 S2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  let profile: { employmentType: string | null } = { employmentType: null };
  const workspace = (
    taxRecords: Array<object> = [],
    employmentType: string | null = null,
    workLogs: Array<object> = [],
    invoices: Array<object> = [],
  ) => {
    profile = { employmentType };
    backendFetchAll.mockImplementation(async (endpoint: string) => {
      if (endpoint === "/work-logs") {
        return workLogs;
      }
      if (endpoint === "/invoices") {
        return invoices;
      }
      if (endpoint === "/tax-records") {
        return taxRecords;
      }
      if (endpoint === "/accounts") {
        return [];
      }
      throw new Error(`Unexpected list ${endpoint}`);
    });
  };

  const backendReturnsEmptyLists = () => {
    workspace();
    return backendFetch.mockImplementation(async (endpoint: string) => {
      if (endpoint === "/invoicing/settings") {
        return { settings: settingsFixture };
      }
      if (endpoint === "/user-profile") {
        return profile;
      }
      if (endpoint === "/work-timer") {
        return { timer: null };
      }
      throw new Error(`Unexpected endpoint ${endpoint}`);
    });
  };

  it("loader fetches invoicing settings, work logs, and invoices via backendFetchAll and derives settingsEtag", async () => {
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
    backendReturnsEmptyLists();

    const data = await loader(loaderArgs());
    expect(data).toEqual({
      settings: settingsFixture,
      settingsEtag: '"2026-11-15T10:00:00.000Z"',
      workLogs: [],
      invoices: [],
      timer: null,
      today: "2026-11-25",
      mtdPosition: { kind: "none" },
      invoicesInSelfAssessment: { otherIncomeTaxYears: [], invoiceRecords: [] },
    });
    // Work logs, invoices, and tax records are read; no rental records, so accounts are not read.
    expect(backendFetchAll.mock.calls.map(([endpoint]) => endpoint)).toEqual([
      "/work-logs",
      "/invoices",
      "/tax-records",
    ]);
    const workLogsCall = backendFetchAll.mock.calls.find(([endpoint]) => endpoint === "/work-logs");
    const invoicesCall = backendFetchAll.mock.calls.find(([endpoint]) => endpoint === "/invoices");
    expect(workLogsCall?.[1]?.items?.({ entries: [{ id: "w1" }], nextCursor: null })).toEqual([
      { id: "w1" },
    ]);
    expect(invoicesCall?.[1]?.items?.({ invoices: [{ id: "i1" }], nextCursor: null })).toEqual([
      { id: "i1" },
    ]);
  });

  it("loader still loads with no Making Tax Digital line when the tax records fail", async () => {
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
    backendReturnsEmptyLists();
    backendFetchAll.mockImplementation(async (endpoint: string) => {
      if (endpoint === "/work-logs" || endpoint === "/invoices") {
        return [];
      }
      throw new Error("tax records down");
    });
    const data = await loader(loaderArgs());
    expect(data.mtdPosition).toEqual({ kind: "none" });
    expect(data.invoicesInSelfAssessment).toBeNull();
    expect(data.settings).toEqual(settingsFixture);
  });

  it("loader gives the Making Tax Digital position from the recorded tax records", async () => {
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
    backendReturnsEmptyLists();
    // 2025/26 self-employed income of £31,000 is over £30,000, the threshold for 6 April 2027.
    workspace([
      {
        id: "r1",
        type: "income",
        source: "self-employed",
        category: "self_employed_income",
        name: "Invoices",
        amount: "31000.00",
        frequency: "annual",
        date: "2025-06-01",
        endDate: null,
        notes: null,
      },
    ]);
    const data = await loader(loaderArgs());
    expect(data.mtdPosition).toMatchObject({
      kind: "over",
      check: { threshold: { startDate: "2027-04-06", thresholdGbp: 30_000 } },
    });
  });

  it("loader tells the page which tax years have income no invoice added, even when the profile fails", async () => {
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
    const record = {
      type: "income",
      source: "self-employed",
      category: "self_employed_income",
      name: "Income",
      amount: "1200.00",
      frequency: "one-off",
      date: "2026-06-01",
    };
    backendReturnsEmptyLists().mockImplementation(async (endpoint: string) => {
      if (endpoint === "/invoicing/settings") {
        return { settings: settingsFixture };
      }
      if (endpoint === "/work-timer") {
        return { timer: null };
      }
      throw new Error("profile down");
    });
    workspace(
      [
        { ...record, id: "typed" },
        { ...record, id: "from-invoice", date: "2025-06-01" },
      ],
      null,
      [],
      [{ id: "i1", issueDate: "2025-05-01", taxRecordId: "from-invoice" }],
    );
    const data = await loader(loaderArgs());
    expect(data.mtdPosition).toEqual({ kind: "none" });
    expect(data.invoicesInSelfAssessment).toEqual({
      otherIncomeTaxYears: ["2026/27"],
      invoiceRecords: [{ id: "from-invoice", amount: 1200, date: "2025-06-01" }],
    });
  });

  it("loader reads accounts only when a rental record needs its share", async () => {
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
    backendReturnsEmptyLists();
    workspace([
      {
        id: "r2",
        type: "income",
        source: "rental",
        category: "rental_income",
        name: "Rent",
        amount: 12_000,
        frequency: "annual",
        date: "2025-06-01",
      },
    ]);
    const data = await loader(loaderArgs());
    expect(backendFetchAll.mock.calls.map(([endpoint]) => endpoint)).toEqual([
      "/work-logs",
      "/invoices",
      "/tax-records",
      "/accounts",
    ]);
    // 12,000 is not over 30,000 for 2025/26, and the year is finished, so only the general line.
    expect(data.mtdPosition).toEqual({ kind: "unknown" });
  });

  it("loader gives the general position to a self-employed user with no records", async () => {
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
    backendReturnsEmptyLists();
    workspace([], "self-employed");
    const data = await loader(loaderArgs());
    expect(data.mtdPosition).toEqual({ kind: "unknown" });
  });

  it("loader's today is the Europe/London date, which is a day ahead of UTC late on a BST evening", async () => {
    // 23:30 UTC on 31 March 2027 is 00:30 BST on 1 April 2027 (BST began 28 March 2027), so new
    // work, issue and paid dates default to the London day, not the UTC one.
    vi.setSystemTime(new Date("2027-03-31T23:30:00Z"));
    backendReturnsEmptyLists();

    const data = await loader(loaderArgs());
    expect(data.today).toBe("2027-04-01");
  });

  it("action sends If-Match on conditional PATCH routes (/invoicing/settings, /work-logs/:id, /invoices/:id)", async () => {
    backendFetch.mockResolvedValue({ settings: settingsFixture });

    await action(
      actionArgs("update-settings", {
        payload: JSON.stringify({ defaultHourlyRate: 90, vatNumber: "GB123456789" }),
        version: "2026-11-15T10:00:00.000Z",
      }),
    );
    expect(backendFetch).toHaveBeenCalledWith(
      "/invoicing/settings",
      expect.objectContaining({
        method: "PATCH",
        body: { defaultHourlyRate: 90, vatNumber: "GB123456789" },
        ifMatch: '"2026-11-15T10:00:00.000Z"',
      }),
    );

    const entryId = "22222222-2222-4222-8222-222222222201";
    backendFetch.mockResolvedValue({ entry: { id: entryId } });
    await action(
      actionArgs("update-work-log", {
        id: entryId,
        payload: JSON.stringify({ hoursWorked: 5 }),
        version: "2026-11-18T17:00:00.000Z",
      }),
    );
    expect(backendFetch).toHaveBeenCalledWith(
      `/work-logs/${entryId}`,
      expect.objectContaining({
        method: "PATCH",
        body: { hoursWorked: 5 },
        ifMatch: '"2026-11-18T17:00:00.000Z"',
      }),
    );

    const invoiceId = "33333333-3333-4333-8333-333333333301";
    backendFetch.mockResolvedValue({ invoice: { id: invoiceId } });
    await action(
      actionArgs("update-invoice", {
        id: invoiceId,
        payload: JSON.stringify({ clientName: "Updated Client", vatRatePct: 20 }),
        version: "2026-11-06T09:00:00.000Z",
      }),
    );
    expect(backendFetch).toHaveBeenCalledWith(
      `/invoices/${invoiceId}`,
      expect.objectContaining({
        method: "PATCH",
        body: { clientName: "Updated Client", vatRatePct: 20 },
        ifMatch: '"2026-11-06T09:00:00.000Z"',
      }),
    );

    await action(
      actionArgs("sync-invoice-to-tax", {
        id: invoiceId,
        version: "2026-11-06T09:00:00.000Z",
      }),
    );
    expect(backendFetch).toHaveBeenCalledWith(
      `/invoices/${invoiceId}/sync-to-tax`,
      expect.objectContaining({
        method: "POST",
        body: {},
        ifMatch: '"2026-11-06T09:00:00.000Z"',
      }),
    );
  });

  it("answers 412 with CONFLICT_MESSAGE and 409/400 with INVOICING_REFUSAL_MESSAGE, never server text", async () => {
    const entryId = "22222222-2222-4222-8222-222222222201";
    const invoiceId = "33333333-3333-4333-8333-333333333301";

    backendFetch.mockRejectedValueOnce(
      new BackendError("client", `/work-logs/${entryId}`, 412, { cause: "stale version secret" }),
    );
    const conflictRes = await action(
      actionArgs("update-work-log", {
        id: entryId,
        payload: JSON.stringify({ hoursWorked: 5 }),
        version: "2026-11-18T17:00:00.000Z",
      }),
    ).then(settled);
    expect(conflictRes.status).toBe(412);
    expect(conflictRes.data).toEqual({
      success: false,
      conflict: true,
      error: CONFLICT_MESSAGE,
    });
    expect(JSON.stringify(conflictRes.data)).not.toContain("stale version secret");

    for (const status of [409, 400] as const) {
      backendFetch.mockRejectedValueOnce(
        new BackendError("client", `/invoices/${invoiceId}/issue`, status, {
          cause: "raw backend constraint message",
        }),
      );
      const refusalRes = await action(
        actionArgs("issue-invoice", {
          id: invoiceId,
          version: "2026-11-06T09:00:00.000Z",
        }),
      ).then(settled);
      expect(refusalRes.status).toBe(status);
      expect(refusalRes.data).toEqual({
        success: false,
        error: INVOICING_REFUSAL_MESSAGE,
      });
      expect(JSON.stringify(refusalRes.data)).not.toContain("raw backend constraint message");
    }
  });

  it("restore to draft posts with If-Match and shows only the engine's known refusal lines", async () => {
    const invoiceId = "33333333-3333-4333-8333-333333333301";
    backendFetch.mockResolvedValue({ invoice: { id: invoiceId } });
    await action(
      actionArgs("restore-invoice", { id: invoiceId, version: "2026-11-06T09:00:00.000Z" }),
    );
    expect(backendFetch).toHaveBeenCalledWith(
      `/invoices/${invoiceId}/restore-draft`,
      expect.objectContaining({
        method: "POST",
        body: {},
        ifMatch: '"2026-11-06T09:00:00.000Z"',
      }),
    );

    const refused = (detail: string) => {
      const error = new BackendError("client", `/invoices/${invoiceId}/restore-draft`, 409);
      error.detail = detail;
      backendFetch.mockRejectedValueOnce(error);
      return action(
        actionArgs("restore-invoice", { id: invoiceId, version: "2026-11-06T09:00:00.000Z" }),
      ).then(settled);
    };
    const known = await refused(INVOICE_RESTORE_REFUSALS.entryOnAnotherInvoice);
    expect(known.status).toBe(409);
    expect(known.data).toEqual({
      success: false,
      error: INVOICE_RESTORE_REFUSALS.entryOnAnotherInvoice,
    });
    const unknown = await refused("raw backend constraint message");
    expect(unknown.data).toEqual({ success: false, error: INVOICING_REFUSAL_MESSAGE });
  });

  it("changes a paid date and marks an invoice as not paid, with If-Match", async () => {
    const id = "33333333-3333-4333-8333-333333333301";
    const version = "2026-11-06T09:00:00.000Z";
    backendFetch.mockResolvedValue({ invoice: { id } });
    await action(
      actionArgs("change-invoice-paid-date", {
        id,
        version,
        payload: JSON.stringify({ paidDate: "2026-11-20" }),
      }),
    );
    await action(actionArgs("mark-invoice-unpaid", { id, version }));
    expect(backendFetch.mock.calls.map(([path, options]) => [path, options])).toEqual([
      [
        `/invoices/${id}/change-paid-date`,
        expect.objectContaining({
          method: "POST",
          body: { paidDate: "2026-11-20" },
          ifMatch: `"${version}"`,
        }),
      ],
      [
        `/invoices/${id}/mark-unpaid`,
        expect.objectContaining({ method: "POST", body: {}, ifMatch: `"${version}"` }),
      ],
    ]);
  });

  it("issuing past the free plan's invoices this month answers the Plus prompt, not an error", async () => {
    const invoiceId = "33333333-3333-4333-8333-333333333301";
    const limit = new BackendError("forbidden", `/invoices/${invoiceId}/issue`, 403);
    limit.code = "plan_limit_reached";
    backendFetch.mockRejectedValueOnce(limit);
    const res = await action(
      actionArgs("issue-invoice", { id: invoiceId, version: "2026-11-06T09:00:00.000Z" }),
    ).then(settled);
    expect(res.status).toBe(403);
    expect(res.data).toEqual({ success: false, plusPrompt: "invoices" });
    expect(actionErrorFromFetcher("idle", res.data)).toBeNull();

    // Another 403 is still the generic refusal.
    const other = new BackendError("forbidden", `/invoices/${invoiceId}/issue`, 403);
    other.code = "forbidden";
    backendFetch.mockRejectedValueOnce(other);
    const otherRes = await action(
      actionArgs("issue-invoice", { id: invoiceId, version: "2026-11-06T09:00:00.000Z" }),
    ).then(settled);
    expect(otherRes.data).not.toHaveProperty("plusPrompt");
  });

  it.each([
    [
      "hours above the contract limit",
      "create-work-log",
      { date: "2026-11-18", description: "Work", hoursWorked: 10_001, hourlyRate: 50 },
    ],
    ["a description too long", "update-work-log", { description: "x".repeat(501) }],
    [
      "a bad client email",
      "create-invoice",
      {
        workLogEntryIds: ["22222222-2222-4222-8222-222222222201"],
        clientName: "Acme Ltd",
        clientEmail: "not-an-email",
        issueDate: "2026-11-18",
      },
    ],
    ["payment terms above 365 days", "update-settings", { defaultPaymentTermsDays: 366 }],
    ["a payload that is not JSON", "update-settings", "{not json"],
  ])(
    "answers %s with the refusal line and status 400, sending nothing",
    async (_label, intent, payload) => {
      const res = await action(
        actionArgs(intent, {
          id: "22222222-2222-4222-8222-222222222201",
          payload: typeof payload === "string" ? payload : JSON.stringify(payload),
          version: "2026-11-18T17:00:00.000Z",
        }),
      ).then(settled);
      expect(res.status).toBe(400);
      expect(res.data).toEqual({ success: false, error: INVOICING_REFUSAL_MESSAGE });
      expect(backendFetch).not.toHaveBeenCalled();
    },
  );

  it("shouldRevalidate reloads on 412, 409 and 400", () => {
    expect(shouldRevalidate(revalidateArgs(412))).toBe(true);
    expect(shouldRevalidate(revalidateArgs(409))).toBe(true);
    expect(shouldRevalidate(revalidateArgs(400))).toBe(true);
    expect(shouldRevalidate(revalidateArgs(500))).toBe(false);
  });

  it("actionErrorFromFetcher reads settled failure messages only", () => {
    expect(
      actionErrorFromFetcher("idle", { success: false, error: INVOICING_REFUSAL_MESSAGE }),
    ).toBe(INVOICING_REFUSAL_MESSAGE);
    expect(
      actionErrorFromFetcher("submitting", { success: false, error: INVOICING_REFUSAL_MESSAGE }),
    ).toBeNull();
    expect(actionErrorFromFetcher("idle", { ok: true })).toBeNull();
    expect(actionErrorFromFetcher("idle", undefined)).toBeNull();
  });

  const TIMER_ID = "22222222-2222-4222-8222-2222222222aa";

  it("starts, stops and discards the work timer through the timer routes", async () => {
    const entryId = "22222222-2222-4222-8222-222222222201";
    backendFetch.mockResolvedValueOnce({ timer: { id: "t1" } });
    await action(
      actionArgs("start-work-timer", { payload: JSON.stringify({ workLogEntryId: entryId }) }),
    );
    expect(backendFetch).toHaveBeenLastCalledWith(
      "/work-timer",
      expect.objectContaining({ method: "POST", body: { workLogEntryId: entryId } }),
    );

    backendFetch.mockResolvedValueOnce({
      entry: { description: "Logo design" },
      hoursAdded: 1.25,
      savedAs: "added",
    });
    const stopped = await action(actionArgs("stop-work-timer", { id: TIMER_ID }));
    expect(backendFetch).toHaveBeenLastCalledWith(
      "/work-timer/stop",
      expect.objectContaining({ method: "POST", body: { id: TIMER_ID } }),
    );
    expect(stopped).toEqual({ ok: true, timerSaved: "Saved 1.25 hours to Logo design." });
    expect(timerSavedFromFetcher("idle", stopped)).toBe("Saved 1.25 hours to Logo design.");
    expect(timerSavedFromFetcher("loading", stopped)).toBeNull();
    expect(timerSavedFromFetcher("idle", { ok: true })).toBeNull();

    backendFetch.mockResolvedValueOnce({ id: TIMER_ID });
    await action(actionArgs("discard-work-timer", { id: TIMER_ID }));
    expect(backendFetch).toHaveBeenLastCalledWith(
      `/work-timer/${TIMER_ID}`,
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("a start refused by the payload rule sends nothing", async () => {
    const res = await action(
      actionArgs("start-work-timer", { payload: JSON.stringify({ description: "No rate" }) }),
    ).then(settled);
    expect(res.status).toBe(400);
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("answers a timer changed elsewhere with its own line and a 409 that reloads the page", async () => {
    for (const intent of ["stop-work-timer", "discard-work-timer"]) {
      backendFetch.mockRejectedValueOnce(new BackendError("client", "/work-timer", 404, {}));
      const gone = await action(actionArgs(intent, { id: TIMER_ID })).then(settled);
      expect(gone).toEqual({
        status: 409,
        data: { success: false, error: WORK_TIMER_COPY.alreadyStopped },
      });
    }
    backendFetch.mockRejectedValueOnce(new BackendError("client", "/work-timer", 409, {}));
    const running = await action(
      actionArgs("start-work-timer", {
        payload: JSON.stringify({ description: "Logo", hourlyRate: 36 }),
      }),
    ).then(settled);
    expect(running).toEqual({
      status: 409,
      data: { success: false, error: WORK_TIMER_COPY.alreadyRunning },
    });
    expect(shouldRevalidate(revalidateArgs(409))).toBe(true);
  });
});
