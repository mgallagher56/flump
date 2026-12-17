import type { PlanService } from "../billing/plan.service";
import { ReceiptCleanup } from "../receipts/receipt-cleanup";
import type { DrainReport } from "../receipts/receipt-cleanup";
import { InMemoryReceiptObjectStore } from "../receipts/receipt-object-store";
import { allowAllPlanService } from "./billingDeps";

/** A database that fails any use: the counting clean-up below never runs SQL. */
const NO_DATABASE = {
  query: () => Promise.reject(new Error("CountingReceiptCleanup runs no SQL")),
};

/** A clean-up that only counts its kicks: unit tests run no scheduled work. */
export class CountingReceiptCleanup extends ReceiptCleanup {
  kicks = 0;

  constructor() {
    super(NO_DATABASE, new InMemoryReceiptObjectStore());
  }

  override onApplicationBootstrap(): void {
    // No schedule in unit tests.
  }

  override kick(): void {
    this.kicks += 1;
  }

  override run(): Promise<DrainReport> {
    return Promise.resolve({ deleted: 0, failed: 0 });
  }
}

/**
 * The receipt store and clean-up a TaxService takes, for unit tests: objects in memory and a
 * clean-up that counts kicks. Spread into the constructor: `new TaxService(repo, accounts,
 * ...receiptStoreDeps())`, or pass your own store to look at what was written.
 */
export const receiptStoreDeps = (
  store: InMemoryReceiptObjectStore = new InMemoryReceiptObjectStore(),
  cleanup: CountingReceiptCleanup = new CountingReceiptCleanup(),
  planService: PlanService = allowAllPlanService(),
): [InMemoryReceiptObjectStore, ReceiptCleanup, PlanService] => [store, cleanup, planService];

/** A counting clean-up, for services that take a ReceiptCleanup. */
export const countingReceiptCleanup = (
  cleanup: CountingReceiptCleanup = new CountingReceiptCleanup(),
): ReceiptCleanup => cleanup;
