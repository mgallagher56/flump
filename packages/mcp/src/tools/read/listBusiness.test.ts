import { afterEach, describe, expect, it } from "vite-plus/test";
import { shortId, shortIdKey } from "../../short-ids.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient, SHOW_DETAILS, TEST_TOKEN } from "../../testing/client.js";
import type { TestHarness, ToolArguments } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { MAX_BUSINESS_PAYMENT_ROWS } from "../../types.js";
import type { McpBusinessCost, McpBusinessPayment } from "../../types.js";
import { listBusinessResult } from "./listBusiness.js";

const UPDATED = "2026-12-03T09:00:00.000Z";
const VERSION = `"${UPDATED}"`;

const cost = (over: Partial<McpBusinessCost> = {}): McpBusinessCost => ({
  id: "cost-hosting",
  name: "Hosting",
  paidTo: "Host Ltd",
  amount: 75,
  original: { amount: 99, currency: "USD", rate: 1.32 },
  frequency: "monthly",
  status: "active",
  dueDate: "2026-12-03",
  sharePercent: 60,
  updatedAt: UPDATED,
  ...over,
});
const payment = (over: Partial<McpBusinessPayment> = {}): McpBusinessPayment => ({
  id: "paid-hosting",
  costId: "cost-hosting",
  name: "Hosting",
  paidTo: null,
  amount: 75,
  original: null,
  paidOn: "2026-12-03",
  paidBy: "owner",
  sharePercent: null,
  repaidOn: null,
  hasReceipt: true,
  updatedAt: UPDATED,
  ...over,
});

describe("list_business", () => {
  let h: TestHarness;
  afterEach(async () => {
    await h?.close();
  });
  const list = async (args: ToolArguments = {}) =>
    (await callResult(listBusinessResult, h, "list_business", args)).result;

  it("lists costs and payments with their ids and versions, and no name while details are hidden", async () => {
    h = await connectTestClient({
      ...emptyUser,
      business: { name: "Acme Ltd", costs: [cost()], payments: [payment()] },
    });
    const key = shortIdKey(TEST_TOKEN);
    const costId = shortId(key, "bcost", "cost-hosting");
    const result = await list();
    expect(result).toEqual({
      hasBusiness: true,
      costs: [
        {
          id: costId,
          version: VERSION,
          amountGbp: 75,
          original: { amount: 99, currency: "USD", rate: 1.32 },
          frequency: "monthly",
          status: "active",
          dueDate: "2026-12-03",
          sharePercent: 60,
        },
      ],
      costCount: 1,
      costsTruncated: false,
      payments: [
        {
          id: shortId(key, "bpay", "paid-hosting"),
          version: VERSION,
          costId,
          amountGbp: 75,
          original: null,
          paidOn: "2026-12-03",
          paidBy: "owner",
          sharePercent: null,
          repaidOn: null,
          hasReceipt: true,
        },
      ],
      paymentCount: 1,
      paymentsTruncated: false,
    });
  });

  it("names the business, its costs and who was paid once details are shown", async () => {
    h = await connectTestClient(
      {
        ...emptyUser,
        business: {
          name: "Acme\nLtd",
          costs: [cost({ amount: null, original: null, frequency: "as-you-go" })],
          payments: [payment({ costId: null })],
        },
      },
      { dataAccess: SHOW_DETAILS },
    );
    const result = await list();
    expect(result.businessName).toBe("Acme Ltd");
    expect(result.costs[0]).toMatchObject({ name: "Hosting", paidTo: "Host Ltd", amountGbp: null });
    expect(result.payments[0]).toMatchObject({ name: "Hosting", paidTo: null, costId: null });
  });

  it("says when no business is named yet", async () => {
    h = await connectTestClient(emptyUser, { dataAccess: SHOW_DETAILS });
    expect(await list()).toEqual({
      hasBusiness: false,
      businessName: null,
      costs: [],
      costCount: 0,
      costsTruncated: false,
      payments: [],
      paymentCount: 0,
      paymentsTruncated: false,
    });
  });

  it("narrows the payments to the days asked for, never the costs", async () => {
    h = await connectTestClient({
      ...emptyUser,
      business: {
        name: "Acme Ltd",
        costs: [cost()],
        payments: ["2026-12-01", "2026-11-30", "2026-11-01", "2026-10-31"].map((paidOn) =>
          payment({ id: paidOn, paidOn }),
        ),
      },
    });
    const result = await list({ fromDate: "2026-11-01", toDate: "2026-11-30" });
    expect(result.payments.map((p) => p.paidOn)).toEqual(["2026-11-30", "2026-11-01"]);
    expect([result.paymentCount, result.costCount]).toEqual([2, 1]);
    expect((await list({ fromDate: "2026-12-01" })).paymentCount).toBe(1);
    expect((await list({ toDate: "2026-10-31" })).paymentCount).toBe(1);
  });

  it("stops at its limits, and says so", async () => {
    const long = "A long name for something the business pays for, and more";
    h = await connectTestClient(
      {
        ...emptyUser,
        business: {
          name: "Acme Ltd",
          costs: Array.from({ length: 500 }, (_, i) =>
            cost({ id: `cost-${i}`, name: long, paidTo: long }),
          ),
          payments: Array.from({ length: MAX_BUSINESS_PAYMENT_ROWS + 1 }, (_, i) =>
            payment({ id: `paid-${i}`, name: long, paidTo: long }),
          ),
        },
      },
      { dataAccess: SHOW_DETAILS },
    );
    const result = await list();
    expect([result.costCount, result.paymentCount]).toEqual([500, 501]);
    expect([result.costsTruncated, result.paymentsTruncated]).toEqual([true, true]);
    expect(result.costs.length).toBeGreaterThan(100);
    expect(result.payments.length).toBeGreaterThan(100);
  });

  it("refuses a date that does not exist and a range that runs backwards", async () => {
    h = await connectTestClient(emptyUser);
    const refusal = (args: ToolArguments) => h.callJson("list_business", args);
    expect(await refusal({ toDate: "2026-02-30" })).toMatchObject({
      error: { code: "INVALID_ARGUMENT", field: "toDate" },
    });
    expect(await refusal({ fromDate: "2026-03-02", toDate: "2026-03-01" })).toMatchObject({
      error: { code: "INVALID_ARGUMENT", field: "fromDate" },
    });
  });
});
