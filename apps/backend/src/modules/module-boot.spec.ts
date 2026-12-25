import "reflect-metadata";
import type { DynamicModule, Type } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { getRepositoryToken, TypeOrmModule } from "@nestjs/typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { AppModule } from "../app.module";
import { AUTH_GATE } from "../auth/auth-gate";
import { AuthModule } from "../auth/auth.module";
import { TOKEN_VERIFIER } from "../auth/token-verifier";
import { ChangeHandlersModule } from "../changes/change-registry";
import { typeOrmOptionsFromEnv } from "../config/typeorm.options";
import { AccountDetail } from "../entities/account-detail.entity";
import { Account } from "../entities/account.entity";
import { BankConnection } from "../entities/bank-connection.entity";
import { Transaction } from "../entities/transaction.entity";
import { UserProfile } from "../entities/user-profile.entity";
import { SwitchesModule } from "../features/switches";
import { FLUMP_SWITCHES } from "../product/feature-flags";
import { FLUMP_USER_DATA } from "../product/flump-user-data";
import { assertSafeTestDatabase } from "../testing/assertSafeTestDatabase";
import { CHANGE_HANDLERS_FOR_TESTS } from "../testing/change-handlers";
import { resolveDbTestMode } from "../testing/dbTestMode";
import { UserDataModule } from "../user-data/user-data.module";
import { AgentModule } from "./agent/agent.module";
import { FinancialPictureService } from "./agent/financial-picture.service";
import { McpController } from "./agent/mcp.controller";
import { BankConsentBeforeErasure } from "./banking/bank-consent-before-erasure";
import { BankingModule } from "./banking/banking.module";
import { BankProviderRegistry } from "./banking/providers/provider.registry";
import { BillingAdminController } from "./billing/billing-admin.controller";
import { BillingAdminService } from "./billing/billing-admin.service";
import { BillingController } from "./billing/billing.controller";
import { BillingModule } from "./billing/billing.module";
import { BillingService } from "./billing/billing.service";
import { PlusSharingController } from "./billing/plus-sharing.controller";
import { PlusSharingModule } from "./billing/plus-sharing.module";
import { PlusSharingService } from "./billing/plus-sharing.service";
import { StripeWebhookController } from "./billing/stripe-webhook.controller";
import { StripeWebhookService } from "./billing/stripe-webhook.service";
import { BudgetController } from "./budget/budget.controller";
import { BudgetModule } from "./budget/budget.module";
import { BudgetService } from "./budget/budget.service";
import { FinanceController } from "./finance/finance.controller";
import { FinanceModule } from "./finance/finance.module";
import { FinanceService } from "./finance/finance.service";
import { ImportsController } from "./imports/imports.controller";
import { ImportsModule } from "./imports/imports.module";
import { InvoicingController } from "./invoicing/invoicing.controller";
import { InvoicingModule } from "./invoicing/invoicing.module";
import { InvoicingService } from "./invoicing/invoicing.service";
import { AccountDataController } from "./privacy/account-data.controller";
import { AccountDeletionService } from "./privacy/account-deletion.service";
import { AccountExportService } from "./privacy/account-export.service";
import { PrivacyModule } from "./privacy/privacy.module";
import { AuthGateService } from "./profile/auth-gate.service";
import { ProfileModule } from "./profile/profile.module";
import { UserProfileController } from "./profile/user-profile.controller";
import { UserProfileService } from "./profile/user-profile.service";
import { SnapshotsController } from "./snapshots/snapshots.controller";
import { SnapshotsModule } from "./snapshots/snapshots.module";
import { TaxController } from "./tax/tax.controller";
import { TaxModule } from "./tax/tax.module";
import { WorkspaceController } from "./workspace/workspace.controller";
import { WorkspaceModule } from "./workspace/workspace.module";
import { WorkspaceService } from "./workspace/workspace.service";

const repo = (entity: Type) => ({ provide: getRepositoryToken(entity), useValue: {} });

/**
 * Module boot (BE-13, audit M19 and M22). Controllers take their services by plain injection and
 * services no longer mark dependencies optional, so a missing provider is a boot error, not a
 * runtime `undefined`. The second block boots each domain module on its own, which proves every
 * module declares its own repositories and imports instead of leaning on a sibling.
 */
describe("a missing provider fails at boot", () => {
  // Guards resolve at compile time, so the AuthGuard needs its verifier to reach the real gap.
  const verifier = { provide: TOKEN_VERIFIER, useValue: {} };

  it("TaxController without TaxService", async () => {
    await expect(
      Test.createTestingModule({ controllers: [TaxController], providers: [verifier] }).compile(),
    ).rejects.toThrow(/TaxService/);
  });

  it("InvoicingController without InvoicingService", async () => {
    await expect(
      Test.createTestingModule({
        controllers: [InvoicingController],
        providers: [verifier],
      }).compile(),
    ).rejects.toThrow(/InvoicingService/);
  });

  it("BudgetController without BudgetService", async () => {
    await expect(
      Test.createTestingModule({
        controllers: [BudgetController],
        providers: [verifier],
      }).compile(),
    ).rejects.toThrow(/BudgetService/);
  });

  it("AccountDataController without AccountDeletionService", async () => {
    await expect(
      Test.createTestingModule({
        controllers: [AccountDataController],
        providers: [verifier, { provide: AccountExportService, useValue: {} }],
      }).compile(),
    ).rejects.toThrow(/AccountDeletionService/);
  });

  it("FinanceService without AccountIntakeService", async () => {
    await expect(
      Test.createTestingModule({
        providers: [
          FinanceService,
          repo(Account),
          repo(Transaction),
          repo(AccountDetail),
          repo(BankConnection),
          repo(UserProfile),
          { provide: BankProviderRegistry, useValue: {} },
          { provide: ConfigService, useValue: {} },
        ],
      }).compile(),
    ).rejects.toThrow(/AccountIntakeService/);
  });
});

