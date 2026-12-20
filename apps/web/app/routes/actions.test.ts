import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; actions need the real `data` and `redirect`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const getAuthSession = vi.fn();
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: (...a: Array<unknown>) => getAuthSession(...a),
  authHeader: ({ accessToken }: { accessToken?: string }) => ({
    Authorization: `Bearer ${accessToken}`,
  }),
  requireAccessToken: ({ accessToken }: { accessToken?: string }) => accessToken,
}));

// The rollout flags as the server reads them (`services/root-features.server.ts`, tested there).
const loadRootFeatures =
  vi.fn<(accessToken: string, signal?: AbortSignal) => Promise<ReadonlyArray<string> | null>>();
vi.mock("~/services/root-features.server", () => ({
  loadRootFeatures: (accessToken: string, signal?: AbortSignal) =>
    loadRootFeatures(accessToken, signal),
}));

import { RouterContextProvider } from "react-router";
import { apiConfig } from "~/config.server";
import {
  accountFixture,
  contractFetch,
  jsonResponse,
  taxRecordFixture,
} from "~/test/fixtures/contractResponses";
import { action as accountsAction, MORTGAGE_NOT_LINKED_NOTICE } from "./app.accounts._index";
import { action as debtAction } from "./app.debt";
import { action as onboardingAction } from "./app.onboarding";
import { action as pensionAction } from "./app.pension";
import { action as savingsAction } from "./app.savings";
import { action as taxAction } from "./app.self-assessment";

type Action = (args: any) => Promise<any>;

interface Case {
  route: string;
  action: Action;
  intent: string;
  fields: Record<string, string>;
  params?: Record<string, string>;
  method: string;
  path: string;
  body?: unknown;
}

