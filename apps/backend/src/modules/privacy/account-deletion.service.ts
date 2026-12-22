import type { AccountExportKey, DeleteUserResponse } from "@flump/api-contract";
import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { DataSource, In, LessThan } from "typeorm";
import type { EntityManager } from "typeorm";
import { allowAuditDelete } from "../../audit/audit-delete-guard";
import { recordAuditEvent } from "../../audit/audit-events";
import { queueRevenueCatDeletion, RevenueCatCleanup } from "../../billing/revenuecat-cleanup";
import { StripeCleanup } from "../../billing/stripe-cleanup";
import { safeErrorSummary } from "../../common/log-safe";
import { AccountDeletionTombstone } from "../../entities/account-deletion-tombstone.entity";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { Transaction } from "../../entities/transaction.entity";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { ReceiptCleanup } from "../../receipts/receipt-cleanup";
import { BANK_CONSENT_REVOKER } from "../banking/bank-consent-revoker";
import type { BankConsentRevoker } from "../banking/bank-consent-revoker";
import { leaveHousehold } from "./household-leave";
import { forgetNewsSignUp } from "./news-sign-up-leave";
import { forgetSplitCosts } from "./split-costs-leave";
import {
  resolveTombstoneKey,
  TOMBSTONE_KEY_ENV_VAR,
  tombstoneExpiry,
  tombstoneSubjectHash,
} from "./tombstone-key";
import { lockUserData, withoutWriteFence } from "./user-data-lock";
import { USER_DATA_REGISTRY, USER_LINKED_TABLES } from "./user-data-registry";
import type { RemovedCounts } from "./user-data-registry";

/** Bound on the in-process cache of erased user ids (cleared whole when full). */
const ERASED_CACHE_MAX = 10_000;

