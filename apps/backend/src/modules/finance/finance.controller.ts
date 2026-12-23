import type {
  AccountGoalRequest,
  ConnectBankRequest,
  CreateAccountRequest,
  CreateMortgageWithPropertyRequest,
  DeleteHomePairRequest,
  SaveHomePairRequest,
  UpdateAccountRequest,
} from "@flump/api-contract";
import { AccountDetailsOption } from "@flump/api-contract";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { expectedVersion, setEtag } from "../../contract/etag";
import { resolvePage, sendPage } from "../../contract/pagination";
import { featureDisabledException } from "../../features/feature-gate.interceptor";
import { FeatureStatesService } from "../../features/feature-states.service";
import { RateLimit } from "../../security/rate-limit.decorator";
import { toPublicAccount } from "./account-intake.service";
import { FinanceService } from "./finance.service";

/**
 * The `details` option of `GET /accounts` (system audit slice 9): `none`, `latest` or `all`, and
 * `all` when it is left out. The contract interceptor has already checked it in enforce mode; it
 * is checked again here so the rule holds in shadow or off mode, with the same 400.
 */
function resolveDetailsOption(query: unknown): AccountDetailsOption {
  const details =
    typeof query === "object" && query !== null && "details" in query ? query.details : undefined;
  if (details === undefined) {
    return "all";
  }
  const parsed = AccountDetailsOption.safeParse(details);
  if (parsed.success) {
    return parsed.data;
  }
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues: [
      {
        path: "query.details",
        code: "invalid_details",
        message: "must be one of none, latest, all",
      },
    ],
  });
}

/**
 * Bodies, params and query are typed from the contract (`z.infer` of the manifest schemas): the
 * contract interceptor replaces them with the parsed output before a handler runs (BE-09). Every
 * route names its success status, which must match the manifest (test/contract/http-status).
 */