const cases: Array<Case> = [
  {
    route: "debt",
    action: debtAction,
    intent: "createDebt",
    fields: {
      name: "Barclaycard",
      type: "Credit Card",
      balance: "1200",
      interestRate: "",
      monthlyContribution: "30",
    },
    method: "POST",
    path: "/accounts",
    body: {
      name: "Barclaycard",
      type: "Credit Card",
      balance: -1200,
      interestRate: null,
      monthlyContribution: 30,
    },
  },
  {
    route: "debt",
    action: debtAction,
    intent: "createDebt",
    fields: {
      name: "Balance transfer card",
      type: "Credit Card",
      balance: "0",
      interestRate: "0",
      monthlyContribution: "",
      creditLimit: "5000",
      promoZeroPercentUntil: "2027-06-30",
    },
    method: "POST",
    path: "/accounts",
    body: {
      name: "Balance transfer card",
      type: "Credit Card",
      balance: 0,
      interestRate: 0,
      monthlyContribution: null,
      creditLimit: 5000,
      promoZeroPercentUntil: "2027-06-30",
    },
  },
  {
    route: "debt",
    action: debtAction,
    intent: "updateDebt",
    fields: { accountId: "d1", name: "Card", balance: "-900", interestRate: "0" },
    method: "PATCH",
    path: "/accounts/d1",
    body: { name: "Card", balance: -900, interestRate: 0 },
  },
  {
    // A joint car loan from the Debt page, saved with its loan kind (slice 4).
    route: "debt",
    action: debtAction,
    intent: "createDebt",
    fields: {
      name: "Car",
      type: "Loan",
      balance: "8000",
      interestRate: "",
      monthlyContribution: "",
      accountSubtype: "car_finance",
      ownership: "joint",
      sharePercent: "50",
    },
    method: "POST",
    path: "/accounts",
    body: {
      name: "Car",
      type: "Loan",
      balance: -8000,
      interestRate: null,
      monthlyContribution: null,
      accountSubtype: "car_finance",
      ownership: "joint",
      sharePercent: 50,
    },
  },
  {
    route: "debt",
    action: debtAction,
    intent: "updateDebt",
    fields: { accountId: "d1", balance: "850", ownership: "sole" },
    method: "PATCH",
    path: "/accounts/d1",
    body: { balance: -850, ownership: "sole", sharePercent: null },
  },
  {
    // A loan kind cleared back to "Not set" on an edit is sent as null, not dropped.
    route: "debt",
    action: debtAction,
    intent: "updateDebt",
    fields: { accountId: "d1", accountSubtype: "" },
    method: "PATCH",
    path: "/accounts/d1",
    body: { accountSubtype: null },
  },
  {
    // A loan kind changed on an edit is sent as the new kind.
    route: "debt",
    action: debtAction,
    intent: "updateDebt",
    fields: { accountId: "d1", accountSubtype: "car_finance" },
    method: "PATCH",
    path: "/accounts/d1",
    body: { accountSubtype: "car_finance" },
  },
  {
    route: "debt",
    action: debtAction,
    intent: "deleteDebt",
    fields: { accountId: "d1" },
    method: "DELETE",
    path: "/accounts/d1",
  },
  {
    route: "accounts",
    action: accountsAction,
    intent: "create",
    fields: { name: "ISA", type: "Saving", balance: "100.5" },
    method: "POST",
    path: "/accounts",
    body: { name: "ISA", type: "Saving", balance: 100.5 },
  },
  {
    route: "accounts",
    action: accountsAction,
    intent: "update",
    fields: { accountId: "a1", name: "ISA", type: "Saving" },
    method: "PATCH",
    path: "/accounts/a1",
    body: { name: "ISA", type: "Saving" },
  },
  {
    route: "accounts",
    action: accountsAction,
    intent: "delete",
    fields: { accountId: "a1" },
    method: "DELETE",
    path: "/accounts/a1",
  },
  {
    route: "accounts",
    action: accountsAction,
    intent: "syncConnection",
    fields: { connectionId: "c1" },
    method: "POST",
    path: "/bank-connections/c1/refresh",
  },
  {
    route: "accounts",
    action: accountsAction,
    intent: "disconnectConnection",
    fields: { connectionId: "c1" },
    method: "DELETE",
    path: "/bank-connections/c1",
  },
  {
    route: "accounts",
    action: accountsAction,
    intent: "connectBank",
    fields: { institutionId: "inst", token: "bank-token", authType: "token" },
    method: "POST",
    path: "/bank-connections",
    body: { institutionId: "inst", token: "bank-token" },
  },
  {
    route: "pension",
    action: pensionAction,
    intent: "createPensionAccount",
    fields: { name: "Work", balance: "1000", interestRate: "4", monthlyContribution: "50" },
    method: "POST",
    path: "/accounts",
    body: {
      name: "Work",
      type: "Pension",
      balance: 1000,
      interestRate: 4,
      monthlyContribution: 50,
      isCurrent: true,
    },
  },
  {
    route: "pension",
    action: pensionAction,
    intent: "updatePensionAccount",
    fields: { accountId: "p1", name: "Work", balance: "2000", isCurrent: "false" },
    method: "PATCH",
    path: "/accounts/p1",
    body: { name: "Work", balance: 2000, isCurrent: false, monthlyContribution: null },
  },
  {
    route: "pension",
    action: pensionAction,
    intent: "deletePensionAccount",
    fields: { accountId: "p1" },
    method: "DELETE",
    path: "/accounts/p1",
  },
  {
    route: "savings",
    action: savingsAction,
    intent: "createSavingsAccount",
    fields: { name: "Rainy day", balance: "250", interestRate: "3.5" },
    method: "POST",
    path: "/accounts",
    body: {
      name: "Rainy day",
      type: "Saving",
      balance: 250,
      interestRate: 3.5,
      monthlyContribution: null,
    },
  },
  {
    route: "savings",
    action: savingsAction,
    intent: "updateSavingsAccount",
    fields: { accountId: "s1", name: "Rainy day", interestRate: "2" },
    method: "PATCH",
    path: "/accounts/s1",
    body: { name: "Rainy day", interestRate: 2 },
  },
  {
    // A saved joint account saved as an ISA: the dialog sends sole, and no share (the backend
    // clears the share of a sole account).
    route: "savings",
    action: savingsAction,
    intent: "updateSavingsAccount",
    fields: {
      accountId: "s1",
      name: "Joint saver",
      type: "Saving",
      accountSubtype: "cash_isa",
      ownership: "sole",
    },
    method: "PATCH",
    path: "/accounts/s1",
    body: { name: "Joint saver", type: "Saving", accountSubtype: "cash_isa", ownership: "sole" },
  },
  {
    // A saver made joint from the Savings page (SD-8).
    route: "savings",
    action: savingsAction,
    intent: "updateSavingsAccount",
    fields: { accountId: "s1", ownership: "joint", sharePercent: "40" },
    method: "PATCH",
    path: "/accounts/s1",
    body: { ownership: "joint", sharePercent: 40 },
  },
  {
    route: "savings",
    action: savingsAction,
    intent: "createSavingsAccount",
    fields: { name: "Our pot", balance: "100", ownership: "joint", sharePercent: "50" },
    method: "POST",
    path: "/accounts",
    body: {
      name: "Our pot",
      type: "Saving",
      balance: 100,
      interestRate: null,
      monthlyContribution: null,
      ownership: "joint",
      sharePercent: 50,
    },
  },
  {
    route: "savings",
    action: savingsAction,
    intent: "deleteAccount",
    fields: { accountId: "s1" },
    method: "DELETE",
    path: "/accounts/s1",
  },
  {
    route: "tax",
    action: taxAction,
    intent: "update-profile",
    // The share comes from Accounts (owner decision 6): a share field, if posted, is never sent.
    fields: { annualSalary: "50000.5", propertyOwnershipShare: "40" },
    method: "PATCH",
    path: "/user-profile",
    body: { annualSalary: 50_000.5 },
  },
  {
    route: "tax",
    action: taxAction,
    intent: "create-transaction",
    fields: {
      name: "Rent",
      source: "Tenant",
      type: "income",
      category: "rental",
      amount: "900.25",
      date: "2024-05-01",
      frequency: "monthly",
    },
    method: "POST",
    path: "/tax-records",
    body: {
      name: "Rent",
      source: "Tenant",
      type: "income",
      category: "rental",
      amount: 900.25,
      date: "2024-05-01",
      frequency: "monthly",
      endDate: null,
      notes: null,
    },
  },
  {
    route: "tax",
    action: taxAction,
    intent: "create-transaction",
    // A record linked to the account it describes (slice 7).
    fields: {
      name: "Flat 2 mortgage interest (estimate)",
      source: "rental",
      type: "expense",
      category: "mortgage_interest",
      amount: "6750",
      date: "2026-04-06",
      frequency: "annual",
      accountId: "m1",
    },
    method: "POST",
    path: "/tax-records",
    body: {
      name: "Flat 2 mortgage interest (estimate)",
      source: "rental",
      type: "expense",
      category: "mortgage_interest",
      amount: 6750,
      date: "2026-04-06",
      frequency: "annual",
      endDate: null,
      notes: null,
      accountId: "m1",
    },
  },
  {
    route: "tax",
    action: taxAction,
    intent: "update-rate-periods",
    // A buy-to-let mortgage's rate dates: the whole list, as the dialog sent it.
    fields: {
      accountId: "m1",
      ratePeriods: JSON.stringify([{ startDate: "2026-04-06", endDate: "2026-09-30", ratePct: 2 }]),
    },
    method: "PATCH",
    path: "/accounts/m1",
    body: { ratePeriods: [{ startDate: "2026-04-06", endDate: "2026-09-30", ratePct: 2 }] },
  },
  {
    route: "tax",
    action: taxAction,
    intent: "update-transaction",
    // An empty link clears it: null, never the empty text.
    fields: { id: "t1", name: "Rent", amount: "10", accountId: "" },
    method: "PATCH",
    path: "/tax-records/t1",
    body: {
      name: "Rent",
      source: null,
      type: null,
      category: null,
      amount: 10,
      date: null,
      frequency: null,
      endDate: null,
      notes: null,
      accountId: null,
    },
  },
  {
    route: "tax",
    action: taxAction,
    intent: "update-transaction",
    fields: { id: "t1", name: "Rent", amount: "10", notes: "note" },
    method: "PATCH",
    path: "/tax-records/t1",
    body: {
      name: "Rent",
      source: null,
      type: null,
      category: null,
      amount: 10,
      date: null,
      frequency: null,
      endDate: null,
      notes: "note",
    },
  },
  {
    route: "tax",
    action: taxAction,
    intent: "delete-transaction",
    fields: { id: "t1" },
    method: "DELETE",
    path: "/tax-records/t1",
  },
  {
    route: "tax",
    action: taxAction,
    intent: "delete-tax-year",
    fields: { recordIds: JSON.stringify(["t1"]) },
    method: "DELETE",
    path: "/tax-records/t1",
  },
  {
    route: "tax",
    action: taxAction,
    intent: "bulk-create-transactions",
    fields: {
      records: JSON.stringify([{ name: "x" }]),
      capPreviousRecordIds: JSON.stringify(["old"]),
    },
    method: "POST",
    path: "/tax-records/bulk",
    body: { records: [{ name: "x" }], capPreviousRecordIds: ["old"] },
  },
];

