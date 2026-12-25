import { Module } from "@nestjs/common";
import type { DynamicModule } from "@nestjs/common";
import { RETENTION_POLICIES } from "./retention-policy";
import type { RetentionPolicy } from "./retention-policy";
import { RetentionScheduler } from "./retention.scheduler";

/** The backend's own daily retention purge (D5 revised, 25 Nov 2026), over the product's policies. */
@Module({})
export class RetentionModule {
  static forRoot(policies: ReadonlyArray<RetentionPolicy>): DynamicModule {
    return {
      module: RetentionModule,
      providers: [{ provide: RETENTION_POLICIES, useValue: policies }, RetentionScheduler],
    };
  }
}