/** Modules reachable from `root` through `imports`, dynamic modules followed through `module`. */
function reachableModules(root: unknown, seen = new Set<unknown>()): Set<unknown> {
  const moduleClass =
    root && typeof root === "object" ? (root as { module?: unknown }).module : root;
  if (typeof moduleClass !== "function" || seen.has(moduleClass)) {
    return seen;
  }
  seen.add(moduleClass);
  for (const imported of Reflect.getMetadata("imports", moduleClass) ?? []) {
    reachableModules(imported, seen);
  }
  return seen;
}

describe("the AuthGate port stays wired (BE-04)", () => {
  // AuthGuard resolves AUTH_GATE lazily and treats nobody as erased when it is absent, so losing
  // the ProfileModule import would silently switch the erased-account check off.
  it("AppModule reaches exactly one module that provides and exports AUTH_GATE", () => {
    const providing = [...reachableModules(AppModule)].filter((m) => {
      const providers: Array<unknown> = Reflect.getMetadata("providers", m as object) ?? [];
      const exportsList: Array<unknown> = Reflect.getMetadata("exports", m as object) ?? [];
      const provides = providers.some(
        (p) => typeof p === "object" && (p as { provide?: unknown }).provide === AUTH_GATE,
      );
      return provides && exportsList.includes(AUTH_GATE);
    });
    expect(providing).toEqual([ProfileModule]);
  });
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")("each domain module boots alone", () => {
  const savedEnv = { ...process.env };

  beforeAll(() => {
    const databaseUrl = process.env.TEST_DATABASE_URL as string;
    assertSafeTestDatabase(databaseUrl, process.env);
    process.env.NODE_ENV = "test";
    // Real "workos" mode with a placeholder client id; the verifier is stubbed below.
    delete process.env.AUTH_DEV_BYPASS;
    process.env.WORKOS_CLIENT_ID = "client_test";
    delete process.env.RAILWAY_ENVIRONMENT;
    process.env.DATABASE_URL = databaseUrl;
    process.env.DB_SSL = "false";
    process.env.DB_SYNCHRONIZE = "false";
  });

  afterAll(() => {
    process.env = savedEnv;
  });

  // The composition root's change handler map, which the imports module (and the agent, through
  // it) takes from a global platform module.
  const changeHandlers = ChangeHandlersModule.forRoot(CHANGE_HANDLERS_FOR_TESTS);
  // What the product holds on a person, which the privacy module takes from another.
  const userData = UserDataModule.forRoot({
    userData: FLUMP_USER_DATA,
    beforeErasure: BankConsentBeforeErasure,
    imports: [BankingModule],
  });
  const cases: Array<[string, Type, Array<Type>, Array<DynamicModule>?]> = [
    ["banking", BankingModule, [BankProviderRegistry]],
    ["snapshots", SnapshotsModule, [SnapshotsController]],
    ["budget", BudgetModule, [BudgetController, BudgetService]],
    ["tax", TaxModule, [TaxController]],
    ["invoicing", InvoicingModule, [InvoicingController, InvoicingService]],
    ["imports", ImportsModule, [ImportsController], [changeHandlers]],
    ["finance", FinanceModule, [FinanceController, FinanceService]],
    [
      "privacy",
      PrivacyModule,
      [AccountDataController, AccountDeletionService, AccountExportService],
      [userData],
    ],
    [
      "profile",
      ProfileModule,
      [UserProfileController, UserProfileService, AuthGateService],
      [userData],
    ],
    ["agent", AgentModule, [McpController, FinancialPictureService], [changeHandlers, userData]],
    [
      "billing",
      BillingModule,
      [
        BillingController,
        BillingAdminController,
        StripeWebhookController,
        BillingService,
        BillingAdminService,
        StripeWebhookService,
      ],
    ],
    ["plus sharing", PlusSharingModule, [PlusSharingController, PlusSharingService]],
    ["workspace", WorkspaceModule, [WorkspaceController, WorkspaceService], [userData]],
  ];

  it.each(cases)("%s", async (_name, domainModule, resolves, platform = []) => {
    // Only the platform pieces every module may assume: config, auth, the switches and the database.
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        AuthModule,
        SwitchesModule.forRoot(FLUMP_SWITCHES),
        TypeOrmModule.forRoot({
          ...typeOrmOptionsFromEnv(process.env),
          // No schema work: the boot only needs a connection.
          migrations: [],
          migrationsRun: false,
          retryAttempts: 0,
        }),
        ...platform,
        domainModule,
      ],
    })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue({})
      .compile();
    try {
      for (const token of resolves) {
        expect(moduleRef.get(token, { strict: false })).toBeDefined();
      }
    } finally {
      await moduleRef.close();
    }
  });
});
