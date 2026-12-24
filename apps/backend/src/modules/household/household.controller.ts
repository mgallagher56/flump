import type {
  AcceptHouseholdInvitationResponse,
  CreateHouseholdInvitationResponse,
  HouseholdBudgetResponse,
  HouseholdCheckInResponse,
  HouseholdChildBenefitChargeResponse,
  HouseholdDoneResponse,
  HouseholdInvitationPreviewResponse,
  HouseholdInvitationTokenRequest,
  HouseholdResponse,
  HouseholdRetirementResponse,
  HouseholdViewResponse,
  UpdateHouseholdIncomeComparisonSharingRequest,
  UpdateHouseholdIncomeComparisonSharingResponse,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementSharingResponse,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdRetirementTargetResponse,
  UpdateHouseholdAccountMatchRequest,
  UpdateHouseholdAccountMatchResponse,
  UpdateHouseholdSharedAccountPastRequest,
  UpdateHouseholdSharedAccountPastResponse,
  UpdateHouseholdSharedAccountRequest,
  UpdateHouseholdSharedAccountResponse,
  UpdateHouseholdSharedBudgetLineRequest,
  UpdateHouseholdSharedBudgetLineResponse,
} from "@flump/api-contract";
import { Body, Controller, Delete, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { assertRecentLogin, RecentLoginGuard } from "../../auth/recent-login";
import { RateLimit } from "../../security/rate-limit.decorator";
import { HouseholdService } from "./household.service";

/** Turning a sharing choice on needs a recent sign-in; anything else goes on to the service. */
function assertRecentLoginToShare(req: AuthenticatedRequest, on: unknown): void {
  if (on === true) {
    assertRecentLogin(req.user);
  }
}

/**
 * Households (E34 C3). With the household switch off, HouseholdGateMiddleware answers every route
 * here like a route that does not exist, before the guards run. Every route is the caller's own:
 * there is none to remove the other person, change their settings or read their data (G6).
 *
 * Whatever starts sharing (an invitation, joining, turning a sharing choice on) needs a sign-in from
 * the last 15 minutes, so someone who picks up a phone or computer left signed in cannot start it.
 * Whatever stops it (cancelling, leaving, turning a choice off) never asks.
 */
@Controller("household")
@UseGuards(AuthGuard)
export class HouseholdController {
  constructor(private readonly households: HouseholdService) {}

  @Get()
  @HttpCode(200)
  get(@Req() req: AuthenticatedRequest): Promise<HouseholdResponse> {
    return this.households.get(req.user.id);
  }

  /** Never logs the token. Rate limited per user (`householdInviteCreate`). */
  @Post("invitations")
  @HttpCode(201)
  @UseGuards(RecentLoginGuard)
  @RateLimit("householdInviteCreate")
  createInvitation(@Req() req: AuthenticatedRequest): Promise<CreateHouseholdInvitationResponse> {
    return this.households.createInvitation(req.user.id);
  }

  @Delete("invitations")
  @HttpCode(200)
  cancelInvitation(@Req() req: AuthenticatedRequest): Promise<HouseholdDoneResponse> {
    return this.households.cancelInvitation(req.user.id);
  }

  /** Strictly rate limited per user and per address, with accept (`householdInviteAccept`). */
  @Post("invitations/preview")
  @HttpCode(200)
  @RateLimit("householdInviteAccept")
  previewInvitation(
    @Req() req: AuthenticatedRequest,
    @Body() body: HouseholdInvitationTokenRequest,
  ): Promise<HouseholdInvitationPreviewResponse> {
    return this.households.previewInvitation(req.user.id, body?.token);
  }

  @Post("invitations/accept")
  @HttpCode(200)
  @UseGuards(RecentLoginGuard)
  @RateLimit("householdInviteAccept")
  acceptInvitation(
    @Req() req: AuthenticatedRequest,
    @Body() body: HouseholdInvitationTokenRequest,
  ): Promise<AcceptHouseholdInvitationResponse> {
    return this.households.acceptInvitation(req.user.id, body?.token);
  }

  @Post("leave")
  @HttpCode(200)
  leave(@Req() req: AuthenticatedRequest): Promise<HouseholdDoneResponse> {
    return this.households.leave(req.user.id);
  }

  /**
   * The caller's own account only: anyone else's id is the same 404 as a missing one (G2). The body
   * goes to the service as sent; a `shared` that is not a boolean is a 400 there, never an unshare.
   */
  @Post("shared-accounts")
  @HttpCode(200)
  updateSharedAccount(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateHouseholdSharedAccountRequest,
  ): Promise<UpdateHouseholdSharedAccountResponse> {
    assertRecentLoginToShare(req, body?.shared);
    return this.households.updateSharedAccount(req.user.id, body?.accountId, body?.shared);
  }

  /** An account the caller already shares only: this never starts sharing one. */
  @Post("shared-accounts/past-balances")
  @HttpCode(200)
  updateSharedAccountPast(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateHouseholdSharedAccountPastRequest,
  ): Promise<UpdateHouseholdSharedAccountPastResponse> {
    assertRecentLoginToShare(req, body?.includesPast);
    return this.households.updateSharedAccountPast(
      req.user.id,
      body?.accountId,
      body?.includesPast,
    );
  }

  @Get("view")
  @HttpCode(200)
  view(@Req() req: AuthenticatedRequest): Promise<HouseholdViewResponse> {
    return this.households.view(req.user.id);
  }

  /** The caller's own choice only. `shares` goes on as sent; anything but a boolean is a 400. */
  @Post("retirement-sharing")
  @HttpCode(200)
  updateRetirementSharing(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateHouseholdRetirementSharingRequest,
  ): Promise<UpdateHouseholdRetirementSharingResponse> {
    assertRecentLoginToShare(req, body?.shares);
    return this.households.updateRetirementSharing(req.user.id, body?.shares);
  }

  /** The caller's own household's target; `yearlyGbp` goes on as sent for the service to check. */
  @Post("retirement-target")
  @HttpCode(200)
  updateRetirementTarget(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateHouseholdRetirementTargetRequest,
  ): Promise<UpdateHouseholdRetirementTargetResponse> {
    return this.households.updateRetirementTarget(req.user.id, body?.yearlyGbp);
  }

  @Get("retirement")
  @HttpCode(200)
  retirement(@Req() req: AuthenticatedRequest): Promise<HouseholdRetirementResponse> {
    return this.households.retirement(req.user.id);
  }

  /** The caller's own choice only. `shares` goes on as sent; anything but a boolean is a 400. */
  @Post("income-comparison-sharing")
  @HttpCode(200)
  updateIncomeComparisonSharing(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateHouseholdIncomeComparisonSharingRequest,
  ): Promise<UpdateHouseholdIncomeComparisonSharingResponse> {
    assertRecentLoginToShare(req, body?.shares);
    return this.households.updateIncomeComparisonSharing(req.user.id, body?.shares);
  }

  @Get("child-benefit-charge")
  @HttpCode(200)
  childBenefitCharge(
    @Req() req: AuthenticatedRequest,
  ): Promise<HouseholdChildBenefitChargeResponse> {
    return this.households.childBenefitCharge(req.user.id);
  }
  /**
   * The caller's own line only: anyone else's id is the same 404 as a missing one (G2). The body
   * goes to the service as sent; a `shared` that is not a boolean is a 400 there, never an unshare.
   */
  @Post("shared-budget-lines")
  @HttpCode(200)
  updateSharedBudgetLine(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateHouseholdSharedBudgetLineRequest,
  ): Promise<UpdateHouseholdSharedBudgetLineResponse> {
    assertRecentLoginToShare(req, body?.shared);
    return this.households.updateSharedBudgetLine(req.user.id, body?.line, body?.shared);
  }

  @Get("budget")
  @HttpCode(200)
  budget(@Req() req: AuthenticatedRequest): Promise<HouseholdBudgetResponse> {
    return this.households.budget(req.user.id);
  }

  @Get("check-in")
  @HttpCode(200)
  checkIn(@Req() req: AuthenticatedRequest): Promise<HouseholdCheckInResponse> {
    return this.households.checkIn(req.user.id);
  }

  /** The caller's own joint account only: every refusal is the one 404 (G3). */
  @Post("account-matches")
  @HttpCode(200)
  updateAccountMatch(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateHouseholdAccountMatchRequest,
  ): Promise<UpdateHouseholdAccountMatchResponse> {
    return this.households.updateAccountMatch(req.user.id, body?.accountId, body?.ref);
  }
}
