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
