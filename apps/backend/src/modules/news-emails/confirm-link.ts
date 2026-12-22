import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";
import { newsConfirmKey } from "../../security/keyed-ref";

type Env = Record<string, string | undefined>;

export const CONFIRM_LINK_DAYS = 7;
const CONFIRM_LINK_MS = CONFIRM_LINK_DAYS * 24 * 60 * 60 * 1000;

const CIPHER = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;

const Payload = z.strictObject({
  email: z.string(),
  consentVersion: z.string(),
  /** Milliseconds since 1970. */
  issuedAt: z.number(),
});

export interface ConfirmLink {
  email: string;
  consentVersion: string;
  issuedAt: Date;
}

/**
 * The confirm link's token. Everything the confirm step needs travels inside it, encrypted and
 * authenticated (AES-256-GCM), so Flump stores nothing about an address nobody has confirmed and
 * the address cannot be read from a link in a log or a browser's history.
 */
export function sealConfirmLink(link: ConfirmLink, env: Env = process.env): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(CIPHER, newsConfirmKey(env), iv);
  const payload = JSON.stringify({ ...link, issuedAt: link.issuedAt.getTime() });
  const sealed = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64url");
}

/** What the link holds, or null when Flump did not make it or it is more than 7 days old. */
export function openConfirmLink(
  token: string,
  now: Date,
  env: Env = process.env,
): ConfirmLink | null {
  const bytes = Buffer.from(token, "base64url");
  if (bytes.length <= IV_BYTES + TAG_BYTES) {
    return null;
  }
  try {
    const decipher = createDecipheriv(CIPHER, newsConfirmKey(env), bytes.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    const opened = Buffer.concat([
      decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]);
    const payload = Payload.parse(JSON.parse(opened.toString("utf8")));
    return now.getTime() - payload.issuedAt > CONFIRM_LINK_MS
      ? null
      : { ...payload, issuedAt: new Date(payload.issuedAt) };
  } catch {
    return null;
  }
}
