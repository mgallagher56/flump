import {
  AcceptTermsRequest,
  ConfirmEmailChangeRequest,
  DeleteUserRequest,
  LegalDocumentKey,
  ResetFinancialDataRequest,
  StartEmailChangeRequest,
} from "@flump/api-contract";
import type {
  AcceptTermsResponse,
  AccountExportKey,
  AccountExportSummaryResponse,
  ConfirmEmailChangeResponse,
  DeleteUserResponse,
  LegalDocumentResponse,
  StartEmailChangeResponse,
  TermsStatusResponse,
  UpdateChecklistRequest,
  UpdateProfileRequest,
  UserEmailResponse,
} from "@flump/api-contract";
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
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
import { PlanService } from "../../billing/plan.service";
import { safeErrorSummary } from "../../common/log-safe";
import { expectedVersion, setEtag } from "../../contract/etag";
import { featureDisabledException } from "../../features/feature-gate.interceptor";
import { FeatureStatesService } from "../../features/feature-states.service";
import { RateLimit } from "../../security/rate-limit.decorator";
import { AccountDeletionService } from "../privacy/account-deletion.service";
import {
  AccountExportService,
  csvExportFileName,
  exportFileName,
} from "../privacy/account-export.service";
import { isAccountExportKey } from "../privacy/flump-user-data";
import { EmailChangeService } from "./email-change.service";
import { legalDocumentResponse } from "./legal-documents";
import { PayHistoryService } from "./pay-history.service";
import { TermsAcceptanceService, TermsVersionMismatchError } from "./terms-acceptance.service";
import { UserProfileService } from "./user-profile.service";
import type { ProfileView, ResetFinancialDataResult } from "./user-profile.service";

@Controller()
@UseGuards(AuthGuard)
export class UserProfileController {
  private readonly logger = new Logger(UserProfileController.name);
  /** Plain, required injection (BE-13, audit M19): Nest fails at boot when a provider is missing. */
  constructor(
    private readonly userProfileService: UserProfileService,
    private readonly accountDeletion: AccountDeletionService,
    private readonly accountExport: AccountExportService,
    private readonly termsAcceptance: TermsAcceptanceService,
    private readonly emailChange: EmailChangeService,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
    @Inject(PayHistoryService)
    private readonly payHistory: Pick<PayHistoryService, "hasLine">,
    @Inject(PlanService)
    private readonly plan: Pick<PlanService, "requirePlus">,
  ) {}

  /** Added here, not in the service, whose profile the AI tools and the household read too. */
  private async withPayLine(userId: string, profile: ProfileView) {
    return { ...profile, hasPayLine: await this.payHistory.hasLine(userId, profile) };
  }

  /**
   * Home's charts need their area open, and charts of the person's own need Flump Plus. Clearing
   * either never does.
   */
  private async assertMayChangeHomeCharts(
    userId: string,
    { homeCharts, homeDefaultCharts }: UpdateProfileRequest,
  ): Promise<void> {
    if (homeCharts == null && homeDefaultCharts == null) {
      return;
    }
    if (!(await this.features.isEnabled("homeCharts", userId))) {
      throw featureDisabledException();
    }
    if (homeCharts != null) {
      await this.plan.requirePlus(userId);
    }
  }

  @Get("user-profile")
  @HttpCode(200)
  async getUserProfile(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<ProfileView & { hasPayLine: boolean }> {
    const profile = await this.userProfileService.getProfile(req.user.id, req.user?.email);
    setEtag(res, profile.updatedAt);
    return this.withPayLine(req.user.id, profile);
  }

  /**
   * Resolves the caller's sign-in email for Profile and Settings > Security (WorkOS, else the token's claim).
   * Always answers 200 with `{ email: string | null }`.
   */
  @Get("user-profile/email")
  @HttpCode(200)
  @RateLimit("accountEmail")
  async getUserEmail(@Req() req: AuthenticatedRequest): Promise<UserEmailResponse> {
    const email = await this.userProfileService.getEmail(req.user.id, req.user.email);
    return { email };
  }

  @Patch("user-profile")
  @HttpCode(200)
  async updateUserProfile(
    @Req() req: AuthenticatedRequest,
    @Body() updateData: UpdateProfileRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<ProfileView & { hasPayLine: boolean }> {
    // Choosing a tax pot, or what it covers, needs its area open; clearing either never does.
    if (
      (updateData.taxPotAccountId != null || updateData.taxPotPaymentsOnAccount === true) &&
      !(await this.features.isEnabled("taxPot", req.user.id))
    ) {
      throw featureDisabledException();
    }
    await this.assertMayChangeHomeCharts(req.user.id, updateData);
    // `If-Match` makes the update conditional (412 when stale, BE-09); the answer carries the ETag.
    const profile = await this.userProfileService.updateProfile(
      req.user.id,
      updateData,
      req.user?.email,
      expectedVersion(ifMatch),
    );
    setEtag(res, profile.updatedAt);
    return this.withPayLine(req.user.id, profile);
  }

  /** Takes no body: the reset goes to the caller's own email. */
  @Post("user-profile/send-password-reset")
  @HttpCode(200)
  @RateLimit("credential")
  async sendPasswordReset(@Req() req: AuthenticatedRequest): Promise<{ success: true }> {
    return this.userProfileService.sendPasswordReset(req.user.id);
  }

  /**
   * Has a code emailed to the address the person wants to sign in with. Needs a recent sign-in, so
   * someone at an open browser cannot take the account over.
   */
  @Post("user-profile/email-change")
  @HttpCode(200)
  @RateLimit("emailChangeStart")
  async startEmailChange(
    @Req() req: AuthenticatedRequest,
    @Body() body: StartEmailChangeRequest,
  ): Promise<StartEmailChangeResponse> {
    // Parsed here as well as by the contract interceptor, for when enforcement is off.
    const parsed = StartEmailChangeRequest.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException("Enter a full email address.");
    }
    assertRecentLogin(req.user);
    return this.emailChange.start(req.user.id, parsed.data.newEmail);
  }

  /**
   * Makes the change with the code, and tells the old address. No recent sign-in check: the code
   * exists only because `startEmailChange` passed one, and finding it must not take a second.
   */
  @Post("user-profile/email-change/confirm")
  @HttpCode(200)
  @RateLimit("emailChangeConfirm")
  async confirmEmailChange(
    @Req() req: AuthenticatedRequest,
    @Body() body: ConfirmEmailChangeRequest,
  ): Promise<ConfirmEmailChangeResponse> {
    const parsed = ConfirmEmailChangeRequest.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException("Enter the code from the email.");
    }
    return this.emailChange.confirm(req.user.id, parsed.data.code);
  }

