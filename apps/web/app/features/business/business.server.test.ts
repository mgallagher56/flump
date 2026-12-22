// @vitest-environment node
import { BUSINESS_COSTS_MAX } from "@flump/api-contract";
import { businessRefusedLine } from "@flump/copy/business";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

interface Sent {
  accessToken?: string;
  method?: string;
  body?: object;
  ifMatch?: string;
  idempotencyKey?: string;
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
import { ACME, HOSTING, VERSION } from "./business.fixtures";
import { businessAction, loadBusiness } from "./business.server";

const args = (request: Request): LoaderFunctionArgs => ({
  request,
  url: new URL(request.url),
  pattern: "/",
  params: {},
  context: new RouterContextProvider(),
});
const PAGE = "http://localhost/app/business";
const post = (intent: string, fields: { id?: string; version?: string; payload?: object } = {}) => {
  const body = new FormData();
  body.set("intent", intent);
  for (const [key, value] of Object.entries(fields)) {
    body.set(key, typeof value === "string" ? value : JSON.stringify(value));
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
const COST = `/business/costs/${HOSTING}`;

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
  ] as const)(
    "%s sends one request, an edit with its version and an add with its key",
    async (intent, fields, method, path) => {
      expect(await post(intent, fields)).toEqual({ success: true });
      expect(backendFetch).toHaveBeenCalledTimes(1);
      const [sentTo, sent] = backendFetch.mock.calls[0] ?? [];
      expect([sentTo, sent?.method, sent?.accessToken]).toEqual([path, method, "tok"]);
      expect(sent?.body).toEqual("payload" in fields ? fields.payload : undefined);
      expect(sent?.ifMatch).toBe("version" in fields ? `"${VERSION}"` : undefined);
      expect(sent?.idempotencyKey).toBe(method === "POST" ? "key-1" : undefined);
    },
  );

  it.each([400, 404, 409, 422])("answers a refusal of %s in words, with its status", async (s) => {
    backendFetch.mockRejectedValue(new BackendError("client", "/business/costs", s));
    expect(await post("add-cost", { id: "k", payload: cost })).toMatchObject({
      data: { success: false, error: businessRefusedLine("add-cost", s), keyUsed: s === 422 },
      init: { status: s },
    });
  });

  it("says how many costs there is room for", () => {
    expect(businessRefusedLine("add-cost", 409)).toContain(`up to ${BUSINESS_COSTS_MAX}`);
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
