import type { MailConfig } from "./mail.config";
import { assertSafeMailHeaders, MailError } from "./mailer";
import type { Mailer, MailMessage } from "./mailer";

/** Resend's send endpoint (https://resend.com/docs/api-reference/emails/send-email). */
export const RESEND_EMAILS_URL = "https://api.resend.com/emails";

/** How long one send may take before it counts as unavailable (and a retry is safe). */
const SEND_TIMEOUT_MS = 10_000;

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

/**
 * Whether a refusal is about the one address only: a 400 or 422 `validation_error` naming the `to`
 * field (https://resend.com/docs/api-reference/errors). Anything else (401 or 403 for a bad key or
 * a domain not verified, 422 for the sender or another field) would refuse every message, so the
 * caller stops. The body is read only to decide this: never logged or kept.
 */
function isRecipientRejection(status: number, body: unknown): boolean {
  if (status !== 400 && status !== 422) {
    return false;
  }
  if (typeof body !== "object" || body === null) {
    return false;
  }
  const name = "name" in body ? body.name : undefined;
  const message = "message" in body ? body.message : undefined;
  return name === "validation_error" && typeof message === "string" && message.includes("`to`");
}

/**
 * Sends through Resend's HTTPS API with plain fetch (no SDK: one POST is all Flump needs). The
 * Idempotency-Key header makes a retried send of the same message a no-op at Resend for 24 hours.
 * Errors carry the HTTP status only: never the response body, the address or the key.
 */
export class ResendMailer implements Mailer {
  readonly configured = true;

  constructor(
    private readonly config: MailConfig,
    private readonly fetchFn: Fetch = (input, init) => fetch(input, init),
  ) {}

  async send(message: MailMessage): Promise<{ id: string }> {
    // Before anything leaves: a line break in a header would let a value add headers of its own.
    assertSafeMailHeaders(message.headers);
    let res: Response;
    try {
      res = await this.fetchFn(RESEND_EMAILS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": message.idempotencyKey,
        },
        body: JSON.stringify({
          from: this.config.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
          // Resend's own `headers` field: custom headers on the email (List-Unsubscribe and the like).
          // Undefined when there are none, which JSON.stringify leaves out.
          headers:
            message.headers && Object.keys(message.headers).length > 0
              ? message.headers
              : undefined,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
    } catch {
      // A timeout or a network failure: the message may or may not have gone; the same key makes
      // the retry safe either way.
      throw new MailError("unavailable");
    }
    if (res.status === 429) {
      throw new MailError("rate_limited", 429);
    }
    if (res.status >= 500) {
      throw new MailError("unavailable", res.status);
    }
    if (res.status === 409) {
      // The same key with a different body, or the first send with that key still running.
      throw new MailError("unavailable", 409);
    }
    if (!res.ok) {
      const body: unknown = await res.json().catch(() => null);
      throw new MailError(
        isRecipientRejection(res.status, body) ? "recipient_rejected" : "rejected",
        res.status,
      );
    }
    const body: unknown = await res.json().catch(() => null);
    const id =
      typeof body === "object" && body !== null && "id" in body && typeof body.id === "string"
        ? body.id
        : "";
    return { id };
  }
}
