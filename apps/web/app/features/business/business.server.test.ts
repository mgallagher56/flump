// @vitest-environment node
import {
  BUSINESS_COSTS_MAX,
  BUSINESS_DATES_MAX,
  BUSINESS_MONEY_IN_MAX,
  BUSINESS_PAYMENTS_MAX,
  RECEIPT_ERROR_CODES,
} from "@flump/api-contract";
import { businessRefusedLine } from "@flump/copy/business";
import { BUSINESS_INVITE } from "@flump/copy/businessPeople";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { RECEIPT } from "@flump/copy/selfAssessment";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

interface Sent {
  accessToken?: string;
  method?: string;
  body?: object;
  ifMatch?: string;
  idempotencyKey?: string | false;
  upload?: { contentType: string; headers: Record<string, string> };
}
const backendFetch = vi.fn<(path: string, options: Sent) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "tok" }),
  requireAccessToken: ({ accessToken }: { accessToken?: string }) => accessToken,
}));

import { BackendError } from "~/services/backend-error";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import { forgetRootBusinesses, loadBusinessName } from "~/services/root-business.server";
import { ACME, HOSTING, HOSTING_BILL, PRIYA, VERSION } from "./business.fixtures";
import { businessAction, loadBusiness } from "./business.server";

const args = (request: Request): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});
const PAGE = "http://localhost/app/business";
interface Fields {
  id?: string;
  version?: string;
  payload?: object;
  receiptFile?: File;
  receiptClear?: string;
}
const post = (intent: string, fields: Fields = {}) => {
  const body = new FormData();
  body.set("intent", intent);
  for (const [key, value] of Object.entries(fields)) {
    body.set(
      key,
      typeof value === "string" || value instanceof File ? value : JSON.stringify(value),
    );
  }
  return businessAction(args(new Request(PAGE, { method: "POST", body })));
};
const cost = {
  name: "Domain",
  paidTo: null,
  amount: 60,
  original: null,
  frequency: "yearly",
  status: "active",
  dueDate: null,
  sharePercent: null,
  notes: null,
};
const payment = {
  costId: null,
  name: "Domain",
  paidTo: null,
  amount: 60,
  original: null,
  paidOn: "2026-12-20",
  paidBy: "owner",
  sharePercent: null,
  repaidOn: null,
  notes: null,
};
const date = {
  name: "First accounts",
  dueOn: "2028-09-22",
  repeats: "yearly",
  doneOn: null,
  notes: null,
};
const moneyIn = {
  name: "Sales",
  amount: 20,
  receivedOn: "2026-12-20",
  kind: "sales",
  notes: null,
};
const balance = { balance: { amount: 100, date: "2026-12-20" } };
const repaid = { paymentIds: [HOSTING_BILL], total: 4.6, repaidOn: "2026-12-22" };
const person = { name: "Priya", role: "director" };
const PERSON = `/business/people/${PRIYA}`;
const PAYMENT = `/business/payments/${HOSTING_BILL}`;
const COST = `/business/costs/${HOSTING}`;
const DATE = `/business/dates/${HOSTING}`;
const MONEY_IN = `/business/money-in/${HOSTING}`;

