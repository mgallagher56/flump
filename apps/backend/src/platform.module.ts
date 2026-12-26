import { PLATFORM_ROUTES } from "@flump/api-contract";
import { Module } from "@nestjs/common";
import type { DynamicModule, Type } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { TypeOrmModule } from "@nestjs/typeorm";
import type { TypeOrmModuleOptions } from "@nestjs/typeorm";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { LastActiveInterceptor } from "./audit/last-active.interceptor";
import { AuthModule } from "./auth/auth.module";
import { BetaModule } from "./beta/beta.module";
import { AppConfigModule, BOOT_CONFIG } from "./config/config.module";
import { ContractShadowInterceptor } from "./contract/contract-shadow.interceptor";
import { DeprecationInterceptor } from "./contract/deprecation.interceptor";
import { IdempotencyInterceptor } from "./contract/idempotency.interceptor";
import { ApiRoutesModule } from "./contract/route-table";
import type { RouteTable } from "./contract/route-table";
import { FeatureGateInterceptor } from "./features/feature-gate.interceptor";
import { FeaturesModule } from "./features/features.module";
import { SwitchesModule } from "./features/switches";
import type { Switches } from "./features/switches";
import { FeedbackModule } from "./feedback/feedback.module";
import { HealthController } from "./health/health.controller";
import type { RetentionPolicy } from "./jobs/retention-policy";
import { RetentionModule } from "./jobs/retention.module";
import { AiDataAccessModule } from "./modules/ai-data-access/ai-data-access.module";
import { BillingModule } from "./modules/billing/billing.module";
import { LegalNoticesModule } from "./modules/legal-notices/legal-notices.module";
import { NewsEmailsModule } from "./modules/news-emails/news-emails.module";
import { PrivacyModule } from "./modules/privacy/privacy.module";
import { UserDataWriteFenceInterceptor } from "./modules/privacy/user-data-write-fence";
import { SessionModule } from "./modules/session/session.module";
import { SignInModule } from "./modules/sign-in/sign-in.module";
import { ObservabilityModule } from "./observability/observability.module";
import { slowQueryOptions } from "./observability/slow-query.logger";
import { PLATFORM_RETENTION, PLATFORM_USER_DATA } from "./platform.data";
import { NoStoreInterceptor } from "./security/no-store.interceptor";
import { SecurityModule } from "./security/security.module";
import { UserRateLimitInterceptor } from "./security/user-rate-limit.interceptor";
import type { BeforeErasure, UserData } from "./user-data/user-data";
import { UserDataModule } from "./user-data/user-data.module";

/** What a product tells the shared server about itself. */
export interface ProductSettings {
  /** The API's routes, for the checks that run on every request. */
  routes: RouteTable;
  /** The areas it can roll out in stages. */
  switches: Switches;
  /** What it holds on a person, for deletion, the export and the write fence. */
  userData: UserData;
  /** What it does with outside services before an erasure, and the modules that needs. */
  beforeErasure: { use: Type<BeforeErasure>; imports: Array<Type> };
  /** How long it keeps each kind of row. */
  retention: ReadonlyArray<RetentionPolicy>;
  /** Its database: the shared tables (`BASE_ENTITIES`) and its own. Read when the server starts. */
  database: (env: NodeJS.ProcessEnv) => TypeOrmModuleOptions;
}

/**
 * Stops a product whose lists leave something out: a part of the shared server's, or one of its
 * own that is in one list and not in another. Rows would outlive an erasure or their retention
 * period, a download would be incomplete, or a request would go unchecked, and no error would say
 * so.
 */
function refuseMissingPlatformParts({ routes, userData, retention }: ProductSettings): void {
  const missing = [
    ...PLATFORM_ROUTES.filter((route) => !routes.all.includes(route)).map(
      (route) => `route ${route.method} ${route.path}`,
    ),
    ...PLATFORM_USER_DATA.filter((table) => !userData.tables.includes(table)).map(
      (table) => `user data ${table.key}`,
    ),
    ...PLATFORM_RETENTION.filter((policy) => !retention.includes(policy)).map(
      (policy) => `retention policy ${policy.name}`,
    ),
    // A route the checks cannot find, or in a group they do not know, is served unchecked.
    ...routes.all
      .filter((r) => !routes.groups.includes(r.group) || routes.find(r.method, r.path) !== r)
      .map((route) => `request checks for ${route.method} ${route.path}`),
    ...userData.tables
      .filter((table) => !userData.export.sections.includes(table.key))
      .map((table) => `export section ${table.key}`),
  ];
  if (missing.length > 0) {
    throw new Error(`The product leaves something out: ${missing.join(", ")}`);
  }
}

/**
 * The server every product starts from: sign-in, request checks, billing, deletion and export,
 * emails, feedback, switches and health. A product's root module imports it once, first, then its
 * own modules. The product also provides the `AUTH_GATE` (auth/auth-gate.ts).
 */
@Module({
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    // Cache-Control: no-store on every authenticated response, unless a route chooses (E12 S7).
    { provide: APP_INTERCEPTOR, useClass: NoStoreInterceptor },
    // First of the rest, so every interceptor after it (the idempotency claim) and the handler run
    // inside it: their transactions take the user-data write fence (privacy finding F1).
    { provide: APP_INTERCEPTOR, useClass: UserDataWriteFenceInterceptor },
    // Rollout flags: refuses a flagged route while its area is off for the caller, before the
    // contract check, the idempotency claim or the handler do any work.
    { provide: APP_INTERCEPTOR, useClass: FeatureGateInterceptor },
    { provide: APP_INTERCEPTOR, useClass: DeprecationInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ContractShadowInterceptor },
    { provide: APP_INTERCEPTOR, useClass: UserRateLimitInterceptor },
    // After the contract interceptor, so the key's hash is over the parsed request body.
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    // BE-06: last_active_at for the 24-month inactive-account rule (D4).
    { provide: APP_INTERCEPTOR, useClass: LastActiveInterceptor },
  ],
})
export class PlatformModule {
  static forRoot(product: ProductSettings): DynamicModule {
    refuseMissingPlatformParts(product);
    return {
      module: PlatformModule,
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        ApiRoutesModule.forRoot(product.routes),
        SwitchesModule.forRoot(product.switches),
        UserDataModule.forRoot({
          userData: product.userData,
          beforeErasure: product.beforeErasure.use,
          imports: product.beforeErasure.imports,
        }),
        AuthModule,
        AppConfigModule,
        SecurityModule,
        ObservabilityModule,
        TypeOrmModule.forRootAsync({
          // Injecting BOOT_CONFIG makes boot validation run before any connection attempt.
          inject: [BOOT_CONFIG],
          // Slow-query log (M15) merged here so the product's options stay the CLI's single source.
          useFactory: () => ({
            ...product.database(process.env),
            ...slowQueryOptions(process.env),
          }),
        }),
        AiDataAccessModule,
        PrivacyModule,
        BetaModule,
        BillingModule,
        LegalNoticesModule,
        NewsEmailsModule,
        FeedbackModule,
        FeaturesModule,
        RetentionModule.forRoot(product.retention),
        SessionModule,
        SignInModule,
      ],
    };
  }
}
