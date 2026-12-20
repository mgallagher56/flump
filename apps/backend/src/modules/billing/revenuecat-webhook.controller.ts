import type { RevenueCatWebhookResponse } from "@flump/api-contract";
import { Controller, Headers, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { PublicWebhook } from "../../auth/public-webhook";
import { RevenueCatWebhookService } from "./revenuecat-webhook.service";

/**
 * RevenueCat's deliveries are few (one per store purchase event), so the route keeps the default
 * per-IP ceiling rather than the Stripe webhook's raised one.
 */
@Controller()
export class RevenueCatWebhookController {
  constructor(private readonly webhookService: RevenueCatWebhookService) {}

  @Post("webhooks/revenuecat")
  @HttpCode(200)
  @PublicWebhook(
    "RevenueCat webhook authenticated by a constant-time check of the shared Authorization header secret",
  )
  async handleRevenueCatWebhook(
    @Req() req: Request,
    @Headers("authorization") authorization?: string | Array<string>,
  ): Promise<RevenueCatWebhookResponse> {
    return this.webhookService.handleWebhook(req.body, authorization);
  }
}
