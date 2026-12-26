import { execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { join } from "node:path";
import Stripe from "stripe";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import { StripeSdkClient } from "./stripe.client";

const signingKey = randomBytes(24).toString("hex");
const nowSeconds = Math.floor(Date.now() / 1000);

/** A `Stripe-Signature` header, made the way Stripe documents it. */
const sign = (body: string, key = signingKey, seconds = nowSeconds) =>
  `t=${seconds},v1=${createHmac("sha256", key).update(`${seconds}.${body}`).digest("hex")}`;

const event = JSON.stringify({ id: "evt_1", object: "event", type: "invoice.paid" });

const CASES = [
  { name: "a signed event", body: event, header: sign(event), answer: "evt_1" },
  { name: "a changed body", body: `${event} `, header: sign(event), answer: "refused" },
  {
    name: "another key",
    body: event,
    header: sign(event, randomBytes(24).toString("hex")),
    answer: "refused",
  },
  {
    name: "a signature an hour old",
    body: event,
    header: sign(event, signingKey, nowSeconds - 3600),
    answer: "refused",
  },
  { name: "no signature in the header", body: event, header: "nonsense", answer: "refused" },
  {
    name: "a signature with no value",
    body: event,
    header: `t=${nowSeconds},v1`,
    answer: "refused",
  },
  // A fault that is not about the signature must not pass for a bad one.
  { name: "a signed body that is not JSON", body: "{", header: sign("{"), answer: "threw" },
];

const answersOnNode = async () => {
  const client = new StripeSdkClient("unused");
  const answers: Array<string> = [];
  for (const { body, header } of CASES) {
    answers.push(
      await client.verifyWebhookEvent(Buffer.from(body), header, signingKey).then(
        (verified) => verified?.id ?? "refused",
        () => "threw",
      ),
    );
  }
  return answers;
};

/** The deployed backend runs on Bun, where Stripe's library is a different build. */
const answersOnBun = (): Array<string> => {
  const script = `
    const { file, signingKey, cases } = JSON.parse(await Bun.stdin.text());
    const { StripeSdkClient } = await import(file);
    const client = new StripeSdkClient("unused");
    const answers = [];
    for (const { body, header } of cases) {
      try {
        const verified = await client.verifyWebhookEvent(Buffer.from(body), header, signingKey);
        answers.push(verified?.id ?? "refused");
      } catch {
        answers.push("threw");
      }
    }
    console.log(JSON.stringify(answers));
  `;
  const file = join(__dirname, "stripe.client.ts");
  return z.array(z.string()).parse(
    JSON.parse(
      execFileSync("bun", ["-e", script], {
        input: JSON.stringify({ file, signingKey, cases: CASES }),
        encoding: "utf8",
      }),
    ),
  );
};

const previewLine = (price: string, proration: boolean) => ({
  parent: { type: "subscription_item_details", subscription_item_details: { proration } },
  pricing: { price_details: { price } },
});

describe("checking a Stripe webhook's signature", () => {
  const expected = CASES.map((entry) => entry.answer);

  it("answers the event, refuses a bad signature and throws any other fault", async () => {
    expect(await answersOnNode()).toEqual(expected);
  });

  it("does the same on Bun, which runs the deployed backend", () => {
    expect(answersOnBun()).toEqual(expected);
  });
});

describe("StripeSdkClient.expireOpenCheckoutSessions", () => {
  it("closes each payment page the customer still has open", async () => {
    const calls: Array<string> = [];
    const client = new StripeSdkClient("unused", {
      httpClient: Stripe.createFetchHttpClient(async (url: string | URL | Request, init) => {
        const { pathname, searchParams } = new URL(url instanceof Request ? url.url : url);
        calls.push(`${init?.method} ${pathname} ${searchParams.get("status") ?? ""}`.trim());
        return Response.json({ object: "list", has_more: false, data: [{ id: "a" }, { id: "b" }] });
      }),
    });
    await client.expireOpenCheckoutSessions("customer");
    expect(calls).toEqual([
      "GET /v1/checkout/sessions open",
      "POST /v1/checkout/sessions/a/expire",
      "POST /v1/checkout/sessions/b/expire",
    ]);
  });
});

it("tells a subscription already set to end from one that renews", async () => {
  const listed = [
    { id: "sub_1", status: "active", cancel_at_period_end: false, cancel_at: null },
    { id: "sub_2", status: "active", cancel_at_period_end: true, cancel_at: null },
    { id: "sub_3", status: "active", cancel_at_period_end: false, cancel_at: nowSeconds + 60 },
  ];
  const client = new StripeSdkClient("unused", {
    httpClient: Stripe.createFetchHttpClient(async () =>
      Response.json({ object: "list", data: listed, has_more: false }),
    ),
  });
  const subscriptions = await client.listCustomerSubscriptions("cus_1");
  expect(subscriptions.map(({ isEnding }) => isEnding)).toEqual([false, true, true]);
});

describe("StripeSdkClient.findRenewal", () => {
  const START = Date.UTC(2027, 0, 15) / 1000;
  const RENEWS = Date.UTC(2027, 6, 15) / 1000;
  const live = {
    id: "sub_1",
    status: "active",
    cancel_at_period_end: false,
    cancel_at: null,
    schedule: null,
    start_date: START,
    billing_cycle_anchor: START,
    items: { data: [{ current_period_end: RENEWS }] },
  };
  const clientFor = (sub: object) => {
    const previews: Array<string> = [];
    const client = new StripeSdkClient("unused", {
      httpClient: Stripe.createFetchHttpClient(async (url: string | URL | Request, init) => {
        const { pathname } = new URL(url instanceof Request ? url.url : url);
        if (pathname === "/v1/subscriptions/sub_1") {
          return Response.json({ ...live, ...sub });
        }
        if (pathname === "/v1/invoices/create_preview") {
          previews.push(String(init?.body));
          const lines = [previewLine("price_old", true), previewLine("price_new", false)];
          return Response.json({ amount_due: 700, lines: { object: "list", data: lines } });
        }
        if (pathname === "/v1/invoices") {
          return Response.json({
            object: "list",
            has_more: false,
            data: [
              { billing_reason: "subscription_update", amount_paid: 100, created: START + 3 },
              {
                billing_reason: "subscription_cycle",
                amount_paid: 499,
                created: START + 2,
                status_transitions: { paid_at: START + 7 * 86_400 },
              },
              { billing_reason: "subscription_create", amount_paid: 499, created: START },
            ],
          });
        }
        expect(pathname).toBe("/v1/prices/price_new");
        return Response.json({
          id: "price_new",
          lookup_key: "flump_plus_two_monthly",
          unit_amount: 749,
        });
      }),
    });
    return { client, previews };
  };

  it("answers the next payment, the price after it and the last renewal payment", async () => {
    const { client, previews } = clientFor({});
    expect(await client.findRenewal("sub_1")).toEqual({
      renewsAt: new Date(RENEWS * 1000),
      startedAt: new Date(START * 1000),
      billingAnchor: new Date(START * 1000),
      lookupKey: "flump_plus_two_monthly",
      amountDue: 700,
      laterPrice: 749,
      previous: { amount: 499, paidAt: new Date((START + 7 * 86_400) * 1000) },
    });
    expect(previews).toEqual(["subscription=sub_1"]);
  });

  it("reads a change of plan that waits for the renewal from its schedule", async () => {
    const { client, previews } = clientFor({ schedule: "sub_sched_1" });
    await client.findRenewal("sub_1");
    expect(previews).toEqual(["schedule=sub_sched_1"]);
  });

  it.each([
    [{ status: "past_due" }],
    [{ cancel_at_period_end: true }],
    [{ cancel_at: RENEWS }],
    [{ items: { data: [] } }],
  ])("answers null for a plan that will not renew: %o", async (sub) => {
    const { client, previews } = clientFor(sub);
    expect(await client.findRenewal("sub_1")).toBeNull();
    expect(previews).toEqual([]);
  });
});
