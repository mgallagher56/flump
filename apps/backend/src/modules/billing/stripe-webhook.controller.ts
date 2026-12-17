import type { StripeWebhookResponse } from "@flump/api-contract";
import { Controller, Headers, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { PublicWebhook } from "../../auth/public-webhook";
import { RateLimit } from "../../security/rate-limit.decorator";
import { StripeWebhookService } from "./stripe-webhook.service";

@Controller()
export class StripeWebhookController {
  constructor(private readonly webhookService: StripeWebhookService) {}

  @Post("webhooks/stripe")
  @HttpCode(200)
  @RateLimit("stripeWebhook")
  @PublicWebhook(
    "Stripe webhook authenticated via Stripe-Signature HMAC verification on the raw request body",
  )
  async handleStripeWebhook(
    @Req() req: Request,
    @Headers("stripe-signature") signature?: string | Array<string>,
  ): Promise<StripeWebhookResponse> {
    return this.webhookService.handleWebhook(req.body, signature);
  }
}