@Controller()
@UseGuards(AuthGuard)
export class FinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly features: FeatureStatesService,
  ) {}

  // Lists are keyset-paginated (BE-09, M-API1): `?limit=&cursor=`, the next cursor in the
  // X-Next-Cursor header. `res` is absent when a unit test calls a handler directly.
  @Get("accounts")
  @HttpCode(200)
  async getAccounts(
    @Req() req: AuthenticatedRequest,
    @Query() query?: unknown,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const page = await this.financeService.listAccounts(
      req.user.id,
      resolvePage(query, "accounts"),
      resolveDetailsOption(query),
    );
    return sendPage(res, page, toPublicAccount);
  }

  @Get("account-details")
  @HttpCode(200)
  async getAccountDetails(
    @Req() req: AuthenticatedRequest,
    @Query() query?: unknown,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const page = await this.financeService.listAccountDetails(
      req.user.id,
      resolvePage(query, "accountDetails"),
    );
    return sendPage(res, page);
  }

  @Get("accounts/:id")
  @HttpCode(200)
  async getAccount(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const account = await this.financeService.getAccount(req.user.id, id);
    setEtag(res, account.updatedAt);
    return toPublicAccount(account);
  }

  @Get("accounts/:id/details")
  @HttpCode(200)
  async getAccountSpecificDetails(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Query() query?: unknown,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const page = await this.financeService.listAccountDetails(
      req.user.id,
      resolvePage(query, "accountDetails"),
      id,
    );
    return sendPage(res, page);
  }

  /**
   * The account routes save every kind, so they carry no rollout flag: one that would add a
   * mortgage asks here, as the route gate cannot see the body.
   */
  private async assertMortgageAreaOn(userId: string): Promise<void> {
    if (!(await this.features.isEnabled("mortgage", userId))) {
      throw featureDisabledException();
    }
  }

  @Post("accounts")
  @HttpCode(201)
  async createAccount(@Req() req: AuthenticatedRequest, @Body() body: CreateAccountRequest) {
    if (body.type === "Mortgage") {
      await this.assertMortgageAreaOn(req.user.id);
    }
    return toPublicAccount(await this.financeService.createAccount(req.user.id, body));
  }

  /** A mortgage and the property it is on, created and linked in one transaction (slice 4). */
  @Post("accounts/mortgage-with-property")
  @HttpCode(201)
  async createMortgageWithProperty(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateMortgageWithPropertyRequest,
  ) {
    const { mortgage, property } = await this.financeService.createMortgageWithProperty(
      req.user.id,
      body,
    );
    return { mortgage: toPublicAccount(mortgage), property: toPublicAccount(property) };
  }

  /**
   * A home and its mortgage saved together from the combined home form (owner, 10 December 2026:
   * "Two rows, one form"), in one transaction, each saved side at its version. A home is saved
   * whatever the Mortgage area's rollout flag says; a request with a mortgage in it is refused
   * whole while that area is off for the caller.
   */
  @Post("accounts/home-pair")
  @HttpCode(200)
  async saveHomePair(@Req() req: AuthenticatedRequest, @Body() body: SaveHomePairRequest) {
    if (body.mortgage !== undefined || body.otherMortgages?.length) {
      await this.assertMortgageAreaOn(req.user.id);
    }
    const { property, mortgage, otherMortgages } = await this.financeService.saveHomePair(
      req.user.id,
      body,
    );
    return {
      property: property ? toPublicAccount(property) : null,
      mortgage: mortgage ? toPublicAccount(mortgage) : null,
      // Absent when none were sent: JSON leaves an undefined key out.
      otherMortgages: otherMortgages?.map(toPublicAccount),
    };
  }

  /** A home and its mortgage deleted together, in one transaction. */
  @Post("accounts/home-pair/delete")
  @HttpCode(200)
  @RateLimit("destructive")
  async deleteHomePair(@Req() req: AuthenticatedRequest, @Body() body: DeleteHomePairRequest) {
    return this.financeService.deleteHomePair(req.user.id, body);
  }

  @Patch("accounts/:id")
  @HttpCode(200)
  async updateAccount(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: UpdateAccountRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    // An account turned into a mortgage is one added; other changes to a saved one stay open.
    if (body.type === "Mortgage") {
      await this.assertMortgageAreaOn(req.user.id);
    }
    // `If-Match` makes the update conditional (412 when stale); the answer carries the new ETag.
    const account = await this.financeService.updateAccount(
      req.user.id,
      id,
      body,
      expectedVersion(ifMatch),
    );
    setEtag(res, account.updatedAt);
    return toPublicAccount(account);
  }

  @Delete("accounts/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  async deleteAccount(@Req() req: AuthenticatedRequest, @Param("id") id: string) {
    return this.financeService.deleteAccount(req.user.id, id);
  }

  @Get("account-goals")
  @HttpCode(200)
  async listAccountGoals(@Req() req: AuthenticatedRequest) {
    return this.financeService.listAccountGoals(req.user.id);
  }

  @Get("accounts/:id/goals")
  @HttpCode(200)
  async listGoalsForAccount(@Req() req: AuthenticatedRequest, @Param("id") id: string) {
    return this.financeService.listGoalsForAccount(req.user.id, id);
  }

  @Post("accounts/:id/goals")
  @HttpCode(201)
  async createAccountGoal(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: AccountGoalRequest,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const view = await this.financeService.createAccountGoal(req.user.id, id, body);
    setEtag(res, view.updatedAt);
    return { goal: view.goal };
  }

  @Patch("account-goals/:id")
  @HttpCode(200)
  async updateAccountGoal(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: AccountGoalRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const view = await this.financeService.updateAccountGoal(
      req.user.id,
      id,
      body,
      expectedVersion(ifMatch),
    );
    setEtag(res, view.updatedAt);
    return { goal: view.goal };
  }

  @Delete("account-goals/:id")
  @HttpCode(200)
  async deleteAccountGoal(@Req() req: AuthenticatedRequest, @Param("id") id: string) {
    return this.financeService.deleteAccountGoal(req.user.id, id);
  }

  @Get("bank-connections")
  @HttpCode(200)
  async getBankConnections(
    @Req() req: AuthenticatedRequest,
    @Query() query?: unknown,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const page = await this.financeService.listBankConnections(
      req.user.id,
      resolvePage(query, "bankConnections"),
    );
    return sendPage(res, page);
  }

  // Lets the web app hide the connect entry points for accounts that cannot use them. The same
  // answer as the bankSync rollout flag, which gates connect and refresh (the API manifest).
  @Get("bank-connections/capability")
  @HttpCode(200)
  async getBankConnectionCapability(@Req() req: AuthenticatedRequest) {
    // Only hides entry points, so a flag read that fails answers "not available" rather than
    // failing the page; connect itself is still refused by the gate.
    const enabled = await this.features.isEnabled("bankSync", req.user.id).catch(() => false);
    return { enabled };
  }

  @Post("bank-connections")
  @HttpCode(201)
  @RateLimit("bank")
  async connectBank(@Req() req: AuthenticatedRequest, @Body() body: ConnectBankRequest) {
    return this.financeService.connectBank(req.user.id, body);
  }

  @Post("bank-connections/:id/refresh")
  @HttpCode(200)
  @RateLimit("bank")
  async refreshBankConnection(@Req() req: AuthenticatedRequest, @Param("id") id: string) {
    return this.financeService.syncBankConnection(req.user.id, id);
  }

  @Delete("bank-connections/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  async deleteBankConnection(@Req() req: AuthenticatedRequest, @Param("id") id: string) {
    return this.financeService.deleteBankConnection(req.user.id, id);
  }
}
