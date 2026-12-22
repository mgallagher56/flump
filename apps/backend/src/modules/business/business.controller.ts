import { RECEIPT_FILENAME_HEADER } from "@flump/api-contract";
import type {
  BusinessCostRemovedResponse,
  BusinessCostResponse,
  BusinessOverviewResponse,
  BusinessPaymentRemovedResponse,
  BusinessPaymentResponse,
  BusinessResponse,
  RepayBusinessPaymentsRequest,
  RepayBusinessPaymentsResponse,
  SaveBusinessCostRequest,
  SaveBusinessPaymentRequest,
  SaveBusinessRequest,
} from "@flump/api-contract";
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { expectedVersion, setEtag } from "../../contract/etag";
import { receiptDownload } from "../../receipts/receipt-files";
import { RateLimit } from "../../security/rate-limit.decorator";
import { BusinessService } from "./business.service";

/** What a person's company pays for, and what was paid. Every call is about the caller's own business only. */
@Controller()
@UseGuards(AuthGuard)
export class BusinessController {
  constructor(private readonly business: BusinessService) {}

  @Get("business")
  @HttpCode(200)
  get(@Req() req: AuthenticatedRequest): Promise<BusinessOverviewResponse> {
    return this.business.get(req.user.id);
  }

  @Put("business")
  @HttpCode(200)
  async save(
    @Req() req: AuthenticatedRequest,
    @Body() body: SaveBusinessRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessResponse> {
    const result = await this.business.save(req.user.id, body, expectedVersion(ifMatch));
    setEtag(res, result.business.updatedAt);
    return result;
  }

  @Post("business/costs")
  @HttpCode(201)
  addCost(
    @Req() req: AuthenticatedRequest,
    @Body() body: SaveBusinessCostRequest,
  ): Promise<BusinessCostResponse> {
    return this.business.addCost(req.user.id, body);
  }

  @Patch("business/costs/:id")
  @HttpCode(200)
  async updateCost(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SaveBusinessCostRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessCostResponse> {
    const result = await this.business.updateCost(req.user.id, id, body, expectedVersion(ifMatch));
    setEtag(res, result.cost.updatedAt);
    return result;
  }

  @Delete("business/costs/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  deleteCost(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<BusinessCostRemovedResponse> {
    return this.business.deleteCost(req.user.id, id);
  }

  @Post("business/payments")
  @HttpCode(201)
  addPayment(
    @Req() req: AuthenticatedRequest,
    @Body() body: SaveBusinessPaymentRequest,
  ): Promise<BusinessPaymentResponse> {
    return this.business.addPayment(req.user.id, body);
  }

  @Post("business/payments/repaid")
  @HttpCode(200)
  repayPayments(
    @Req() req: AuthenticatedRequest,
    @Body() body: RepayBusinessPaymentsRequest,
  ): Promise<RepayBusinessPaymentsResponse> {
    return this.business.repayPayments(req.user.id, body);
  }

  @Patch("business/payments/:id")
  @HttpCode(200)
  async updatePayment(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SaveBusinessPaymentRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessPaymentResponse> {
    const expected = expectedVersion(ifMatch);
    const result = await this.business.updatePayment(req.user.id, id, body, expected);
    setEtag(res, result.payment.updatedAt);
    return result;
  }

  @Delete("business/payments/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  deletePayment(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<BusinessPaymentRemovedResponse> {
    return this.business.deletePayment(req.user.id, id);
  }

  /** Streams the receipt as an attachment, checked again first, as a tax record's is. */
  @Get("business/payments/:id/receipt")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Content-Security-Policy", "sandbox; default-src 'none'")
  @RateLimit("receiptRead")
  async getReceipt(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<StreamableFile> {
    return receiptDownload(await this.business.readReceipt(req.user.id, id));
  }

  /** Stores the receipt sent as the raw body, its name in X-Receipt-Filename. */
  @Put("business/payments/:id/receipt")
  @HttpCode(200)
  @RateLimit("receiptWrite")
  async uploadReceipt(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
    @Headers("content-type") contentType?: string,
    @Headers(RECEIPT_FILENAME_HEADER.toLowerCase()) filenameHeader?: string,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessPaymentResponse> {
    const result = await this.business.uploadReceipt(req.user.id, id, {
      body,
      contentType,
      filenameHeader,
      expected: expectedVersion(ifMatch),
    });
    setEtag(res, result.payment.updatedAt);
    return result;
  }

  @Delete("business/payments/:id/receipt")
  @HttpCode(200)
  @RateLimit("destructive")
  deleteReceipt(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<BusinessPaymentResponse> {
    return this.business.deleteReceipt(req.user.id, id);
  }
}
