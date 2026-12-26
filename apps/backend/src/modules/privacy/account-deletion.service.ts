import type { DeleteUserResponse } from "@flump/api-contract";
import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { DataSource, LessThan } from "typeorm";
import type { EntityManager } from "typeorm";
import { allowAuditDelete } from "../../audit/audit-delete-guard";
import { recordAuditEvent } from "../../audit/audit-events";
import { queueRevenueCatDeletion, RevenueCatCleanup } from "../../billing/revenuecat-cleanup";
import { StripeCleanup } from "../../billing/stripe-cleanup";
import { safeErrorSummary } from "../../common/log-safe";
import { AccountDeletionTombstone } from "../../entities/account-deletion-tombstone.entity";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { ReceiptCleanup } from "../../receipts/receipt-cleanup";
import { BEFORE_ERASURE, rowsOfUser, USER_DATA } from "../../user-data/user-data";
import type {
  BeforeErasure,
  ErasureStep,
  RemovedCounts,
  UserData,
} from "../../user-data/user-data";
import { deleteUnusedSignInPeople } from "./ai-app-sign-in-people";
import { forgetNewsSignUp } from "./news-sign-up-leave";
import {
  resolveTombstoneKey,
  TOMBSTONE_KEY_ENV_VAR,
  tombstoneExpiry,
  tombstoneSubjectHash,
} from "./tombstone-key";
import { lockUserData, withoutWriteFence } from "./user-data-lock";

/** Bound on the in-process cache of erased user ids (cleared whole when full). */
const ERASED_CACHE_MAX = 10_000;

const ACCOUNT_DELETION_UNAVAILABLE =
  "Account deletion is not available right now. Try again later.";

/** What one pass of an erasure removed: rows by table key, and each step's own counts by its name. */
interface Removal {
  removed: RemovedCounts;
  steps: Record<string, Record<string, number>>;
}

function addCounts(into: Record<string, number>, more: Readonly<Record<string, number>>): void {
  for (const [key, n] of Object.entries(more)) {
    into[key] = (into[key] ?? 0) + n;
  }
}

/** 503 in the standard error envelope with a stable code (N1), so clients can branch on it. */
const accountDeletionUnavailable = () =>
  new ServiceUnavailableException({
    code: "account_deletion_unavailable",
    message: ACCOUNT_DELETION_UNAVAILABLE,
  });

/**
 * Erases an account (BE-04, finding C1): every row carrying the user id, in one transaction, then
 * the WorkOS login. Safe to repeat: a retry deletes nothing new, finds the tombstone by its key
 * hash and retries only the WorkOS step.
 */