  /**
   * Destructive: the body must carry the typed confirmation phrase. Checked here as well as by
   * the contract interceptor, so the reset stays guarded even when contract enforcement is off
   * (allowed outside production only).
   */
  @Post("user-profile/reset-financial-data")
  @HttpCode(200)
  @RateLimit("destructive")
  async resetFinancialData(
    @Req() req: AuthenticatedRequest,
    @Body() body: ResetFinancialDataRequest,
  ): Promise<ResetFinancialDataResult> {
    const confirmation = (body as { confirmation?: unknown } | null)?.confirmation;
    if (!ResetFinancialDataRequest.shape.confirmation.safeParse(confirmation).success) {
      throw new BadRequestException("Type RESET to confirm.");
    }
    assertRecentLogin(req.user);
    return this.userProfileService.resetFinancialData(req.user.id, req.user?.email);
  }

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
    let validatedSection: AccountExportKey | undefined;
    if (section !== undefined && section !== "") {
      if (!isAccountExportKey(section)) {
        throw new BadRequestException("Unknown export section.");
      }
      validatedSection = section;
    }
    const now = new Date();
    await this.streamExport(
      res,
      "text/csv; charset=utf-8",
      csvExportFileName(now, validatedSection),
      (write) =>
        this.accountExport.writeCsvExport(req.user.id, write, { section: validatedSection }),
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

  /**
   * Whether the caller must agree to the terms of use before using Flump, and the versions of the
   * terms and the privacy notice to show (terms acceptance): the newest, except that someone who
   * must only read a new privacy notice keeps the terms they agreed to. Reachable without agreeing,
   * as it is how the web and mobile apps learn what to show.
   */
  @Get("user-profile/terms-acceptance")
  @AllowWithoutTerms("the acceptance screen reads what to show before the person has agreed")
  @HttpCode(200)
  async termsStatus(@Req() req: AuthenticatedRequest): Promise<TermsStatusResponse> {
    return this.termsAcceptance.status(req.user.id);
  }

  /**
   * The words of the terms of use or the privacy notice, for the phone app to show: the newest
   * version, the text the website's page carries. The same for everybody.
   */
  @Get("user-profile/legal-documents/:document")
  @AllowWithoutTerms("a person reads the documents before they agree")
  @HttpCode(200)
  legalDocument(@Param("document") document: string): LegalDocumentResponse {
    // Checked here as well as by the contract interceptor, as `acceptTerms` checks its body.
    const key = LegalDocumentKey.safeParse(document);
    if (!key.success) {
      throw new NotFoundException("Not found");
    }
    return legalDocumentResponse(key.data);
  }

  /**
   * Records that the caller agreed to the terms of use, with the privacy notice shown (information,
   * not consent). The versions sent must be the pair GET answers for this caller now (which may
   * be newer terms agreed early), by the server's date: 409 `terms_version_mismatch` otherwise, so a client showing other pages re-reads
   * them rather than recording what it did not show. 200 either way it records (idempotent per
   * pair; `recorded` says whether this call wrote the row). Default write rate limit, as for the
   * other profile writes.
   */
  @Post("user-profile/terms-acceptance")
  @AllowWithoutTerms("this is how a person who has not agreed records their agreement")
  @HttpCode(200)
  async acceptTerms(
    @Req() req: AuthenticatedRequest,
    @Body() body: AcceptTermsRequest,
  ): Promise<AcceptTermsResponse> {
    // Checked here as well as by the contract interceptor, so a malformed body is still refused
    // when contract enforcement is off (allowed outside production only).
    const parsed = AcceptTermsRequest.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException("Send the versions of the terms and privacy notice you read.");
    }
    try {
      return await this.termsAcceptance.accept(req.user.id, parsed.data);
    } catch (error) {
      if (error instanceof TermsVersionMismatchError) {
        throw new ConflictException({
          code: "terms_version_mismatch",
          message: "The terms or privacy notice have changed. Reload to read the current versions.",
        });
      }
      throw error;
    }
  }

  @Patch("user-profile/checklist")
  @HttpCode(200)
  async updateChecklist(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateChecklistRequest,
  ): Promise<ProfileView> {
    return this.userProfileService.updateChecklist(req.user.id, body, req.user?.email);
  }
}