const makeArgs = (c: Case): any => {
  // URL-encoded, as `fetcher.submit` sends an object. The test environment's multipart FormData
  // drops an empty field, and an empty field is how a form clears a value.
  const form = new URLSearchParams();
  form.set("intent", c.intent);
  for (const [k, v] of Object.entries(c.fields)) {
    form.set(k, v);
  }
  return {
    request: new Request("http://localhost/app", { method: "POST", body: form }),
    params: c.params ?? {},
    context: {},
  };
};

/** `body` when given; otherwise a contract-valid body for the route (2xx) or `{}` (errors). */
const respond = (status: number, body?: unknown) =>
  vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (body !== undefined) {
      return jsonResponse(body, status);
    }
    if (status < 300) {
      return contractFetch(status)(input, init);
    }
    return new Response("{}", { status });
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getAuthSession.mockResolvedValue({ user: { id: "u1" }, accessToken: "tok" });
  loadRootFeatures.mockResolvedValue(["selfAssessment", "driveReceipts"]);
});

describe.each(cases)("$route action, intent $intent", (c) => {
  it("calls the backend with the expected method, URL, auth and body", async () => {
    const fetchMock = respond(200);
    globalThis.fetch = fetchMock;
    const res: any = await c.action(makeArgs(c));
    expect(res.data).toMatchObject({ success: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${apiConfig.apiBaseUrl}/v1${c.path}`);
    expect(init.method).toBe(c.method);
    expect(init.headers.Authorization).toBe("Bearer tok");
    if (c.body === undefined) {
      expect(init.body).toBeUndefined();
    } else {
      expect(JSON.parse(init.body)).toEqual(c.body);
    }
  });

  it("returns success:false with the backend status for a 503 and never retries", async () => {
    const fetchMock = respond(503, { message: "secret backend text" });
    globalThis.fetch = fetchMock;
    const res: any = await c.action(makeArgs(c));
    expect(res.init.status).toBe(503);
    expect(res.data.success).toBe(false);
    expect(JSON.stringify(res.data)).not.toMatch(/secret|tok|localhost|http/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("lets an auth redirect Response pass through", async () => {
    const redirectResponse = new Response(null, { status: 302, headers: { Location: "/login" } });
    getAuthSession.mockRejectedValue(redirectResponse);
    globalThis.fetch = respond(200);
    await expect(c.action(makeArgs(c))).rejects.toBe(redirectResponse);
  });
});

const bulkArgs = (records: Array<unknown>, cap: Array<unknown>) =>
  makeArgs({
    route: "tax",
    action: taxAction,
    intent: "bulk-create-transactions",
    fields: { records: JSON.stringify(records), capPreviousRecordIds: JSON.stringify(cap) },
    method: "POST",
    path: "/tax-records/bulk",
  });

describe("tax action, bulk-create-transactions chunking", () => {
  it("sends exactly 500 records and 500 cap ids as a single request", async () => {
    const fetchMock = respond(200, []);
    globalThis.fetch = fetchMock;
    const records = Array.from({ length: 500 }, (_, i) => ({ name: `r${i}` }));
    const cap = Array.from({ length: 500 }, (_, i) => ({ id: `id${i}`, endDate: "2025-03-31" }));
    await taxAction(bulkArgs(records, cap));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      records,
      capPreviousRecordIds: cap,
    });
  });

  it("creates every record chunk before any cap chunk, each at most 500", async () => {
    const fetchMock = respond(200, []);
    globalThis.fetch = fetchMock;
    const records = Array.from({ length: 1100 }, (_, i) => ({ name: `r${i}` }));
    const cap = Array.from({ length: 501 }, (_, i) => ({ id: `id${i}`, endDate: "2025-03-31" }));
    const res: any = await taxAction(bulkArgs(records, cap));
    expect(res.data).toMatchObject({ success: true });
    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(bodies).toHaveLength(5);
    for (const b of bodies) {
      expect(b.records.length).toBeLessThanOrEqual(500);
      expect(b.capPreviousRecordIds.length).toBeLessThanOrEqual(500);
    }
    expect(bodies.slice(0, 3).every((b) => b.capPreviousRecordIds.length === 0)).toBe(true);
    expect(bodies.slice(3).every((b) => b.records.length === 0)).toBe(true);
    expect(bodies.flatMap((b) => b.records)).toEqual(records);
    expect(bodies.flatMap((b) => b.capPreviousRecordIds)).toEqual(cap);
  });

  it("reports a partial copy and never sends caps when a later chunk fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("[]", { status: 200 }))
      .mockResolvedValue(new Response("{}", { status: 503 }));
    globalThis.fetch = fetchMock;
    const records = Array.from({ length: 600 }, (_, i) => ({ name: `r${i}` }));
    const cap = [{ id: "old", endDate: "2025-03-31" }];
    const res: any = await taxAction(bulkArgs(records, cap));
    expect(res.init.status).toBe(503);
    expect(res.data.success).toBe(false);
    expect(res.data.error).toMatch(/We copied 500 of 600 records/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("stops at the first failing chunk", async () => {
    const fetchMock = respond(503);
    globalThis.fetch = fetchMock;
    const records = Array.from({ length: 600 }, (_, i) => ({ name: `r${i}` }));
    const res: any = await taxAction(bulkArgs(records, []));
    expect(res.init.status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

/** Posts a form to the accounts action. */
const postToAccounts = (form: FormData) => {
  const request = new Request("http://localhost/app", { method: "POST", body: form });
  return accountsAction({
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  });
};

describe("accounts action, connectBank", () => {
  it("returns a not-available error for OAuth even when the backend call fails", async () => {
    globalThis.fetch = respond(503);
    const form = new FormData();
    form.set("intent", "connectBank");
    form.set("institutionId", "inst");
    form.set("authType", "oauth");
    const res: any = await accountsAction({
      request: new Request("http://localhost/app", { method: "POST", body: form }),
      params: {},
      context: {},
    } as any);
    // The failed backend call is tolerated; bank OAuth is cut so there is no redirect to offer.
    expect(res.data).toEqual({
      success: false,
      error: "Connecting a bank is not available at the moment.",
    });
    expect(res.init?.status).toBe(501);
  });

  it.each([
    ["connectBank", { institutionId: "inst", authType: "oauth" }],
    ["connectBank", { institutionId: "inst", token: "bank-token", authType: "token" }],
    ["syncConnection", { connectionId: "c1" }],
  ])(
    "%s refused for Flump Plus answers the bank prompt, not an error (%#)",
    async (intent, fields) => {
      globalThis.fetch = respond(403, {
        code: "plus_required",
        message: "Flump Plus is needed for this feature.",
        requestId: "r1",
      });
      const form = new FormData();
      form.set("intent", intent);
      for (const [key, value] of Object.entries(fields)) {
        form.set(key, value);
      }
      const res = await postToAccounts(form);
      expect(res.data).toEqual({ success: false, plusPrompt: "bankSync" });
      expect(res.init?.status).toBe(403);
    },
  );

  it("an OAuth connect refused for another 403 keeps its not-available answer", async () => {
    globalThis.fetch = respond(403, { code: "forbidden", message: "No.", requestId: "r1" });
    const form = new FormData();
    form.set("intent", "connectBank");
    form.set("institutionId", "inst");
    form.set("authType", "oauth");
    const res = await postToAccounts(form);
    expect(res.init?.status).toBe(501);
    expect(res.data).not.toHaveProperty("plusPrompt");
  });

  it("returns the backend redirect URL for OAuth", async () => {
    globalThis.fetch = respond(200, {
      success: true,
      oauth: true,
      redirectUrl: "https://bank.example/auth",
    });
    const form = new FormData();
    form.set("intent", "connectBank");
    form.set("institutionId", "inst");
    form.set("authType", "oauth");
    const res: any = await accountsAction({
      request: new Request("http://localhost/app", { method: "POST", body: form }),
      params: {},
      context: {},
    } as any);
    expect(res.data).toEqual({
      success: true,
      oauth: true,
      redirectUrl: "https://bank.example/auth",
    });
  });
});

const headersOf = (call: Array<unknown> | undefined) =>
  (call?.[1] as RequestInit | undefined)?.headers as Record<string, string>;

const bodyOf = (call: Array<unknown> | undefined) =>
  JSON.parse(String((call?.[1] as RequestInit | undefined)?.body));

const paths = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.map(([input]) => new URL(String(input)).pathname.replace(/^\/v1/, ""));

const calls = (fetchMock: ReturnType<typeof vi.fn>, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => ((init as RequestInit)?.method ?? "GET") === method);

describe("accounts action, a mortgage and the property it is on", () => {
  const REQUEST_ID = "4c1f6a2e-0d3b-4e8a-9b7c-2f5e1d0a9c33";
  const MORTGAGE_ID = "00000000-0000-4000-8000-0000000000aa";
  const create = (fields: Record<string, string>) => {
    const form = new FormData();
    form.set("intent", "create");
    form.set("requestId", REQUEST_ID);
    for (const [k, v] of Object.entries(fields)) {
      form.set(k, v);
    }
    return accountsAction({
      request: new Request("http://localhost/app", { method: "POST", body: form }),
      params: {},
      context: {},
    } as any);
  };
  const createMortgage = (fields: Record<string, string>) =>
    create({ name: "Nationwide mortgage", type: "Mortgage", balance: "-200000", ...fields });

  /**
   * A small backend: POST /accounts saves a row, POST /accounts/mortgage-with-property saves the
   * pair, PATCH /accounts/:id answers with the row. `fail` turns a request into a 503.
   */
  const fakeBackend = (fail?: (req: { method: string; path: string }) => boolean) => {
    let next = 1;
    const fetchMock = vi
      .fn()
      .mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        const path = new URL(String(input)).pathname;
        const body = init?.body ? JSON.parse(String(init.body)) : null;
        if (fail?.({ method, path })) {
          return jsonResponse({ message: "Unavailable" }, 503);
        }
        const row = (fields: Record<string, unknown>) => ({
          ...accountFixture,
          ...fields,
          id: `00000000-0000-4000-8000-00000000000${next++}`,
          ownership: fields.ownership ?? "sole",
          sharePercent: fields.sharePercent ?? null,
        });
        if (method === "POST" && path.endsWith("/accounts/mortgage-with-property")) {
          const mortgage = row({ ...body.mortgage, type: "Mortgage" });
          const property = row({ ...body.property, type: "Property" });
          return jsonResponse(
            { mortgage: { ...mortgage, linkedAccountId: property.id }, property },
            201,
          );
        }
        if (method === "POST" && path.endsWith("/accounts")) {
          return jsonResponse(row(body), 201);
        }
        if (method === "PATCH") {
          return jsonResponse({ ...accountFixture, ...body }, 200);
        }
        return contractFetch()(input, init);
      });
    return fetchMock;
  };

  it("adds the mortgage and its home in one call, linked, keyed from the dialog's request id", async () => {
    const fetchMock = fakeBackend();
    globalThis.fetch = fetchMock;
    const res: any = await createMortgage({
      homeValue: "325000",
      ownership: "joint",
      sharePercent: "40",
    });
    expect(res.data).toEqual({ success: true });
    expect(paths(fetchMock)).toEqual(["/accounts/mortgage-with-property"]);
    const posted = calls(fetchMock, "POST")[0];
    // The property takes the mortgage's ownership and share on the backend (decision 14 B), so
    // only its value is sent; the strict contract keeps form-only fields out.
    expect(bodyOf(posted)).toEqual({
      mortgage: {
        name: "Nationwide mortgage",
        balance: -200_000,
        ownership: "joint",
        sharePercent: 40,
      },
      property: { balance: 325_000 },
    });
    expect(headersOf(posted)["Idempotency-Key"]).toBe(`${REQUEST_ID}:mortgage`);
  });

  it("adds a buy-to-let mortgage with its rental the same way (the backend picks the kind)", async () => {
    const fetchMock = fakeBackend();
    globalThis.fetch = fetchMock;
    await createMortgage({
      homeValue: "250000",
      accountSubtype: "btl_mortgage",
      ownership: "sole",
    });
    expect(paths(fetchMock)).toEqual(["/accounts/mortgage-with-property"]);
    expect(bodyOf(calls(fetchMock, "POST")[0])).toMatchObject({
      mortgage: { accountSubtype: "btl_mortgage" },
      property: { balance: 250_000 },
    });
  });

  it("links to a saved property with a plain add and sends no property value", async () => {
    const fetchMock = fakeBackend();
    globalThis.fetch = fetchMock;
    await createMortgage({
      homeValue: "325000",
      linkedAccountId: "11111111-2222-4333-8444-555555555555",
    });
    expect(paths(fetchMock)).toEqual(["/accounts"]);
    expect(bodyOf(calls(fetchMock, "POST")[0])).toMatchObject({
      type: "Mortgage",
      linkedAccountId: "11111111-2222-4333-8444-555555555555",
    });
  });

  it("adds only the mortgage without a value", async () => {
    const fetchMock = fakeBackend();
    globalThis.fetch = fetchMock;
    await createMortgage({});
    expect(paths(fetchMock)).toEqual(["/accounts"]);
    expect(headersOf(calls(fetchMock, "POST")[0])["Idempotency-Key"]).toBe(
      `${REQUEST_ID}:mortgage`,
    );
  });

  it("returns the error when the pair cannot be saved, with nothing else written", async () => {
    const fetchMock = fakeBackend(({ path }) => path.endsWith("/mortgage-with-property"));
    globalThis.fetch = fetchMock;
    const res: any = await createMortgage({ homeValue: "325000" });
    expect(res.data.success).toBe(false);
    expect(res.init.status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("links the mortgage to a property added for it, at the mortgage's version", async () => {
    const fetchMock = fakeBackend();
    globalThis.fetch = fetchMock;
    const res: any = await create({
      name: "Home (your estimate)",
      type: "Property",
      accountSubtype: "home",
      balance: "300000",
      linkMortgageId: MORTGAGE_ID,
      linkMortgageVersion: "2026-01-05T10:00:00.000Z",
    });
    expect(res.data).toEqual({ success: true });
    expect(paths(fetchMock)).toEqual(["/accounts", `/accounts/${MORTGAGE_ID}`]);
    const posted = bodyOf(calls(fetchMock, "POST")[0]);
    expect(posted).not.toHaveProperty("linkMortgageId");
    const patch = calls(fetchMock, "PATCH")[0];
    expect(bodyOf(patch)).toEqual({ linkedAccountId: "00000000-0000-4000-8000-000000000001" });
    expect(headersOf(patch)["If-Match"]).toBe('"2026-01-05T10:00:00.000Z"');
  });

  it("keeps the property and says so when the link fails", async () => {
    const fetchMock = fakeBackend(({ method }) => method === "PATCH");
    globalThis.fetch = fetchMock;
    const res: any = await create({
      name: "Home (your estimate)",
      type: "Property",
      balance: "300000",
      linkMortgageId: MORTGAGE_ID,
    });
    expect(res.data).toEqual({ success: true, notice: MORTGAGE_NOT_LINKED_NOTICE });
    expect(calls(fetchMock, "DELETE")).toHaveLength(0);
  });
});

describe("onboarding action", () => {
  const args = (): any => {
    const form = new FormData();
    form.set("enabledPages", JSON.stringify(["accounts", "budget"]));
    return {
      request: new Request("http://localhost/app/onboarding", { method: "POST", body: form }),
      params: {},
      context: {},
    };
  };

  it("PATCHes the profile and redirects home on success", async () => {
    const fetchMock = respond(200);
    globalThis.fetch = fetchMock;
    const res: any = await onboardingAction(args());
    expect(res).toBeInstanceOf(Response);
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${apiConfig.apiBaseUrl}/v1/user-profile`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({
      enabledPages: ["accounts", "budget"],
      // Accounts has no Home section card (owner, 12 Dec 2026).
      dashboardWidgets: ["budget"],
      onboardingCompleted: true,
    });
  });

  it("returns the error instead of redirecting when the PATCH fails, so it cannot loop", async () => {
    const fetchMock = respond(500);
    globalThis.fetch = fetchMock;
    const res: any = await onboardingAction(args());
    expect(res).not.toBeInstanceOf(Response);
    expect(res.data.success).toBe(false);
    expect(res.init.status).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns success:false with status 503 for a 503", async () => {
    globalThis.fetch = respond(503);
    const res: any = await onboardingAction(args());
    expect(res.init.status).toBe(503);
  });
});

/** Posts a tax form as multipart, as the record dialog does when it carries a receipt file. */
const postMultipart = (fields: Record<string, string>, file?: File) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.set(k, v);
  }
  if (file) {
    form.set("receiptFile", file, file.name);
  }
  return {
    request: new Request("http://localhost/app", { method: "POST", body: form }),
    url: new URL("http://localhost/app"),
    pattern: "/app",
    params: {},
    context: new RouterContextProvider(),
  };
};

