import { createHmac, randomBytes } from "node:crypto";
import { describe, expect, it } from "vite-plus/test";
import { resendSignatureMatches } from "./resend-signature";

const key = randomBytes(24);
const secret = `whsec_${key.toString("base64")}`;
const body = Buffer.from('{"type":"contact.updated"}');
const now = new Date("2026-12-22T12:00:00Z");
const seconds = now.getTime() / 1000;

const signed = (timestamp = String(seconds), id = "msg_1") => ({
  id,
  timestamp,
  signature: `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`,
});

describe("resendSignatureMatches", () => {
  it("accepts Resend's signature, alone or beside another while a secret is replaced", () => {
    const headers = signed();
    expect(resendSignatureMatches(body, headers, secret, now)).toBe(true);
    const two = {
      ...headers,
      signature: `v1,${randomBytes(32).toString("base64")} ${headers.signature}`,
    };
    expect(resendSignatureMatches(body, two, secret, now)).toBe(true);
  });

  it("matches the Standard Webhooks scheme's published example", () => {
    // https://github.com/standard-webhooks/standard-webhooks, the reference test vector.
    expect(
      resendSignatureMatches(
        Buffer.from('{"test": 2432232314}'),
        {
          id: "msg_p5jXN8AQM9LWM0D4loKWxJek",
          timestamp: "1614265330",
          signature: "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
        },
        ["whsec", "MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw"].join("_"),
        new Date(1_614_265_330_000),
      ),
    ).toBe(true);
  });

  it("refuses a changed body, id, time, version or secret", () => {
    const headers = signed();
    const other = `whsec_${randomBytes(24).toString("base64")}`;
    expect(resendSignatureMatches(Buffer.from("{}"), headers, secret, now)).toBe(false);
    expect(resendSignatureMatches(body, { ...headers, id: "msg_2" }, secret, now)).toBe(false);
    const later = { ...headers, timestamp: String(seconds + 1) };
    expect(resendSignatureMatches(body, later, secret, now)).toBe(false);
    const v2 = { ...headers, signature: headers.signature.replace("v1", "v2") };
    expect(resendSignatureMatches(body, v2, secret, now)).toBe(false);
    expect(resendSignatureMatches(body, headers, other, now)).toBe(false);
    expect(resendSignatureMatches(body, headers, "whsec_", now)).toBe(false);
  });

  it("refuses missing headers", () => {
    for (const name of ["id", "timestamp", "signature"] as const) {
      const headers = { ...signed(), [name]: undefined };
      expect(resendSignatureMatches(body, headers, secret, now), name).toBe(false);
    }
  });

  it("allows five minutes either way and no more", () => {
    for (const [offset, ok] of [
      [-300, true],
      [300, true],
      [-301, false],
      [301, false],
    ] as const) {
      const headers = signed(String(seconds + offset));
      expect(resendSignatureMatches(body, headers, secret, now), String(offset)).toBe(ok);
    }
  });
});
