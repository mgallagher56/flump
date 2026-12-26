// @vitest-environment node
import type { ActionFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

type FetchOptions = { accessToken?: string; method?: string; body?: unknown };
const backendFetch = vi.fn<(endpoint: string, opts?: FetchOptions) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: async () => ({ user: { id: "u1" }, accessToken: "tok" }),
}));

import { BackendError } from "~/services/backend-error";
import { readEntitlements } from "~/services/entitlements.server";
import { billingAction, plusPromptResponse } from "./plus.server";

/** The status and body of a `data()` answer. */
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

const post = (fields: Record<string, string>): ActionFunctionArgs => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    body.set(k, v);
  }
  const request = new Request("http://localhost/app/plus?index", { method: "POST", body });
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
};

const refusal = (status: number, code: string) => {
  const error = new BackendError(status === 409 ? "client" : "forbidden", "/billing/x", status);
  error.code = code;
  return error;
};

describe("billingAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(["monthly", "annual"])(
    "checkout for %s posts the plan and answers Stripe's address",
    async (plan) => {
      backendFetch.mockResolvedValueOnce({ url: "https://checkout.stripe.com/c/pay/cs_1" });
      const res = settled(await billingAction(post({ intent: "checkout", plan })));
      expect(res.data).toEqual({
        ok: true,
        intent: "checkout",
        url: "https://checkout.stripe.com/c/pay/cs_1",
      });
      expect(backendFetch).toHaveBeenCalledTimes(1);
      expect(backendFetch.mock.calls[0]?.[0]).toBe("/billing/checkout");
      expect(backendFetch.mock.calls[0]?.[1]).toMatchObject({
        accessToken: "tok",
        method: "POST",
        body: { plan },
      });
    },
  );

  it("asks for two people only when chosen", async () => {
    backendFetch.mockResolvedValueOnce({ url: "https://checkout.stripe.com/c/pay/cs_1" });
    await billingAction(post({ intent: "checkout", plan: "annual", people: "2" }));
    expect(backendFetch.mock.calls[0]?.[1]).toMatchObject({ body: { plan: "annual", people: 2 } });
  });

  it("moving to two posts the plan and answers a page on the portal's host", async () => {
    const url = "https://billing.stripe.com/p/session/2";
    backendFetch.mockResolvedValueOnce({ url });
    const res = settled(await billingAction(post({ intent: "change-to-two", plan: "annual" })));
    expect(res.data).toEqual({ ok: true, intent: "change-to-two", url });
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/billing/change-to-two");
    expect(backendFetch.mock.calls[0]?.[1]).toMatchObject({ body: { plan: "annual" } });
  });

  it("portal posts an empty body and answers Stripe's address", async () => {
    backendFetch.mockResolvedValueOnce({ url: "https://billing.stripe.com/p/session/1" });
    const res = settled(await billingAction(post({ intent: "portal" })));
    expect(res.data).toEqual({
      ok: true,
      intent: "portal",
      url: "https://billing.stripe.com/p/session/1",
    });
    expect(backendFetch.mock.calls[0]?.[0]).toBe("/billing/portal");
    expect(backendFetch.mock.calls[0]?.[1]).toMatchObject({ method: "POST", body: {} });
  });

  it.each([
    [{ intent: "checkout", plan: "manual" }],
    [{ intent: "checkout" }],
    [{ intent: "change-to-two" }],
    [{ intent: "refund", plan: "monthly" }],
    [{}],
  ])("refuses %j without calling the backend", async (fields) => {
    const res = settled(await billingAction(post(fields)));
    expect(res.status).toBe(400);
    expect(res.data).toMatchObject({ ok: false, outcome: "failed" });
    expect(backendFetch).not.toHaveBeenCalled();
  });

  it("passes on only an https address", async () => {
    backendFetch.mockResolvedValueOnce({ url: "http://checkout.stripe.com/c/pay/cs_1" });
    const res = settled(await billingAction(post({ intent: "checkout", plan: "monthly" })));
    expect(res.status).toBe(502);
    expect(res.data).toEqual({ ok: false, intent: "checkout", outcome: "failed" });
  });

  it.each([
    ["checkout", "https://pay.example.com/c/pay/cs_1"],
    ["checkout", "https://checkout.stripe.com.example.com/c/pay/cs_1"],
    ["checkout", "https://billing.stripe.com/p/session/1"],
    ["portal", "https://portal.example.com/p/session/1"],
    ["portal", "https://evilbilling.stripe.com/p/session/1"],
    ["portal", "https://checkout.stripe.com/c/pay/cs_1"],
  ] as const)("%s refuses an https address on another host (%s)", async (intent, url) => {
    backendFetch.mockResolvedValueOnce({ url });
    const res = settled(await billingAction(post({ intent, plan: "monthly" })));
    expect(res.status).toBe(502);
    expect(res.data).toEqual({ ok: false, intent, outcome: "failed" });
  });

  it.each([
    ["checkout", 409, "already_plus", "already_plus"],
    ["checkout", 409, "plus_confirming", "plus_confirming"],
    ["portal", 404, "no_billing_customer", "no_customer"],
    ["checkout", 503, "billing_unavailable", "failed"],
    ["portal", 502, "internal_error", "failed"],
  ] as const)("%s refused with %s %s answers %s", async (intent, status, code, outcome) => {
    backendFetch.mockRejectedValueOnce(refusal(status, code));
    const res = settled(await billingAction(post({ intent, plan: "annual" })));
    expect(res.status).toBe(status);
    expect(res.data).toEqual({ ok: false, intent, outcome });
    // Never the backend's own words.
    expect(JSON.stringify(res.data)).not.toContain("Backend request");
  });

  it("sends someone who has not agreed to the terms to the terms page", async () => {
    backendFetch.mockRejectedValueOnce(refusal(403, "terms_not_accepted"));
    const thrown = await billingAction(post({ intent: "checkout", plan: "monthly" })).catch(
      (error: unknown) => error,
    );
    if (!(thrown instanceof Response)) {
      throw new Error("expected a redirect");
    }
    expect(thrown.headers.get("Location")).toBe("/terms-acceptance");
  });

  it("rethrows anything that is not a backend answer", async () => {
    const boom = new TypeError("boom");
    backendFetch.mockRejectedValueOnce(boom);
    await expect(billingAction(post({ intent: "portal" }))).rejects.toBe(boom);
  });
});

describe("readEntitlements", () => {
  it("reads GET /me/entitlements with the token", async () => {
    backendFetch.mockResolvedValueOnce({
      plus: true,
      until: null,
      source: "stripe",
      shared: false,
    });
    await expect(readEntitlements("tok")).resolves.toEqual({
      plus: true,
      until: null,
      source: "stripe",
      shared: false,
    });
    expect(backendFetch.mock.calls.at(-1)?.[0]).toBe("/me/entitlements");
    expect(backendFetch.mock.calls.at(-1)?.[1]).toMatchObject({ accessToken: "tok" });
  });
});

describe("plusPromptResponse", () => {
  it("answers 403 with the prompt and no error text", () => {
    expect(settled(plusPromptResponse("invoices"))).toEqual({
      status: 403,
      data: { success: false, plusPrompt: "invoices" },
    });
  });
});