const PDF = () => new File(["%PDF-1.4 receipt"], "boiler repair.pdf", { type: "application/pdf" });

/** A typed `fetch` mock answering with contract bodies, so its calls can be read back. */
const backendMock = () =>
  vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(contractFetch(200));

/** The calls the action made: method, path, headers and body. */
const callsOf = (fetchMock: ReturnType<typeof backendMock>) =>
  fetchMock.mock.calls.map(([input, init]) => ({
    method: init?.method,
    path: new URL(String(input)).pathname,
    headers: new Headers(init?.headers),
    body: init?.body,
  }));

describe("tax action, receipts (raw bytes to the receipt route)", () => {
  it("keeps the stored receipt when the form has no file: no receiptData, no upload", async () => {
    const fetchMock = backendMock();
    globalThis.fetch = fetchMock;
    await taxAction(postMultipart({ intent: "update-transaction", id: "t1", name: "Rent" }));
    const calls = callsOf(fetchMock);
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["PATCH /v1/tax-records/t1"]);
    expect(JSON.parse(String(calls[0]?.body))).not.toHaveProperty("receiptData");
  });

  it("sends null receiptData only when the clear flag is set", async () => {
    const fetchMock = backendMock();
    globalThis.fetch = fetchMock;
    await taxAction(postMultipart({ intent: "update-transaction", id: "t1", receiptClear: "1" }));
    expect(JSON.parse(String(callsOf(fetchMock)[0]?.body)).receiptData).toBeNull();
  });

  it("creates the record, then PUTs the file's bytes with its type and encoded name", async () => {
    const fetchMock = backendMock();
    globalThis.fetch = fetchMock;
    const res = await taxAction(
      postMultipart(
        { intent: "create-transaction", name: "Boiler", amount: "380", date: "2026-05-01" },
        PDF(),
      ),
    );
    expect(res.data).toEqual({ success: true });
    const [create, upload] = callsOf(fetchMock);
    expect(`${create?.method} ${create?.path}`).toBe("POST /v1/tax-records");
    expect(JSON.parse(String(create?.body))).not.toHaveProperty("receiptData");
    // The receipt goes to the id the create answered with (the contract fixture's).
    expect(`${upload?.method} ${upload?.path}`).toBe(
      `PUT /v1/tax-records/${taxRecordFixture.id}/receipt`,
    );
    expect(upload?.headers.get("Content-Type")).toBe("application/pdf");
    expect(upload?.headers.get("X-Receipt-Filename")).toBe("boiler%20repair.pdf");
    expect(upload?.headers.get("If-Match")).toBe(`"${taxRecordFixture.updatedAt}"`);
    expect(await new Response(upload?.body).text()).toBe("%PDF-1.4 receipt");
  });

  it("on update, PATCHes the fields without clearing, then uploads the new file", async () => {
    const fetchMock = backendMock();
    globalThis.fetch = fetchMock;
    await taxAction(
      postMultipart({ intent: "update-transaction", id: "t1", receiptClear: "1" }, PDF()),
    );
    const [patch, upload] = callsOf(fetchMock);
    // A new file replaces the stored one; the clear flag beside it never deletes it first.
    expect(JSON.parse(String(patch?.body))).not.toHaveProperty("receiptData");
    // To the record the PATCH answered with, at the version it answered with.
    expect(`${upload?.method} ${upload?.path}`).toBe(
      `PUT /v1/tax-records/${taxRecordFixture.id}/receipt`,
    );
    expect(upload?.headers.get("If-Match")).toBe(`"${taxRecordFixture.updatedAt}"`);
  });

  it.each([
    [
      413,
      "receipt_too_large",
      "We saved the record but not the receipt, because the file is too large. Try a smaller file.",
    ],
    [
      413,
      "payload_too_large",
      "We saved the record but not the receipt, because the file is too large. Try a smaller file.",
    ],
    [
      409,
      "receipt_allowance_full",
      "We saved the record but not the receipt, because this file would take you past your receipt space. Remove a receipt you no longer need, then try again.",
    ],
    [
      415,
      "unsupported_media_type",
      "We saved the record but not the receipt, because we could not read the file. Try a PNG, JPEG, WebP or PDF file.",
    ],
    [
      500,
      "internal_error",
      "We saved the record but not the receipt. Edit the record to add the receipt again.",
    ],
  ])(
    "a %i %s upload says the record saved, with its id, and why the receipt did not",
    async (status, code, receiptError) => {
      const fetchMock = vi.fn();
      globalThis.fetch = fetchMock;
      for (const intent of ["update-transaction", "create-transaction"]) {
        fetchMock
          .mockImplementationOnce(contractFetch(intent === "create-transaction" ? 201 : 200))
          .mockImplementationOnce(async () =>
            jsonResponse({ statusCode: status, code, message: "server text" }, status),
          );
        const res = await taxAction(postMultipart({ intent, id: "t1", name: "Rent" }, PDF()));
        // The record saved: a success the editor closes on, with the receipt's failure beside it.
        expect(res.data).toEqual({ success: true, savedId: taxRecordFixture.id, receiptError });
        expect(res.init?.status ?? 200).toBe(200);
      }
    },
  );
});

