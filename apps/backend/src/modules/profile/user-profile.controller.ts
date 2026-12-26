import {
  AcceptTermsRequest,
  ConfirmEmailChangeRequest,
  LegalDocumentKey,
  ResetFinancialDataRequest,
  StartEmailChangeRequest,
} from "@flump/api-contract";
import type {
  AcceptTermsResponse,
  ConfirmEmailChangeResponse,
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
  Get,
  Headers,
  HttpCode,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { assertRecentLogin } from "../../auth/recent-login";
import { AllowWithoutTerms } from "../../auth/terms-acceptance";
import { PlanService } from "../../billing/plan.service";
import { safeErrorSummary } from "../../common/log-safe";
import { expectedVersion, setEtag } from "../../contract/etag";
import { featureDisabledException } from "../../features/feature-gate.interceptor";
import { FeatureStatesService } from "../../features/feature-states.service";
import { RateLimit } from "../../security/rate-limit.decorator";
import { EmailChangeService } from "./email-change.service";
import { legalDocumentResponse } from "./legal-documents";
import { PayHistoryService } from "./pay-history.service";
import { TermsAcceptanceService, TermsVersionMismatchError } from "./terms-acceptance.service";
import { UserProfileService } from "./user-profile.service";
import type { ProfileView, ResetFinancialDataResult } from "./user-profile.service";

/** The person's own profile, with what only they are told about it. */
type OwnProfileView = ProfileView & { hasPayLine: boolean; plusLook: boolean };

@Controller()
@UseGuards(AuthGuard)
export class UserProfileController {
  private readonly logger = new Logger(UserProfileController.name);
  /** Plain, required injection (BE-13, audit M19): Nest fails at boot when a provider is missing. */
  constructor(
    private readonly userProfileService: UserProfileService,
    private readonly termsAcceptance: TermsAcceptanceService,
    private readonly emailChange: EmailChangeService,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
    @Inject(PayHistoryService)
    private readonly payHistory: Pick<PayHistoryService, "hasLine">,
    @Inject(PlanService)
    private readonly plan: Pick<PlanService, "requirePlus" | "getEntitlement">,
  ) {}

  /** Added here, not in the service, whose profile the AI tools and the household read too. */
  private async withExtras(userId: string, profile: ProfileView): Promise<OwnProfileView> {
    const [hasPayLine, plusLook] = await Promise.all([
      this.payHistory.hasLine(userId, profile),
      this.hasPlusLook(userId),
    ]);
    return { ...profile, hasPayLine, plusLook };
  }

  /** App colours open only once Flump Plus is on sale to the person: before that nobody has it. */
  private async appColoursOpen(userId: string): Promise<boolean> {
    return (
      (await this.features.isEnabled("appColours", userId)) &&
      (await this.features.isEnabled("plus", userId))
    );
  }

  /** Mint when it cannot be told: a look must never fail a read of the profile, or a saved change. */
  private async hasPlusLook(userId: string): Promise<boolean> {
    try {
      return (await this.appColoursOpen(userId)) && (await this.plan.getEntitlement(userId)).plus;
    } catch (error) {
      this.logger.warn(`Plus look not read: ${safeErrorSummary(error)}`);
      return false;
    }
  }

  /** A colour needs the area open and Flump Plus. Going back to mint never does. */
  private async assertMayChangeAppColour(
    userId: string,
    { appColour }: UpdateProfileRequest,
  ): Promise<void> {
    if (appColour == null) {
      return;
    }
    if (!(await this.appColoursOpen(userId))) {
      throw featureDisabledException();
    }
    await this.plan.requirePlus(userId);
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
  ): Promise<OwnProfileView> {
    const profile = await this.userProfileService.getProfile(req.user.id, req.user?.email);
    setEtag(res, profile.updatedAt);
    return this.withExtras(req.user.id, profile);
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
  ): Promise<OwnProfileView> {
    // Choosing a tax pot, or what it covers, needs its area open; clearing either never does.
    if (
      (updateData.taxPotAccountId != null || updateData.taxPotPaymentsOnAccount === true) &&
      !(await this.features.isEnabled("taxPot", req.user.id))
    ) {
      throw featureDisabledException();
    }
    await this.assertMayChangeHomeCharts(req.user.id, updateData);
    await this.assertMayChangeAppColour(req.user.id, updateData);
    // `If-Match` makes the update conditional (412 when stale, BE-09); the answer carries the ETag.
    const profile = await this.userProfileService.updateProfile(
      req.user.id,
      updateData,
      req.user?.email,
      expectedVersion(ifMatch),
    );
    setEtag(res, profile.updatedAt);
    return this.withExtras(req.user.id, profile);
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
   * Makes the change with the code, tells the old address and ends the other sessions. No recent sign-in check: the code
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
    return this.emailChange.confirm(req.user.id, parsed.data.code, req.user.sessionId);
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
  ): Promise<ResetFinancialDataResult & { profile: { plusLook: boolean } }> {
    const confirmation = (body as { confirmation?: unknown } | null)?.confirmation;
    if (!ResetFinancialDataRequest.shape.confirmation.safeParse(confirmation).success) {
      throw new BadRequestException("Type RESET to confirm.");
    }
    assertRecentLogin(req.user);
    const result = await this.userProfileService.resetFinancialData(req.user.id, req.user?.email);
    // The data is gone by now, so only what cannot fail is added (`hasPlusLook` never throws).
    const plusLook = await this.hasPlusLook(req.user.id);
    return { ...result, profile: { ...result.profile, plusLook } };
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
