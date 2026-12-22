import { createHmac, timingSafeEqual } from "node:crypto";

/** How far a delivery's timestamp may be from now, so an old one cannot be sent again. */
const TOLERANCE_SECONDS = 5 * 60;

export interface SignatureHeaders {
  id: string | undefined;
  timestamp: string | undefined;
  /** One or more `v1,<base64>` separated by spaces: two while a secret is being replaced. */
  signature: string | undefined;
}

/**
 * Whether Resend signed these bytes. Resend uses the Standard Webhooks scheme (its SDK verifies with
 * the `standardwebhooks` package) under `svix-*` header names: HMAC-SHA256 of `id.timestamp.body`
 * with the base64 key after `whsec_`.
 */
export function resendSignatureMatches(
  body: Buffer,
  { id, timestamp, signature }: SignatureHeaders,
  secret: string,
  now: Date = new Date(),
): boolean {
  if (!id || !timestamp || !signature || !/^\d+$/.test(timestamp)) {
    return false;
  }
  if (Math.abs(now.getTime() / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) {
    return false;
  }
  // The rule reads "base64" as a hardcoded secret: it is the encoding. The key is the parameter,
  // read from the environment.
  // nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_secret
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  if (key.length === 0) {
    return false;
  }
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.`).update(body).digest();
  return signature.split(" ").some((part) => {
    const [version, value = ""] = part.split(",");
    const given = Buffer.from(value, "base64");
    return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
  });
}
