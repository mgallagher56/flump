/**
 * Flump's own email (approved 20 December 2026). Until then WorkOS sent the sign-in mail and Stripe
 * the receipts; this port sends the mail that is Flump's to send, starting with legal change
 * notices. A message holds personal data (the address): never log it, nor the provider's key.
 */

/** The injection token for the one mailer of the process. */
export const MAILER = "MAILER";

export interface MailMessage {
  /** One recipient address. Personal data: never logged. */
  to: string;
  subject: string;
  /** The plain text body. Every message has one. */
  text: string;
  /** The same message as simple HTML. */
  html: string;
  /**
   * The same key for every attempt at the same message, so a retry after a timeout or a crash does
   * not send it twice (the provider keeps a key for 24 hours). At most 256 characters.
   */
  idempotencyKey: string;
  /**
   * Extra headers for the message itself, such as `List-Unsubscribe` (RFC 8058). A name or value
   * holding a line break is refused before anything is sent (assertSafeMailHeaders).
   */
  headers?: Record<string, string>;
}

/**
 * Refuses a header name or value that holds CR or LF (header injection), or an empty name, with a
 * MailError `rejected`: the message is malformed, so every other message built the same way would
 * be too and a batch must stop. Nothing about the header is put in the error.
 */
export function assertSafeMailHeaders(headers: Record<string, string> | undefined): void {
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (name.trim() === "" || /[\r\n]/.test(name) || /[\r\n]/.test(value)) {
      throw new MailError("rejected");
    }
  }
}

export interface Mailer {
  /** False when the environment names no provider: sending is off and nothing is attempted. */
  readonly configured: boolean;
  /** Sends one message. Resolves with the provider's message id; throws a MailError otherwise. */
  send(message: MailMessage): Promise<{ id: string }>;
}

/**
 * Why a send failed, in words that hold no personal data. `rate_limited` and `unavailable` may work
 * on a later try. `recipient_rejected`: the provider refused this one address; other messages can
 * still go. `rejected`: the provider refused the send itself (a bad key, a domain not verified, a
 * malformed sender), so every other message would be refused too and a batch must stop.
 */
export type MailErrorKind =
  | "not_configured"
  | "rate_limited"
  | "recipient_rejected"
  | "rejected"
  | "unavailable";

export class MailError extends Error {
  override readonly name = "MailError";
  constructor(
    readonly kind: MailErrorKind,
    /** The provider's HTTP status, when there was one. */
    readonly status?: number,
  ) {
    super(`Mail not sent: ${kind}${status === undefined ? "" : ` (${status})`}`);
  }
}

/** The mailer when RESEND_API_KEY or MAIL_FROM is unset: says so, and refuses every send. */
export class DisabledMailer implements Mailer {
  readonly configured = false;

  async send(): Promise<{ id: string }> {
    throw new MailError("not_configured");
  }
}

/** Keeps every message in memory, for tests. `failWith` makes the next sends throw. */
export class InMemoryMailer implements Mailer {
  readonly configured = true;
  readonly sent: Array<MailMessage> = [];
  failWith: MailError | null = null;
  private readonly byKey = new Map<string, string>();

  async send(message: MailMessage): Promise<{ id: string }> {
    assertSafeMailHeaders(message.headers);
    if (this.failWith) {
      throw this.failWith;
    }
    // As the provider does: the same key sends nothing new and answers with the first message's id.
    const known = this.byKey.get(message.idempotencyKey);
    if (known) {
      return { id: known };
    }
    const id = `mem_${this.sent.length + 1}`;
    this.sent.push(message);
    this.byKey.set(message.idempotencyKey, id);
    return { id };
  }
}
