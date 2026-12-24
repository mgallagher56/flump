import { RECEIPT_DRIVE_FILE_ID_HEADER, RECEIPT_FILENAME_HEADER } from "@flump/api-contract";
import type {
  BulkCreateTaxRecordsRequest,
  BulkDeleteTaxRecordsRequest,
  BulkDeleteTaxRecordsResponse,
  CreateTaxRecordRequest,
  UpdateTaxRecordRequest,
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
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { expectedVersion, setEtag } from "../../contract/etag";
import { resolvePage, sendPage } from "../../contract/pagination";
import { receiptDownload } from "../../receipts/receipt-files";
import { RateLimit } from "../../security/rate-limit.decorator";
import { TaxService, toTaxRecordResponse as toResponse } from "./tax.service";
import type { TaxRecordResponse } from "./tax.service";

export { MAX_BULK_TAX_RECORDS, type TaxRecordResponse } from "./tax.service";

@Controller("tax-records")
@UseGuards(AuthGuard)
export class TaxController {
  constructor(private readonly taxService: TaxService) {}

  @Get()
  @HttpCode(200)
  async getTaxRecords(
    @Req() req: AuthenticatedRequest,
    @Query() query?: unknown,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<Array<TaxRecordResponse>> {
    // Keyset-paginated (BE-09): `?limit=&cursor=`, next cursor in X-Next-Cursor.
    const page = await this.taxService.listRecords(req.user.id, resolvePage(query, "tax"));
    return sendPage(res, page, toResponse);
  }

  @Get(":id")
  @HttpCode(200)
  async getTaxRecord(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<TaxRecordResponse> {
    const record = await this.taxService.getRecord(req.user.id, id);
    setEtag(res, record.updatedAt);
    return toResponse(record);
  }

  /** Streams the receipt bytes as an attachment; TaxService re-validates them first. */
  @Get(":id/receipt")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Content-Security-Policy", "sandbox; default-src 'none'")
  @RateLimit("receiptRead")
  async getReceipt(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<StreamableFile> {
    return receiptDownload(await this.taxService.readReceipt(req.user.id, id));
  }

  /**
   * Stores the receipt file sent as the raw body (Content-Type its type, the file name in
   * X-Receipt-Filename, and the Google Drive file id in X-Receipt-Drive-File-Id when it was picked
   * from Drive), replacing any the record had. Conditional on If-Match when sent.
   */
  @Put(":id/receipt")
  @HttpCode(200)
  @RateLimit("receiptWrite")
  async uploadReceipt(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
    @Headers("content-type") contentType?: string,
    @Headers(RECEIPT_FILENAME_HEADER.toLowerCase()) filenameHeader?: string,
    @Headers(RECEIPT_DRIVE_FILE_ID_HEADER.toLowerCase()) driveFileIdHeader?: string,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<TaxRecordResponse> {
    const saved = await this.taxService.uploadReceipt(req.user.id, id, {
      body,
      contentType,
      filenameHeader,
      driveFileIdHeader,
      expected: expectedVersion(ifMatch),
    });
    setEtag(res, saved.updatedAt);
    return toResponse(saved);
  }

  @Post("bulk")
  @HttpCode(201)
  @RateLimit("bulkWrite")
  async createBulkTaxRecords(
    @Req() req: AuthenticatedRequest,
    @Body() body: BulkCreateTaxRecordsRequest,
  ): Promise<Array<TaxRecordResponse>> {
    // Validation and the one-transaction write live in TaxService (audit M3).
    return this.taxService.createBulk(req.user.id, body);
  }

  @Post("bulk-delete")
  @HttpCode(200)
  @RateLimit("destructive")
  async deleteBulkTaxRecords(
    @Req() req: AuthenticatedRequest,
    @Body() body: BulkDeleteTaxRecordsRequest,
  ): Promise<BulkDeleteTaxRecordsResponse> {
    return this.taxService.deleteBulk(req.user.id, body);
  }

  @Post()
  @HttpCode(201)
  async createTaxRecord(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateTaxRecordRequest,
  ): Promise<TaxRecordResponse> {
    return this.taxService.createRecord(req.user.id, body);
  }

  @Patch(":id")
  @HttpCode(200)
  async updateTaxRecord(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: UpdateTaxRecordRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<TaxRecordResponse> {
    // `If-Match` makes the update conditional (412 when stale, BE-09); the answer carries the ETag.
    const saved = await this.taxService.updateRecord(
      req.user.id,
      id,
      body,
      expectedVersion(ifMatch),
    );
    setEtag(res, saved.updatedAt);
    return toResponse(saved);
  }

  @Delete(":id")
  @HttpCode(200)
  @RateLimit("destructive")
  async deleteTaxRecord(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<{ success: boolean }> {
    return this.taxService.deleteRecord(req.user.id, id);
  }
}
