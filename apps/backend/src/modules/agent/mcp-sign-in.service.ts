import { randomUUID } from "node:crypto";
import type { ApproveMcpSignInRequest, ApproveMcpSignInResponse } from "@flump/api-contract";
import { PRODUCT } from "@flump/product";
import {
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { Repository } from "typeorm";
import { readMcpAccessConfig } from "../../auth/mcp-access";
import {
  isMcpOAuthClientAllowed,
  readMcpOAuthClientHosts,
  readMcpOAuthConfig,
} from "../../auth/mcp-oauth.config";
import { PlanService } from "../../billing/plan.service";
import { safeErrorSummary } from "../../common/log-safe";
import { McpSignInApproval } from "../../entities/mcp-sign-in-approval.entity";
import { McpSignInPerson } from "../../entities/mcp-sign-in-person.entity";
import { FeatureStatesService } from "../../features/feature-states.service";
import { AiAppSignInEndedError, USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { AiDataAccessService } from "../ai-data-access/ai-data-access.service";

const SIGN_IN_APPROVAL_MINUTES = 10;

const unavailable = () =>
  new ServiceUnavailableException("The sign-in could not be finished. Please try again.");

@Injectable()
export class McpSignInService {
  private readonly logger = new Logger(McpSignInService.name);

  constructor(
    @InjectRepository(McpSignInApproval)
    private readonly approvals: Pick<Repository<McpSignInApproval>, "manager" | "update">,
    @Inject(USER_IDENTITY_ADAPTER)
    private readonly identity: Pick<
      UserIdentityAdapter,
      "finishesAiAppSignIns" | "finishAiAppSignIn"
    >,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
    @Inject(PlanService)
    private readonly planService: Pick<PlanService, "isPlusEnforcedFor" | "getEntitlement">,
    @Inject(AiDataAccessService)
    private readonly aiDataAccess: Pick<AiDataAccessService, "assertAnyShared">,
  ) {}

  async approve(
    userId: string,
    { externalAuthId, clientId }: ApproveMcpSignInRequest,
  ): Promise<ApproveMcpSignInResponse> {
    const oauth = readMcpOAuthConfig(process.env);
    if (!oauth.enabled || !this.identity.finishesAiAppSignIns()) {
      throw new NotFoundException();
    }
    await this.assertMayConnect(userId, clientId);
    const id = randomUUID();
    await this.approvals.manager.transaction(async (m) => {
      await m.getRepository(McpSignInPerson).insert({ id });
      await m.getRepository(McpSignInApproval).insert({
        id,
        userId,
        clientId,
        expiresAt: new Date(Date.now() + SIGN_IN_APPROVAL_MINUTES * 60_000),
      });
    });
    try {
      return { redirectUrl: await this.finish(externalAuthId, id, oauth.issuer) };
    } catch (error) {
      await this.approvals.update({ id, userId }, { expiresAt: new Date() });
      throw error;
    }
  }

  private async finish(externalAuthId: string, id: string, issuer: string): Promise<string> {
    const redirectUrl = await this.finishAtSignInService(externalAuthId, id);
    if (!URL.canParse(redirectUrl) || new URL(redirectUrl).origin !== new URL(issuer).origin) {
      this.logger.error("mcp_sign_in_not_finished reason=redirect_elsewhere");
      throw unavailable();
    }
    return redirectUrl;
  }

  private async assertMayConnect(userId: string, clientId: string): Promise<void> {
    if (
      !readMcpAccessConfig(process.env).enabled ||
      !(await this.features.isEnabled("connectAi", userId))
    ) {
      throw new ForbiddenException({
        code: "connect_ai_unavailable",
        message: "Connect AI is not available yet.",
      });
    }
    if (!isMcpOAuthClientAllowed(clientId, readMcpOAuthClientHosts(process.env))) {
      throw new ForbiddenException({
        code: "client_not_allowed",
        message: "This AI app cannot connect to Flump.",
      });
    }
    if (
      (await this.planService.isPlusEnforcedFor(userId)) &&
      !(await this.planService.getEntitlement(userId)).plus
    ) {
      throw new ForbiddenException({
        code: "plus_required",
        message: "Flump Plus is needed to use Connect AI.",
      });
    }
    await this.aiDataAccess.assertAnyShared(userId);
  }

  private async finishAtSignInService(externalAuthId: string, id: string): Promise<string> {
    try {
      return await this.identity.finishAiAppSignIn(externalAuthId, {
        id,
        email: `${id}@${PRODUCT.aiAppSignInEmailHost}`,
      });
    } catch (error) {
      this.logger.warn(`mcp_sign_in_not_finished: ${safeErrorSummary(error)}`);
      throw error instanceof AiAppSignInEndedError
        ? new GoneException({
            code: "sign_in_expired",
            message: "This sign-in has expired. Connect again from your AI app.",
          })
        : unavailable();
    }
  }
}