/** A Drive file id of the shape Google gives (33 id characters), built at run time. */
const DRIVE_ID = ["1AbC", "dEfG", "hIjK", "lMnO", "pQrS", "tUvW", "xYz0", "12_-", "9"].join("");

describe("tax action, a receipt copied from Google Drive", () => {
  it.each(["create-transaction", "update-transaction"])(
    "%s sends the Drive file id as its header beside the bytes",
    async (intent) => {
      const fetchMock = backendMock();
      globalThis.fetch = fetchMock;
      await taxAction(
        postMultipart({ intent, id: "t1", name: "Boiler", receiptDriveFileId: DRIVE_ID }, PDF()),
      );
      const upload = callsOf(fetchMock).at(-1);
      expect(`${upload?.method} ${upload?.path}`).toBe(
        `PUT /v1/tax-records/${taxRecordFixture.id}/receipt`,
      );
      expect(upload?.headers.get("X-Receipt-Drive-File-Id")).toBe(DRIVE_ID);
      expect(upload?.headers.get("X-Receipt-Filename")).toBe("boiler%20repair.pdf");
    },
  );

  it("sends no Drive header for a plain upload, so the record's old link is cleared", async () => {
    const fetchMock = backendMock();
    globalThis.fetch = fetchMock;
    await taxAction(postMultipart({ intent: "update-transaction", id: "t1" }, PDF()));
    const upload = callsOf(fetchMock).at(-1);
    expect(`${upload?.method} ${upload?.path}`).toBe(
      `PUT /v1/tax-records/${taxRecordFixture.id}/receipt`,
    );
    expect(upload?.headers.has("X-Receipt-Drive-File-Id")).toBe(false);
  });

  it.each([
    ["characters outside an id", `${DRIVE_ID}/../x`],
    ["too short", "abc123"],
    ["a header break", `${DRIVE_ID}\r\nX-Other: 1`],
  ])("refuses an id with %s before anything is saved", async (_case, receiptDriveFileId) => {
    const fetchMock = backendMock();
    globalThis.fetch = fetchMock;
    const res = await taxAction(
      postMultipart({ intent: "create-transaction", name: "Boiler", receiptDriveFileId }, PDF()),
    );
    expect(res.init?.status).toBe(400);
    expect(res.data).toEqual({
      success: false,
      error: "We could not read the Google Drive file. Nothing was saved. Try again.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("tax action, a Drive file id while the driveReceipts flag is off", () => {
  it.each([
    ["off", ["selfAssessment"]],
    ["unread", null],
  ])("refuses the id with the flag %s, before anything is saved", async (_case, features) => {
    loadRootFeatures.mockResolvedValue(features);
    for (const intent of ["create-transaction", "update-transaction"]) {
      const fetchMock = backendMock();
      globalThis.fetch = fetchMock;
      const res = await taxAction(
        postMultipart({ intent, id: "t1", name: "Boiler", receiptDriveFileId: DRIVE_ID }, PDF()),
      );
      expect(res.init?.status).toBe(400);
      expect(res.data).toEqual({
        success: false,
        error: "We could not read the Google Drive file. Nothing was saved. Try again.",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    }
    expect(loadRootFeatures).toHaveBeenCalledWith("tok", expect.any(AbortSignal));
  });

  it("reads no flags and saves a plain upload with the flag off", async () => {
    loadRootFeatures.mockResolvedValue(["selfAssessment"]);
    const fetchMock = backendMock();
    globalThis.fetch = fetchMock;
    const res = await taxAction(
      postMultipart({ intent: "create-transaction", name: "Boiler" }, PDF()),
    );
    expect(res.data).toEqual({ success: true });
    expect(callsOf(fetchMock).at(-1)?.method).toBe("PUT");
    expect(loadRootFeatures).not.toHaveBeenCalled();
  });
});

describe("tax action, a receipt over the free plan's limit (Flump Plus)", () => {
  it.each(["update-transaction", "create-transaction"])(
    "%s saves the record and answers the receipts prompt, with no error",
    async (intent) => {
      const fetchMock = vi.fn();
      globalThis.fetch = fetchMock;
      fetchMock
        .mockImplementationOnce(contractFetch(intent === "create-transaction" ? 201 : 200))
        .mockImplementationOnce(async () =>
          jsonResponse(
            {
              code: "plan_limit_reached",
              limit: "receipts_per_tax_year",
              message: "server text",
              requestId: "r1",
            },
            403,
          ),
        );
      const res = await taxAction(postMultipart({ intent, id: "t1", name: "Rent" }, PDF()));
      expect(res.data).toEqual({
        success: true,
        savedId: taxRecordFixture.id,
        plusPrompt: "receipts",
      });
      expect(res.init?.status ?? 200).toBe(200);
      expect(JSON.stringify(res.data)).not.toContain("server text");
    },
  );
});

describe("tax action, malformed JSON", () => {
  const run = (intent: string, fields: Record<string, string>) => {
    globalThis.fetch = respond(200);
    return taxAction(makeArgs({ intent, fields } as Case));
  };

  it.each([
    ["delete-tax-year", { recordIds: "not json" }],
    ["delete-tax-year", { recordIds: '{"a":1}' }],
    ["bulk-create-transactions", { records: "not json" }],
    ["bulk-create-transactions", { records: '{"a":1}' }],
    ["bulk-create-transactions", { records: "[]", capPreviousRecordIds: '"x"' }],
  ])("%s with %j returns a 400 and never calls the backend", async (intent, fields) => {
    const res: any = await run(intent, fields);
    expect(res.init.status).toBe(400);
    expect(res.data).toEqual({ success: false, error: expect.any(String) });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe("retired route intents (system audit slice 9 part two)", () => {
  // Nothing in the app submits these any more; the profile fields they wrote are retired.
  it.each([
    ["pension", "updatePensionContributions", pensionAction, { pensionPercent: "5" }],
    ["pension", "completePensionWizard", pensionAction, { name: "Work", balance: "10" }],
    ["savings", "updateSavingsSettings", savingsAction, { monthlySavingsTarget: "300" }],
  ] as const)("%s %s never calls the backend", async (_route, intent, run, fields) => {
    const fetchMock = respond(200);
    globalThis.fetch = fetchMock;
    await run(makeArgs({ intent, fields } as unknown as Case));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("action edge cases", () => {
  it("OAuth bank connections return a clear not-available error", async () => {
    globalThis.fetch = respond(200, {});
    const form = new FormData();
    form.set("intent", "connectBank");
    form.set("institutionId", "inst");
    form.set("authType", "oauth");
    const res: any = await accountsAction({
      request: new Request("http://localhost/app", { method: "POST", body: form }),
      params: {},
      context: {},
    } as any);
    expect(res.init?.status ?? res.status).toBe(501);
    expect(res.data).toEqual({
      success: false,
      error: "Connecting a bank is not available at the moment.",
    });
  });
});

describe("path segment encoding", () => {
  const run = async (action: Action, fields: Record<string, string>, params = {}) => {
    const fetchMock = respond(200, {});
    globalThis.fetch = fetchMock;
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      form.set(k, v);
    }
    await action({
      request: new Request("http://localhost/app", { method: "POST", body: form }),
      params,
      context: {},
    });
    return fetchMock.mock.calls.map((c: Array<any>) => c[0] as string);
  };
  const base = `${apiConfig.apiBaseUrl}/v1`;

  it("encodes accountId and connectionId in the accounts route", async () => {
    expect(await run(accountsAction, { intent: "delete", accountId: "a/../b" })).toEqual([
      `${base}/accounts/a%2F..%2Fb`,
    ]);
    expect(
      await run(accountsAction, { intent: "disconnectConnection", connectionId: "c/1" }),
    ).toEqual([`${base}/bank-connections/c%2F1`]);
    expect(await run(accountsAction, { intent: "syncConnection", connectionId: "c?1" })).toEqual([
      `${base}/bank-connections/c%3F1/refresh`,
    ]);
  });

  it("encodes accountId in savings and pension", async () => {
    expect(await run(savingsAction, { intent: "deleteAccount", accountId: "s/1" })).toEqual([
      `${base}/accounts/s%2F1`,
    ]);
    expect(await run(pensionAction, { intent: "deletePensionAccount", accountId: "p/1" })).toEqual([
      `${base}/accounts/p%2F1`,
    ]);
  });

  it("encodes record ids in tax deletes", async () => {
    expect(await run(taxAction, { intent: "delete-transaction", id: "t/1" })).toEqual([
      `${base}/tax-records/t%2F1`,
    ]);
    expect(
      await run(taxAction, {
        intent: "delete-tax-year",
        recordIds: JSON.stringify(["a/1", "b?2"]),
      }),
    ).toEqual([`${base}/tax-records/a%2F1`, `${base}/tax-records/b%3F2`]);
    expect(await run(taxAction, { intent: "update-transaction", id: "t/1" })).toEqual([
      `${base}/tax-records/t%2F1`,
    ]);
  });
});
