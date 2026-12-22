import type { ResendWebhookResponse } from "@flump/api-contract";
import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { resendWebhookSecret } from "./news-emails.config";
import { recordContactGone, recordResendUnsubscribe } from "./news-store";
import { resendSignatureMatches } from "./resend-signature";
import type { SignatureHeaders } from "./resend-signature";

const Event = z.object({ type: z.string(), created_at: z.coerce.date(), data: z.unknown() });
const ContactData = z.object({ id: z.string(), unsubscribed: z.boolean() });

const invalidPayload = () =>
  new BadRequestException({ code: "validation_failed", message: "Invalid webhook payload." });

function parseBody<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw invalidPayload();
  }
  return parsed.data;
}

function eventOf(body: Buffer): z.output<typeof Event> {
  let json: unknown;
  try {
    json = JSON.parse(body.toString("utf8"));
  } catch {
    throw invalidPayload();
  }
  return parseBody(Event, json);
}

/**
 * Resend's webhook: somebody used an email's unsubscribe link or button. Only ever takes people off
 * the list. A repeated or late delivery is harmless, so no record of deliveries is kept: each
 * applies only to a person who has not joined again since. NewsEmailsSync's regular comparison
 * finds what a lost delivery would have said.
 */
@Injectable()
export class ResendWebhookService {
  constructor(@Inject(DataSource) private readonly dataSource: Pick<DataSource, "query">) {}

  async handle(body: unknown, headers: SignatureHeaders): Promise<ResendWebhookResponse> {
    const secret = resendWebhookSecret(process.env);
    if (!secret) {
      throw new ServiceUnavailableException({
        code: "service_unavailable",
        message: "The Resend webhook is not set up.",
      });
    }
    if (!Buffer.isBuffer(body)) {
      throw invalidPayload();
    }
    if (!resendSignatureMatches(body, headers, secret)) {
      throw new UnauthorizedException({
        code: "unauthorized",
        message: "Invalid webhook signature.",
      });
    }
    const event = eventOf(body);
    if (event.type === "contact.updated") {
      const contact = parseBody(ContactData, event.data);
      if (contact.unsubscribed) {
        await recordResendUnsubscribe(this.dataSource, contact.id, event.created_at);
      }
    } else if (event.type === "contact.deleted") {
      const contact = parseBody(ContactData.pick({ id: true }), event.data);
      await recordContactGone(this.dataSource, contact.id, event.created_at);
    }
    return { received: true };
  }
}
