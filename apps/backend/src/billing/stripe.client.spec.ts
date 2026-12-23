import { execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { join } from "node:path";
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
