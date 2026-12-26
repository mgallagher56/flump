import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { AgentAuditEvent } from "../../entities/agent-audit-event.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { Business } from "../../entities/business.entity";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { McpSignInApproval } from "../../entities/mcp-sign-in-approval.entity";
import { McpToken } from "../../entities/mcp-token.entity";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { Transaction } from "../../entities/transaction.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { FeaturesModule } from "../../features/features.module";
import { IdentityModule } from "../../identity/identity.module";
import { SecurityModule } from "../../security/security.module";
import { AiDataAccessModule } from "../ai-data-access/ai-data-access.module";
import { FinanceModule } from "../finance/finance.module";
import { ImportsModule } from "../imports/imports.module";
import { ProfileModule } from "../profile/profile.module";
import { AgentAuditService } from "./agent-audit.service";
import { AgentDataService } from "./agent-data.service";
import { AiAppAuthorizationRetry } from "./ai-app-authorization-retry";
import { FinancialPictureService } from "./financial-picture.service";
import { McpConnectionsController } from "./mcp-connections.controller";
import { McpImportsAdapter } from "./mcp-imports.adapter";
import { McpOAuthConnectionService } from "./mcp-oauth-connection.service";
import { MCP_OAUTH_KEYS, mcpOAuthKeysFor } from "./mcp-oauth.verifier";
import { McpPatGuard } from "./mcp-pat.guard";
import { McpSignInService } from "./mcp-sign-in.service";
import { McpTokenService } from "./mcp-token.service";
import { McpController } from "./mcp.controller";
import { McpService } from "./mcp.service";

/** The MCP server, its tokens and its audit trail. The top of the domain graph. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Account,
      AccountDetail,
      AccountGoal,
      AgentAuditEvent,
      BudgetEntry,
      Business,
      Invoice,
      InvoicingSettings,
      McpOAuthConnection,
      McpSignInApproval,
      McpToken,
      RetirementPlan,
      TaxRecord,
      Transaction,
      UserProfile,
      WorkLogEntry,
    ]),
    // What each user lets AI read: gates token minting, the MCP tools and the context pack.
    AiDataAccessModule,
    // Rollout flags: connectAi for tokens and the MCP tools each area owns, imports for staging.
    BillingCoreModule,
    FeaturesModule,
    FinanceModule,
    // The identity provider: disconnecting an AI app ends its authorization there too.
    IdentityModule,
    ImportsModule,
    // Also the AuthGate: an AI token works only while its owner has not been erased and has agreed
    // to the terms in force, both read in one statement.
    ProfileModule,
    // RateLimitStore and SHARED_RATE_LIMIT_STORE for the import adapter and the MCP limiters.
    SecurityModule,
  ],
  controllers: [McpController, McpConnectionsController],
  // The picture assembler, for in-app AI questions (AskModule).
  exports: [FinancialPictureService],
  providers: [
    AgentAuditService,
    AgentDataService,
    FinancialPictureService,
    McpImportsAdapter,
    McpOAuthConnectionService,
    AiAppAuthorizationRetry,
    // The AuthKit key set while MCP OAuth is on, null while off (read once at boot).
    { provide: MCP_OAUTH_KEYS, useFactory: () => mcpOAuthKeysFor(process.env) },
    McpPatGuard,
    McpService,
    McpSignInService,
    McpTokenService,
  ],
})
export class AgentModule {}
