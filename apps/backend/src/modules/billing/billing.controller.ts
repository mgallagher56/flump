import type {
  BillingSessionUrlResponse,
  ChangeToTwoRequest,
  CreateCheckoutRequest,
  EntitlementsResponse,
} from "@flump/api-contract";
import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RateLimit } from "../../security/rate-limit.decorator";
import { BillingService } from "./billing.service";

@Controller()
@UseGuards(AuthGuard)
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get("me/entitlements")
  @HttpCode(200)
  async getEntitlements(@Req() req: AuthenticatedRequest): Promise<EntitlementsResponse> {
    return this.billingService.getEntitlements(req.user.id);
  }

  @Post("billing/checkout")
  @HttpCode(200)
  @RateLimit("billing")
  async createCheckout(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateCheckoutRequest,
  ): Promise<BillingSessionUrlResponse> {
    return this.billingService.createCheckoutSession(req.user.id, body.plan, body.people);
  }

  @Post("billing/change-to-two")
  @HttpCode(200)
  @RateLimit("billing")
  async createChangeToTwo(
    @Req() req: AuthenticatedRequest,
    @Body() body: ChangeToTwoRequest,
  ): Promise<BillingSessionUrlResponse> {
    return this.billingService.createChangeToTwoSession(req.user.id, body.plan);
  }

  @Post("billing/portal")
  @HttpCode(200)
  @RateLimit("billing")
  async createPortal(@Req() req: AuthenticatedRequest): Promise<BillingSessionUrlResponse> {
    return this.billingService.createPortalSession(req.user.id);
  }
}