@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);
  private readonly key: string | null;
  private readonly erasedCache = new Set<string>();

  constructor(
    private readonly dataSource: DataSource,
    @Inject(USER_IDENTITY_ADAPTER) private readonly identity: UserIdentityAdapter,
    @Inject(BEFORE_ERASURE) private readonly beforeErasure: BeforeErasure,
    private readonly receiptCleanup: ReceiptCleanup,
    private readonly stripeCleanup: StripeCleanup,
    private readonly revenueCatCleanup: RevenueCatCleanup,
    @Inject(USER_DATA) private readonly userData: UserData,
  ) {
    const { key, warning } = resolveTombstoneKey(process.env);
    this.key = key;
    // The name of the variable only, never a value.
    if (warning) {
      this.logger.warn(warning);
    }
  }

  /**
   * The erased-account question answered without a read where it can be: false when no tombstone
   * key is configured (nothing can be looked up), true when this process has already seen the
   * tombstone. Otherwise the keyed subject hash to look up, for a caller that folds the lookup
   * into a statement of its own (the AuthGate) and reports a find with `rememberErased`.
   */
  erasedLookup(userId: string): { erased: boolean } | { subjectHash: string } {
    if (!this.key || !userId) {
      return { erased: false };
    }
    if (this.erasedCache.has(userId)) {
      return { erased: true };
    }
    return { subjectHash: tombstoneSubjectHash(this.key, userId) };
  }

  /**
   * Caches a positive answer: a tombstone is never removed while it could matter (24 months).
   * Negative answers are never cached, so a deletion takes effect on the very next request.
   */
  rememberErased(userId: string): void {
    if (this.erasedCache.size >= ERASED_CACHE_MAX) {
      this.erasedCache.clear();
    }
    this.erasedCache.add(userId);
  }

  /**
   * True when a tombstone exists for this user (the account was erased). Positive answers are
   * cached in process (`rememberErased`), negative ones never. The AuthGuard asks the same
   * question through the AuthGate, in the one statement it runs per request.
   */
  async isErased(userId: string, manager?: EntityManager): Promise<boolean> {
    const lookup = this.erasedLookup(userId);
    if ("erased" in lookup) {
      return lookup.erased;
    }
    const found = await (manager ?? this.dataSource)
      .getRepository(AccountDeletionTombstone)
      .exists({ where: { subjectHash: lookup.subjectHash } });
    if (found) {
      this.rememberErased(userId);
    }
    return found;
  }

  /**
   * isErased for the write fence (UserDataWriteFence): runs in a transaction that already holds the
   * shared lockUserData, so a tombstone committed while it waited is seen. Only under READ
   * COMMITTED: a REPEATABLE READ snapshot is taken by the lock statement, before the wait, and
   * would miss it, so any other level is refused (run read-only work withoutWriteFence).
   */
  async isErasedForWrite(userId: string, manager: EntityManager): Promise<boolean> {
    const lookup = this.erasedLookup(userId);
    if ("erased" in lookup) {
      return lookup.erased;
    }
    const [row] = await manager.query<Array<{ isolation: string; erased: boolean }>>(
      `SELECT current_setting('transaction_isolation') AS "isolation",
              EXISTS (SELECT 1 FROM "account_deletion_tombstones" WHERE "subject_hash" = $1) AS "erased"`,
      [lookup.subjectHash],
    );
    if (row?.isolation !== "read committed") {
      throw new Error("The user-data write fence needs READ COMMITTED");
    }
    if (row.erased) {
      this.rememberErased(userId);
    }
    return row.erased === true;
  }

  /** Test seam: a test that truncates the tombstone table must forget the cached positives too. */
  clearErasedCache(): void {
    this.erasedCache.clear();
  }

  /** Deletes every row of the user's from every table the product declares, children first. */
  private async sweep(manager: EntityManager, userId: string): Promise<RemovedCounts> {
    const removed = await this.userData.erasure.removeStrays(manager, userId);
    // SEC-F: audit_events refuses a DELETE unless the transaction declares why. Transaction-local,
    // so it ends when the erasure transaction does.
    await allowAuditDelete(manager, "erasure");
    for (const t of this.userData.tables) {
      const { affected } = await manager.getRepository(t.entity).delete(rowsOfUser(t, userId));
      removed[t.key] = (removed[t.key] ?? 0) + (affected ?? 0);
    }
    return removed;
  }

  /**
   * The tables that are not an export section (`linkedTables`), each by its own `erasure`
   * rule.
   */
  private async sweepLinked(manager: EntityManager, userId: string): Promise<void> {
    for (const t of this.userData.linkedTables) {
      const repo = manager.getRepository(t.entity);
      const where = { [t.userColumn]: userId };
      if (t.erasure === "delete-rows") {
        await repo.delete(where);
      } else {
        await repo.update(where, { [t.userColumn]: null });
      }
      if (t.secondUserColumn && !t.keptWithoutSecond) {
        await repo.delete({ [t.secondUserColumn]: userId });
      }
    }
  }

  async deleteAccount(userId: string): Promise<DeleteUserResponse> {
    // The erasure takes the exclusive lockUserData itself, so it runs outside the write fence.
    return withoutWriteFence(() => this.erase(userId));
  }

  private async erase(userId: string): Promise<DeleteUserResponse> {
    const key = this.key;
    if (!key) {
      // N1: the operator needs to know which variable to set; the person gets a stable code and a
      // plain message. The variable's name only, never a value. Production cannot get here (boot
      // requires the key, SEC-A); a strict environment that is not production still can.
      this.logger.error(
        `Account deletion refused: ${TOMBSTONE_KEY_ENV_VAR} is not set or too short. Set it (see OWNER-SETUP.md) to enable erasure.`,
      );
      throw accountDeletionUnavailable();
    }
    if (!userId) {
      throw accountDeletionUnavailable();
    }
    const subjectHash = tombstoneSubjectHash(key, userId);

    await this.userData.erasure.assertAllowed(this.dataSource, userId);

    // (a) Outside services, before our copy of what they need goes. Never blocks the erasure.
    await this.runBeforeErasure(userId);

    // (b) One transaction: every registry table, children first, then the tombstone.
    const { tombstone, removed, steps } = await this.dataSource.transaction(async (manager) => {
      // First statement: serialise with a financial-data reset of the same user (see lockUserData).
      await lockUserData(manager, userId);
      await this.userData.erasure.assertAllowed(manager, userId);
      const { removed, steps } = await this.removeAll(manager, userId);
      // The RevenueCat customer is keyed by the user id, which no row holds once this commits, so
      // the clean-up queue takes it here. A retry of the erasure queues it again: harmless.
      await queueRevenueCatDeletion(manager, userId);
      const now = new Date();
      const tombstones = manager.getRepository(AccountDeletionTombstone);
      // A retry keeps the first deletion time: ON CONFLICT DO NOTHING, then read the row back.
      const inserted = await tombstones
        .createQueryBuilder()
        .insert()
        .values({
          subjectHash,
          deletedAt: now,
          identityDeletedAt: null,
          expiresAt: tombstoneExpiry(now),
        })
        .orIgnore()
        .returning(["id"])
        .execute();
      // Opportunistic retention: tombstones past their 24 months go on the next write.
      await tombstones.delete({ expiresAt: LessThan(now) });
      const tombstone = await tombstones.findOneByOrFail({ subjectHash });
      // BE-06 (H12): one audit row per erasure, written with the tombstone it describes. No user
      // id (the account is gone): the tombstone id links the two. A retry finds the first
      // tombstone (the insert was ignored and returned no row) and records nothing new.
      if (Array.isArray(inserted.raw) && inserted.raw.length > 0) {
        await recordAuditEvent(manager, {
          userId: null,
          action: "user.deleted",
          targetId: tombstone.id,
          metadata: { removed },
        });
      }
      return { tombstone, removed, steps };
    });

    // (b2) Sweep again now the tombstone is committed. Signed-in requests and /mcp cannot write
    // after (b) (UserDataWriteFence: they wait for the lock, then see the tombstone). A write that
    // takes no fence (a background job) could commit while (b) ran: this second pass (also
    // run on every retry) removes it. One that commits after this pass is not caught.
    const stragglers = await this.dataSource.transaction((manager) =>
      this.removeAll(manager, userId),
    );
    addCounts(removed, stragglers.removed);
    this.rememberErased(userId);
    // (b3) Receipt files, Stripe customer and RevenueCat customer deletion outboxes. Deleting
    // tax_records and billing_customers in (b) queued each item via trigger, and (b) queued the
    // RevenueCat customer itself, all in the same transaction; kick the clean-up drainers now
    // (anything missed is retried on schedule).
    this.receiptCleanup.kick();
    this.stripeCleanup.kick();
    this.revenueCatCleanup.kick();
    await deleteUnusedSignInPeople({ db: this.dataSource, identity: this.identity });

    // Audit (after commit): the tombstone id and row counts only. No user id: the account is gone,
    // and the scrubber passes this exact shape through (isAuditEventEntry).
    try {
      this.logger.log({ event: "account_deleted", tombstoneId: tombstone.id, removed });
      for (const [name, counts] of Object.entries(steps)) {
        addCounts(counts, stragglers.steps[name] ?? {});
        if (Object.keys(counts).length === 0) {
          continue;
        }
        const words = Object.entries(counts).map(([what, n]) => `${what}=${n}`);
        this.logger.log(`account_deleted_${name} tombstoneId=${tombstone.id} ${words.join(" ")}`);
      }
    } catch {
      // logging failure is ignored
    }

    if (tombstone.identityDeletedAt) {
      return { status: "deleted" };
    }

    // (c) The WorkOS login. A failure leaves the tombstone pending; the same request retried later
    // finishes the job, so this answers 200 identity_pending rather than an error. A website sign-up
    // to news emails goes first: it can only be found by the address the login holds.
    try {
      await forgetNewsSignUp(this.dataSource, this.identity, userId);
      await this.identity.deleteUser(userId);
    } catch (error) {
      this.logger.warn(`account_deleted identity removal pending: ${safeErrorSummary(error)}`);
      return { status: "identity_pending" };
    }

    // (d) Record that the login is gone.
    await this.dataSource
      .getRepository(AccountDeletionTombstone)
      .update({ id: tombstone.id }, { identityDeletedAt: new Date() });
    return { status: "deleted" };
  }

  /**
   * Everything an erasure removes: the product's own steps round the sweep of its tables. The
   * linked tables go last, as a step may need a link that their sweep clears.
   */
  private async removeAll(manager: EntityManager, userId: string): Promise<Removal> {
    const { beforeTables, afterTables } = this.userData.erasure;
    const steps: Removal["steps"] = {};
    const run = async (list: ReadonlyArray<ErasureStep>) => {
      for (const step of list) {
        steps[step.name] = { ...(await step.run(manager, userId)) };
      }
    };
    await run(beforeTables);
    const removed = await this.sweep(manager, userId);
    await run(afterTables);
    await this.sweepLinked(manager, userId);
    return { removed, steps };
  }

  private async runBeforeErasure(userId: string): Promise<void> {
    try {
      await this.beforeErasure.run(userId);
    } catch (error) {
      this.logger.warn(`Before erasure warning: ${safeErrorSummary(error)}`);
    }
  }
}