describe("the Business page's server side", () => {
  beforeEach(() => {
    backendFetch.mockReset();
    backendFetch.mockResolvedValue({});
  });

  it("loads the business with today's date", async () => {
    backendFetch.mockResolvedValue(ACME);
    expect(await loadBusiness(args(new Request(PAGE)))).toEqual({
      ...ACME,
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
  });

  it.each([
    ["save-business", { payload: { name: "Acme" }, version: VERSION }, "PUT", "/business"],
    ["add-cost", { id: "key-1", payload: cost }, "POST", "/business/costs"],
    ["update-cost", { id: HOSTING, payload: cost, version: VERSION }, "PATCH", COST],
    ["delete-cost", { id: HOSTING }, "DELETE", COST],
    ["delete-payment", { id: HOSTING_BILL }, "DELETE", PAYMENT],
    ["repay-payments", { payload: repaid }, "POST", "/business/payments/repaid"],
    ["save-balance", { payload: balance, version: VERSION }, "PUT", "/business/balance"],
    ["add-date", { id: "key-1", payload: date }, "POST", "/business/dates"],
    ["update-date", { id: HOSTING, payload: date, version: VERSION }, "PATCH", DATE],
    ["delete-date", { id: HOSTING }, "DELETE", DATE],
    ["add-money-in", { id: "key-1", payload: moneyIn }, "POST", "/business/money-in"],
    ["update-money-in", { id: HOSTING, payload: moneyIn, version: VERSION }, "PATCH", MONEY_IN],
    ["delete-money-in", { id: HOSTING }, "DELETE", MONEY_IN],
    ["add-person", { id: "key-1", payload: person }, "POST", "/business/people"],
    ["update-person", { id: PRIYA, payload: person, version: VERSION }, "PATCH", PERSON],
    ["delete-person", { id: PRIYA }, "DELETE", PERSON],
    ["close-business", { payload: { name: "Acme" } }, "POST", "/business/close"],
  ] as const)(
    "%s sends one request, an edit with its version and an add with its key",
    async (intent, fields, method, path) => {
      const renames = intent === "save-business" || intent === "close-business";
      expect(await post(intent, fields)).toEqual({
        success: true,
        ...(renames && { reloadShell: true }),
      });
      expect(backendFetch).toHaveBeenCalledTimes(1);
      const [sentTo, sent] = backendFetch.mock.calls[0] ?? [];
      expect([sentTo, sent?.method, sent?.accessToken]).toEqual([path, method, "tok"]);
      expect(sent?.body).toEqual("payload" in fields ? fields.payload : undefined);
      expect(sent?.ifMatch).toBe("version" in fields ? `"${VERSION}"` : undefined);
      expect(sent?.idempotencyKey).toBe(
        intent === "close-business" ? false : intent.startsWith("add-") ? "key-1" : undefined,
      );
    },
  );

  it.each([
    ["is saved", async () => ACME.business ?? {}],
    [
      "has no answer",
      async () => {
        throw new BackendError("unavailable", "/business");
      },
    ],
    [
      "is refused",
      async () => {
        throw new BackendError("client", "/business", 412);
      },
    ],
  ])("reads the name for the header again after a new one %s", async (_what, answer) => {
    backendFetch.mockResolvedValue({ ...ACME });
    await loadBusinessName("tok");
    backendFetch.mockImplementation(answer);
    await post("save-business", { payload: { name: "Beta Ltd" }, version: VERSION }).catch(
      () => undefined,
    );
    backendFetch.mockResolvedValue({ ...ACME, business: { ...ACME.business, name: "Beta Ltd" } });
    expect(await loadBusinessName("tok")).toBe("Beta Ltd");
  });

  it.each(["hand-over", "delete-person", "create-invitation"])(
    "reads the page again when %s is no longer the reader's to do",
    async (intent) => {
      const refused = new BackendError("client", "/business/people", 403);
      refused.code = "forbidden";
      backendFetch.mockRejectedValue(refused);
      const answer = await post(intent, { id: PRIYA });
      expect(answer).toMatchObject({
        data: { success: false, error: businessRefusedLine(intent, 403) },
        init: { status: 409 },
      });
    },
  );

  it.each([400, 404, 409, 422])("answers a refusal of %s in words, with its status", async (s) => {
    backendFetch.mockRejectedValue(new BackendError("client", "/business/costs", s));
    expect(await post("add-cost", { id: "k", payload: cost })).toMatchObject({
      data: { success: false, error: businessRefusedLine("add-cost", s), keyUsed: s === 422 },
      init: { status: s },
    });
  });

  it("says how many there is room for", () => {
    expect(businessRefusedLine("add-cost", 409)).toContain(`up to ${BUSINESS_COSTS_MAX}`);
    expect(businessRefusedLine("add-payment", 409)).toContain(
      `up to ${BUSINESS_PAYMENTS_MAX.toLocaleString("en-GB")}`,
    );
    expect(businessRefusedLine("add-date", 409)).toContain(`up to ${BUSINESS_DATES_MAX}`);
    expect(businessRefusedLine("add-money-in", 409)).toContain(
      `up to ${BUSINESS_MONEY_IN_MAX.toLocaleString("en-GB")}`,
    );
  });

  it("keeps the form open for a value the request schema refuses", async () => {
    expect(await post("update-cost", { id: HOSTING, payload: { name: "" } })).toMatchObject({
      data: { success: false, error: businessRefusedLine("update-cost") },
      init: { status: 400 },
    });
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("says when the cost was changed somewhere else", async () => {
    backendFetch.mockRejectedValue(new BackendError("client", COST, 412));
    const answer = await post("update-cost", { id: HOSTING, payload: cost, version: VERSION });
    expect(answer).toMatchObject({
      data: { success: false, error: CONFLICT_MESSAGE, conflict: true },
      init: { status: 412 },
    });
  });
});

const addPayment = (more: Fields = {}) =>
  post("add-payment", { id: "key-1", payload: payment, ...more });
const failure = (status: number, code?: string) => {
  const error = new BackendError("client", `${PAYMENT}/receipt`, status);
  error.code = code;
  return error;
};

describe("a payment and its receipt", () => {
  const receiptFile = new File(["%PDF"], "My bill.pdf", { type: "application/pdf" });
  const SAVED = { payment: ACME.payments[0] };
  const RECEIPT_PATH = `${PAYMENT}/receipt`;
  beforeEach(() => {
    backendFetch.mockReset();
    backendFetch.mockResolvedValue(SAVED);
  });

  it("adds the payment with its key, then its receipt for the version just saved", async () => {
    expect(await addPayment({ receiptFile })).toEqual({ success: true });
    const [path, sent] = backendFetch.mock.calls[0] ?? [];
    const [receiptPath, receipt] = backendFetch.mock.calls[1] ?? [];
    expect([path, sent?.method, sent?.idempotencyKey]).toEqual([
      "/business/payments",
      "POST",
      "key-1",
    ]);
    expect(sent?.body).toEqual(payment);
    expect([receiptPath, receipt?.method, receipt?.ifMatch]).toEqual([
      RECEIPT_PATH,
      "PUT",
      `"${VERSION}"`,
    ]);
    expect(receipt?.upload?.contentType).toBe("application/pdf");
    expect(Object.values(receipt?.upload?.headers ?? {})).toEqual(["My%20bill.pdf"]);
  });

  it("changes a payment with its version, and takes its receipt off when asked", async () => {
    const edit = { id: HOSTING_BILL, payload: payment, version: VERSION };
    await post("update-payment", edit);
    expect(
      backendFetch.mock.calls.map(([path, sent]) => [path, sent?.method, sent?.ifMatch]),
    ).toEqual([[PAYMENT, "PATCH", `"${VERSION}"`]]);
    await post("update-payment", { ...edit, receiptClear: "1" });
    expect(backendFetch.mock.lastCall).toMatchObject([RECEIPT_PATH, { method: "DELETE" }]);
  });

  it("asks for nothing to be taken off once the receipt has gone", async () => {
    backendFetch.mockResolvedValue({ payment: { ...ACME.payments[1] } });
    await post("update-payment", { id: HOSTING_BILL, payload: payment, receiptClear: "1" });
    expect(backendFetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    [failure(413, RECEIPT_ERROR_CODES.tooLarge), { receiptError: RECEIPT.uploadTooLarge }],
    [
      failure(409, RECEIPT_ERROR_CODES.allowanceFull),
      { receiptError: RECEIPT.uploadAllowanceFull },
    ],
    [failure(412), { receiptError: RECEIPT.uploadConflict }],
    [failure(503), { receiptError: RECEIPT.uploadFailed }],
    [failure(403, "plan_limit_reached"), { plusPrompt: "receipts" }],
  ])("keeps the payment when its receipt is refused: %s", async (error, said) => {
    backendFetch.mockResolvedValueOnce(SAVED).mockRejectedValueOnce(error);
    expect(await addPayment({ receiptFile })).toEqual({ success: true, ...said });
  });

  it("says when a receipt could not be taken off", async () => {
    backendFetch.mockResolvedValueOnce(SAVED).mockRejectedValueOnce(failure(503));
    expect(
      await post("update-payment", { id: HOSTING_BILL, payload: payment, receiptClear: "1" }),
    ).toEqual({ success: true, receiptError: RECEIPT.removeFailed });
  });
});

describe("the people in a business", () => {
  const EXPIRES = "2027-01-01T09:00:00.000Z";
  beforeEach(() => {
    forgetRootBusinesses();
    backendFetch.mockReset();
    backendFetch.mockResolvedValue({ success: true });
  });

  it("makes a link for the address in use, in this answer only", async () => {
    const token = "t".repeat(43);
    backendFetch.mockResolvedValue({ token, expiresAt: EXPIRES });
    const answer = await post("create-invitation", { id: PRIYA });
    expect(answer).toMatchObject({
      data: {
        success: true,
        link: `http://localhost/business/join/${token}`,
        expiresAt: EXPIRES,
      },
      init: { headers: { "Cache-Control": "no-store" } },
    });
    expect(backendFetch.mock.lastCall).toMatchObject([
      `${PERSON}/invitation`,
      { method: "POST", idempotencyKey: false },
    ]);
  });

  it.each([
    ["cancel-invitation", "DELETE", `${PERSON}/invitation`],
    ["hand-over", "POST", `${PERSON}/hand-over`],
    ["leave-business", "POST", "/business/leave"],
  ])("%s", async (intent, method, path) => {
    await post(intent, { id: PRIYA });
    expect(backendFetch).toHaveBeenCalledTimes(1);
    expect(backendFetch.mock.lastCall).toMatchObject([path, { method }]);
  });

  it.each(["create-invitation", "hand-over", "close-business"])(
    "%s asks for a new sign-in when the last was too long ago",
    async (intent) => {
      backendFetch.mockRejectedValue(failure(403, "recent_login_required"));
      expect(await post(intent, { id: PRIYA, payload: { name: "Acme" } })).toMatchObject({
        data: { success: false, error: RECENT_LOGIN, signInAgain: true },
        init: { status: 403 },
      });
    },
  );

  it.each([
    ["create-invitation", BUSINESS_INVITE.linkFailed],
    ["cancel-invitation", BUSINESS_INVITE.cancelFailed],
  ])("says when %s failed", async (intent, error) => {
    backendFetch.mockRejectedValue(failure(503));
    expect(await post(intent, { id: PRIYA })).toMatchObject({
      data: { success: false, error },
      init: { status: 503 },
    });
  });

  it.each(["leave-business", "close-business"])(
    "takes the name out of the header after %s",
    async (intent) => {
      backendFetch.mockResolvedValue(ACME);
      expect(await loadBusinessName("tok")).toBe("Acme Ltd");
      backendFetch.mockResolvedValue({ success: true });
      await post(intent, { payload: { name: "Acme Ltd" } });
      backendFetch.mockResolvedValue({ ...ACME, business: null });
      expect(await loadBusinessName("tok")).toBeNull();
    },
  );
});
