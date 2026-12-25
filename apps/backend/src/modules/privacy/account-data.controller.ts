import { DeleteUserRequest } from "@flump/api-contract";
import type { AccountExportSummaryResponse, DeleteUserResponse } from "@flump/api-contract";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Logger,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { AllowErasedAccount } from "../../auth/erased-account";
import { assertRecentLogin } from "../../auth/recent-login";
import { AllowWithoutTerms } from "../../auth/terms-acceptance";
import { safeErrorSummary } from "../../common/log-safe";
import { RateLimit } from "../../security/rate-limit.decorator";
import { USER_DATA } from "../../user-data/user-data";
import type { UserData } from "../../user-data/user-data";
import { AccountDeletionService } from "./account-deletion.service";
import { AccountExportService, csvExportFileName, exportFileName } from "./account-export.service";

/** Deleting an account and downloading what it holds (BE-04), whatever the product. */
@Controller()
@UseGuards(AuthGuard)
export class AccountDataController {
  private readonly logger = new Logger(AccountDataController.name);

  constructor(
    private readonly accountDeletion: AccountDeletionService,
    private readonly accountExport: AccountExportService,
    @Inject(USER_DATA) private readonly userData: Pick<UserData, "export">,
  ) {}

  /**
   * Erases the account (BE-04): every stored row, then the WorkOS login. The typed phrase is
   * checked here as well as by the contract interceptor, then the recent-login check.
   *
   * Answers 200 in both outcomes. `identity_pending` means the data is gone but removing the login
   * failed: it is not an error the person must act on differently, and the same request repeated
   * later is idempotent (nothing left to delete, the tombstone is found, WorkOS is retried). A 5xx
   * would invite clients to treat the erasure as not having happened.
   *
   * Deleting the WorkOS user ends its WorkOS sessions; the web app clears its own session cookie.
   */
  @Delete("user-profile")
  @AllowErasedAccount()
  @AllowWithoutTerms(
    "a person who does not agree to the terms must be able to delete their account",
  )
  @HttpCode(200)
  @RateLimit("destructive")
  async deleteUser(
    @Req() req: AuthenticatedRequest,
    @Body() body: DeleteUserRequest,
  ): Promise<DeleteUserResponse> {
    const confirmation = (body as { confirmation?: unknown } | null)?.confirmation;
    if (!DeleteUserRequest.shape.confirmation.safeParse(confirmation).success) {
      throw new BadRequestException("Type DELETE to confirm.");
    }
    assertRecentLogin(req.user);
    return this.accountDeletion.deleteAccount(req.user.id);
  }

  /**
   * The caller's data export (BE-04, H9): one JSON document, streamed as a download. Never cached.
   * Once the first byte is sent the status is 200; a failure after that ends the response early,
   * so the client gets a truncated (invalid) JSON document rather than a partial one that parses.
   * The `user.exported` audit row is written before the first byte: if that write fails the
   * request fails with the standard error before streaming starts, so no export is delivered
   * without a record. A record may exist for an export that then failed mid-stream; never the
   * reverse.
   */
  @Get("user-profile/export")
  @AllowWithoutTerms(
    "a person who does not agree to the terms must be able to get a copy of their data",
  )
  @RateLimit("dataExport")
  @HttpCode(200)
  async exportData(@Req() req: AuthenticatedRequest, @Res() res: Response): Promise<void> {
    const now = new Date();
    await this.streamExport(res, "application/json; charset=utf-8", exportFileName(now), (write) =>
      this.accountExport.writeExport(req.user.id, write, now),
    );
  }

  /**
   * Whether the caller has anything to export beyond the bare account record: the terms screen
   * offers "Download your data" only then. Outside the terms gate like the export itself; a
   * signed-in session is still required. Only the caller's own rows, a bare boolean.
   */
  @Get("user-profile/export/summary")
  @AllowWithoutTerms(
    "a person who does not agree to the terms is offered a copy of their data only when there is one",
  )
  @RateLimit("dataExportSummary")
  @HttpCode(200)
  async exportSummary(@Req() req: AuthenticatedRequest): Promise<AccountExportSummaryResponse> {
    return { hasData: await this.accountExport.hasExportableData(req.user.id) };
  }

  /**
   * The caller's data export as RFC 4180 CSV with formula-injection protection (E19 portability).
   * Streams all sections by default, or a single section when `?section=<key>` is provided.
   * Writes the `user.exported` audit row before the first byte.
   */
  @Get("user-profile/export/csv")
  @AllowWithoutTerms(
    "a person who does not agree to the terms must be able to get a copy of their data",
  )
  @RateLimit("dataExport")
  @HttpCode(200)
  async exportCsv(
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
    @Query("section") section?: string,
  ): Promise<void> {
    const wanted = section === "" ? undefined : section;
    if (wanted !== undefined && !this.userData.export.sections.includes(wanted)) {
      throw new BadRequestException("Unknown export section.");
    }
    const now = new Date();
    await this.streamExport(
      res,
      "text/csv; charset=utf-8",
      csvExportFileName(now, wanted),
      (write) => this.accountExport.writeCsvExport(req.user.id, write, { section: wanted }),
    );
  }

  private async streamExport(
    res: Response,
    contentType: string,
    filename: string,
    run: (write: (chunk: string) => Promise<void>) => Promise<void>,
  ): Promise<void> {
    res.status(200);
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const write = (chunk: string) =>
      new Promise<void>((resolve, reject) => {
        if (res.destroyed) {
          reject(new Error("client closed the export"));
          return;
        }
        if (res.write(chunk, "utf8")) {
          resolve();
          return;
        }
        const onDrain = () => {
          res.off("close", onClose);
          resolve();
        };
        const onClose = () => {
          res.off("drain", onDrain);
          reject(new Error("client closed the export"));
        };
        res.once("drain", onDrain);
        res.once("close", onClose);
      });
    try {
      await run(write);
      res.end();
    } catch (error) {
      this.logger.warn(`Export failed: ${safeErrorSummary(error)}`);
      if (!res.headersSent) {
        res.removeHeader("Content-Disposition");
        // Thrown so the exception filter answers in the shared error envelope (BE-09).
        throw new ServiceUnavailableException("We could not prepare your download. Try again.");
      } else {
        res.destroy();
      }
    }
  }
}
