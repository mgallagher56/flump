import type { EntityManager } from "typeorm";
import { DataSource } from "typeorm";
import { PlanService } from "../billing/plan.service";
import { RevenueCatCleanup } from "../billing/revenuecat-cleanup";
import type { RevenueCatDrainReport } from "../billing/revenuecat-cleanup";
import { StripeCleanup } from "../billing/stripe-cleanup";
import type { StripeDrainReport } from "../billing/stripe-cleanup";
import { FeatureStatesService } from "../features/feature-states.service";
import { FLUMP_SWITCHES } from "../product/feature-flags";

const NO_DATABASE = {
  query: () => Promise.reject(new Error("A counting clean-up runs no SQL")),
};

/** A Stripe clean-up that only counts its kicks: unit tests run no scheduled work. */
export class CountingStripeCleanup extends StripeCleanup {
  kicks = 0;

  constructor() {
    super(NO_DATABASE, null);
  }

  override onApplicationBootstrap(): void {
    // No schedule in unit tests.
  }

  override kick(): void {
    this.kicks += 1;
  }

  override run(): Promise<StripeDrainReport> {
    return Promise.resolve({ deleted: 0, failed: 0 });
  }
}

export const countingStripeCleanup = (
  cleanup: CountingStripeCleanup = new CountingStripeCleanup(),
): StripeCleanup => cleanup;

/** A RevenueCat clean-up that only counts its kicks: unit tests run no scheduled work. */
export class CountingRevenueCatCleanup extends RevenueCatCleanup {
  kicks = 0;

  constructor() {
    super(NO_DATABASE, null);
  }

  override onApplicationBootstrap(): void {
    // No schedule in unit tests.
  }

  override kick(): void {
    this.kicks += 1;
  }

  override run(): Promise<RevenueCatDrainReport> {
    return Promise.resolve({ requested: 0, gone: 0, failed: 0 });
  }
}

export const countingRevenueCatCleanup = (
  cleanup: CountingRevenueCatCleanup = new CountingRevenueCatCleanup(),
): RevenueCatCleanup => cleanup;

/** A PlanService stand-in that allows every feature and limit check (for unit tests). */
export function allowAllPlanService(
  overrides: Partial<
    Pick<PlanService, "getEntitlement" | "isPlusEnforcedFor" | "requirePlus" | "assertWithinLimit">
  > = {},
): PlanService {
  const ds = new DataSource({ type: "postgres" });
  const features = new FeatureStatesService(ds, FLUMP_SWITCHES);
  const service = new PlanService(ds, features);
  service.getEntitlement = async () => ({
    plus: true,
    until: null,
    source: "manual",
    shared: false,
  });
  service.isPlusEnforcedFor = async () => false;
  service.requirePlus = async () => undefined;
  service.assertWithinLimit = async (
    _userId: string,
    _limit: "invoices_per_month" | "receipts_per_tax_year",
    _options?: { manager?: EntityManager; taxRecordId?: string; now?: Date },
  ) => undefined;
  return Object.assign(service, overrides);
}