const ACCOUNT_DELETION_UNAVAILABLE =
  "Account deletion is not available right now. Try again later.";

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
    @Inject(BANK_CONSENT_REVOKER) private readonly bankConsentRevoker: BankConsentRevoker,
    private readonly receiptCleanup: ReceiptCleanup,
    private readonly stripeCleanup: StripeCleanup,
    private readonly revenueCatCleanup: RevenueCatCleanup,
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

  /**
   * Deletes every row of the user's from every registry table, children first. Before the
   * accounts go, history and transactions keyed to the user's account ids are removed whatever
   * their user_id (the same belt and braces the reset uses). Idempotent.
   */
  private async sweep(manager: EntityManager, userId: string): Promise<RemovedCounts> {
    const removed: RemovedCounts = {};
    const add = (key: AccountExportKey, n: number | null | undefined) => {
      removed[key] = (removed[key] ?? 0) + (n ?? 0);
    };
    const accountIds = (
      await manager.getRepository(Account).find({ where: { userId }, select: { id: true } })
    ).map((a) => a.id);
    if (accountIds.length > 0) {
      add(
        "transactions",
        (await manager.getRepository(Transaction).delete({ accountId: In(accountIds) })).affected,
      );
      add(
        "accountDetails",
        (await manager.getRepository(AccountDetail).delete({ accountId: In(accountIds) })).affected,
      );
      add(
        "accountGoals",
        (await manager.getRepository(AccountGoal).delete({ accountId: In(accountIds) })).affected,
      );
    }
    // SEC-F: audit_events refuses a DELETE unless the transaction declares why. Transaction-local,
    // so it ends when the erasure transaction does.
    await allowAuditDelete(manager, "erasure");
    for (const t of USER_DATA_REGISTRY) {
      add(t.key, (await manager.getRepository(t.entity).delete({ userId })).affected);
    }
    return removed;
  }

  /**
   * The beta tables (USER_LINKED_TABLES): the member row is deleted, and any invite the user
   * redeemed keeps its row (it is the admin's record) with its link to the user blanked. Counts
   * per table, logged on their own line so the audit counts stay one per export section.
   */
  private async sweepLinked(manager: EntityManager, userId: string): Promise<Array<number>> {
    const counts: Array<number> = [];
    for (const t of USER_LINKED_TABLES) {
      const repo = manager.getRepository(t.entity);
      const where = { [t.userColumn]: userId };
      const result =
        t.erasure === "delete-rows"
          ? await repo.delete(where)
          : await repo.update(where, { [t.userColumn]: null });
      const asSecond = t.secondUserColumn
        ? await repo.delete({ [t.secondUserColumn]: userId })
        : null;
      counts.push((result.affected ?? 0) + (asSecond?.affected ?? 0));
    }
    return counts;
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

    // (a) Bank consent, before Flump's copy of the connections goes. Never blocks the erasure.
    await this.revokeBankConsent(userId);

    // (b) One transaction: every registry table, children first, then the tombstone.
    const { tombstone, removed, linked, household, splitCosts } = await this.dataSource.transaction(
      async (manager) => {
        // First statement: serialise with a financial-data reset of the same user (see lockUserData).
        await lockUserData(manager, userId);
        // E34 C3: close the person's household (the other person loses only their membership row)
        // and remove their open invitation link; the same function as leaving. Before the registry
        // sweep, because the lockUserData above holds back this person's requests and not the other
        // member's: leaving locks the household row and then, by cascade, the shares (E34 C4), while
        // the sweep's delete of the accounts locks those shares. The other way round, this erasure
        // and the other member leaving at once each held what the other waited for, and one failed.
        const household = await leaveHousehold(manager, userId);
        const removed = await this.sweep(manager, userId);
        // Split costs: the person's groups stay for the others in them, without the person's name,
        // or go when nobody else there has an account. Before the linked sweep, which would only
        // blank the link and leave the name.
        const splitCosts = await forgetSplitCosts(manager, userId);
        const linked = await this.sweepLinked(manager, userId);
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
        return { tombstone, removed, linked, household, splitCosts };
      },
    );

    // (b2) Sweep again now the tombstone is committed. Signed-in requests and /mcp cannot write
    // after (b) (UserDataWriteFence: they wait for the lock, then see the tombstone). A write that
    // takes no fence (a background job) could commit while (b) ran: this second pass (also
    // run on every retry) removes it. One that commits after this pass is not caught.
    const stragglers = await this.dataSource.transaction(async (manager) => ({
      household: await leaveHousehold(manager, userId),
      removed: await this.sweep(manager, userId),
      splitCosts: await forgetSplitCosts(manager, userId),
      linked: await this.sweepLinked(manager, userId),
    }));
    for (const [k, n] of Object.entries(stragglers.removed) as Array<[AccountExportKey, number]>) {
      removed[k] = (removed[k] ?? 0) + n;
    }
    const [betaMembers = 0, betaInvitesUnlinked = 0] = linked.map(
      (n, i) => n + (stragglers.linked[i] ?? 0),
    );
    this.rememberErased(userId);
    // (b3) Receipt files, Stripe customer and RevenueCat customer deletion outboxes. Deleting
    // tax_records and billing_customers in (b) queued each item via trigger, and (b) queued the
    // RevenueCat customer itself, all in the same transaction; kick the clean-up drainers now
    // (anything missed is retried on schedule).
    this.receiptCleanup.kick();
    this.stripeCleanup.kick();
    this.revenueCatCleanup.kick();

    // Audit (after commit): the tombstone id and row counts only. No user id: the account is gone,
    // and the scrubber passes this exact shape through (isAuditEventEntry).
    try {
      this.logger.log({ event: "account_deleted", tombstoneId: tombstone.id, removed });
      this.logger.log(
        `account_deleted_beta_access tombstoneId=${tombstone.id} members=${betaMembers} invitesUnlinked=${betaInvitesUnlinked}`,
      );
      this.logger.log(
        `account_deleted_household tombstoneId=${tombstone.id} householdsClosed=${household.households + stragglers.household.households} invitationsRemoved=${household.invitations + stragglers.household.invitations}`,
      );
      this.logger.log(
        `account_deleted_split_costs tombstoneId=${tombstone.id} groupsDeleted=${splitCosts.groupsDeleted + stragglers.splitCosts.groupsDeleted} groupsLeft=${splitCosts.groupsLeft + stragglers.splitCosts.groupsLeft}`,
      );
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

  private async revokeBankConsent(userId: string): Promise<void> {
    try {
      const connections = await this.dataSource.getRepository(BankConnection).find({
        where: { userId },
        select: { id: true, institutionId: true, authType: true },
      });
      await this.bankConsentRevoker.revokeAll(userId, connections);
    } catch (error) {
      this.logger.warn(`Bank consent revoke warning: ${safeErrorSummary(error)}`);
    }
  }
}
