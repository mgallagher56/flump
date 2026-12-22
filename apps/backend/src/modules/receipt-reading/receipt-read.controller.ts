import type { ReadReceiptResponse, ReceiptReadingStatusResponse } from "@flump/api-contract";
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RateLimit } from "../../security/rate-limit.decorator";
import { ReceiptReadService } from "./receipt-read.service";

/**
 * Reading a receipt with AI. Behind the AuthGuard, which takes signed-in WorkOS sessions only, so an
 * AI connection token is refused with 401. Reading is behind the `receiptReading` flag
 * (FeatureGateInterceptor); the status and turning it off are not, so the way out stays open.
 */
@Controller()
@UseGuards(AuthGuard)
export class ReceiptReadController {
  constructor(private readonly receipts: ReceiptReadService) {}

  /** The receipt file is the raw body, as for `PUT tax-records/:id/receipt`. Nothing is saved. */
  @Post("tax-records/read-receipt")
  @HttpCode(200)
  @RateLimit("receiptScan")
  read(
    @Req() req: AuthenticatedRequest,
    @Query() query: unknown,
    @Body() body: unknown,
    @Headers("content-type") contentType?: string,
  ): Promise<ReadReceiptResponse> {
    return this.receipts.read(req.user.id, { query, body, contentType });
  }

  @Get("receipt-reading/status")
  @HttpCode(200)
  status(@Req() req: AuthenticatedRequest): Promise<ReceiptReadingStatusResponse> {
    return this.receipts.status(req.user.id);
  }

  @Put("me/receipt-reading-consent")
  @HttpCode(200)
  setConsent(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ): Promise<ReceiptReadingStatusResponse> {
    return this.receipts.setConsent(req.user.id, body);
  }
}
