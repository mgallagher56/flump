import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";

/**
 * What this server seals (AES-256-GCM) and hands to a browser or phone to keep. Neither can be read
 * or changed there.
 *
 * The ticket goes back for every request for a code, whether or not one was sent, so the two cannot
 * be told apart. The code WorkOS emails is noted under the ticket's id (`SignInCodesStore`) and
 * checked against it before WorkOS hears of a guess, so:
 * - a code works only where it was asked for, even against another ticket for the same address;
 * - a stranger's wrong guesses never count against the tickets of a browser this person has used.
 */
export const TICKET_MS = 10 * 60_000;

const TicketPayload = z.object({
  /** The address, as WorkOS is given it. */
  e: z.string(),
  /** The ticket's id. */
  n: z.string(),
  /** When it stops working, in milliseconds. */
  x: z.number(),
  /** 1 when the browser that asked has signed in to this address before, else 0. */
  k: z.union([z.literal(0), z.literal(1)]),
});

/** How long a browser stays known after a sign-in. */
export const DEVICE_MS = 180 * 24 * 60 * 60_000;

const DevicePayload = z.object({ e: z.string(), n: z.string(), x: z.number() });

/** One key for each use, derived from the WorkOS key, so there is no other secret to keep. */
function keyFrom(rootKey: string, use: "ticket" | "device" | "code"): Buffer {
  return Buffer.from(hkdfSync("sha256", rootKey, "", `flump:sign-in-${use}:v1`, 32));
}

function seal(key: Buffer, payload: object): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const sealed = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64url");
}

/** What was sealed with this key, or null for anything else. Never throws. */
function open<T>(payload: z.ZodType<T>, key: Buffer, sealed: string): T | null {
  const bytes = Buffer.from(sealed, "base64url");
  if (bytes.length <= 28) {
    return null;
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), {
      authTagLength: 16,
    });
    decipher.setAuthTag(bytes.subarray(12, 28));
    const text = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
    return payload.safeParse(JSON.parse(text.toString("utf8"))).data ?? null;
  } catch {
    return null;
  }
}

/**
 * Given to a browser when someone signs in on it, and shown the next time it asks for a code. It
 * signs nobody in: it only gives that browser its own allowance of codes for that address, so a
 * stranger asking for codes to the same address cannot use it up.
 */
export function sealDevice(rootKey: string, email: string, now = Date.now()): string {
  const n = randomBytes(16).toString("base64url");
  return seal(keyFrom(rootKey, "device"), { e: email, n, x: now + DEVICE_MS });
}

/** The name to count this browser's codes under, or null when it is not known for this address. */
export function openDevice(
  rootKey: string,
  device: string,
  email: string,
  now = Date.now(),
): string | null {
  const known = open(DevicePayload, keyFrom(rootKey, "device"), device);
  return known?.e === email && now < known.x ? known.n : null;
}

export interface Ticket {
  id: string;
  email: string;
  /** The browser that asked has signed in to this address before. */
  known: boolean;
}

export function newTicketId(): string {
  return randomBytes(16).toString("base64url");
}

export function sealTicket(rootKey: string, ticket: Ticket, now = Date.now()): string {
  return seal(keyFrom(rootKey, "ticket"), {
    e: ticket.email,
    n: ticket.id,
    x: now + TICKET_MS,
    k: ticket.known ? 1 : 0,
  });
}

/** Null for anything this server did not seal, or that has run out. Never throws. */
export function openTicket(rootKey: string, sealed: string, now = Date.now()): Ticket | null {
  const ticket = open(TicketPayload, keyFrom(rootKey, "ticket"), sealed);
  return ticket && now < ticket.x ? { id: ticket.n, email: ticket.e, known: ticket.k === 1 } : null;
}

/** Keyed, so a copy of the table does not give away its six-digit codes. */
export function codeDigest(rootKey: string, ticketId: string, code: string): string {
  return createHmac("sha256", keyFrom(rootKey, "code"))
    .update(`${ticketId}|${code}`)
    .digest("base64url");
}

export function isCodeFor(
  rootKey: string,
  ticketId: string,
  code: string,
  digest: string,
): boolean {
  const given = Buffer.from(codeDigest(rootKey, ticketId, code));
  const kept = Buffer.from(digest);
  return given.length === kept.length && timingSafeEqual(given, kept);
}
