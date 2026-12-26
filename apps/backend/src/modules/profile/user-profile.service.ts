import type { UpdateChecklistRequest, UpdateProfileRequest } from "@flump/api-contract";
import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, IsNull, Repository } from "typeorm";
import type { EntityManager, EntityTarget, ObjectLiteral } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { withdrawAllConsents } from "../../audit/consents";
import { accountDeletedException } from "../../auth/recent-login";
import { PlanService } from "../../billing/plan.service";
import { safeErrorSummary } from "../../common/log-safe";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { rowsOfUser, USER_DATA } from "../../user-data/user-data";
import type { UserData } from "../../user-data/user-data";
import { BANK_CONSENT_REVOKER } from "../banking/bank-consent-revoker";
import type { BankConsentRevoker } from "../banking/bank-consent-revoker";
import { AccountDeletionService } from "../privacy/account-deletion.service";
import { deleteUnusedSignInPeople } from "../privacy/ai-app-sign-in-people";
import { assertBusinessIsTheirsAlone } from "../privacy/business-leave";
import { endRevokedAiAppAuthorizations } from "../privacy/end-ai-app-authorizations";
import { stopSharingHousing } from "../privacy/household-leave";
import { lockUserData, withoutWriteFence } from "../privacy/user-data-lock";
import { stopGivenAccess } from "../privacy/view-access-leave";

import { writeOnboardingSnapshot } from "../snapshots/first-snapshot";
import { updateProfileIn } from "./profile-writes";

import {
  clearFinancialProfileFields,
  FinancialDataResetCounts,
  FormattedProfile,
  formatProfileRow,
  isUniqueViolation,
  PROFILE_UPDATE_DEFAULTS,
  ProfileLifecycle,
  ProfileView,
  ResetFinancialDataResult,
} from "./profile-view";

export type { FormattedProfile, ProfileView, ResetFinancialDataResult } from "./profile-view";

export const EMAIL_LOOKUP_TIMEOUT_MS = 2000;

/**
 * Error class, code and numeric HTTP status only: never `err.message`, so a provider message
 * echoing an email address or user id can never reach logs.
 */
function emailLookupErrorSummary(err: unknown): string {
  if (!(err instanceof Error)) {
    return typeof err;
  }
  const e = err as Error & { code?: unknown; status?: unknown };
  const code = typeof e.code === "string" && e.code.length > 0 ? ` code=${e.code}` : "";
  const status = typeof e.status === "number" ? ` status=${e.status}` : "";
  return `${e.name}${code}${status}`;
}

@Injectable()
export class UserProfileService implements ProfileLifecycle {
  private readonly logger = new Logger(UserProfileService.name);

  constructor(
    @InjectRepository(UserProfile)
    private readonly userProfileRepository: Repository<UserProfile>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(AccountDetail)
    private readonly accountDetailRepository: Repository<AccountDetail>,
    @InjectRepository(BankConnection)
    private readonly bankConnectionRepository: Repository<BankConnection>,
    @Inject(USER_IDENTITY_ADAPTER)
    private readonly identityAdapter: UserIdentityAdapter,
    private readonly dataSource: DataSource,
    @Inject(BANK_CONSENT_REVOKER)
    private readonly bankConsentRevoker: BankConsentRevoker,
    private readonly accountDeletion: AccountDeletionService,
    @Inject(PlanService) private readonly planService: Pick<PlanService, "requirePlus">,
    @Inject(USER_DATA) private readonly userData: Pick<UserData, "tables" | "cascadeOnlyTables">,
  ) {}

  /** Bank-revoke seam (BE-04): never blocks the reset; a failure is logged without detail. */
  private async revokeBankConsent(userId: string, repo: Repository<BankConnection>): Promise<void> {
    try {
      const connections = await repo.find({
        where: { userId },
        select: { id: true, institutionId: true, authType: true },
      });
      await this.bankConsentRevoker.revokeAll(userId, connections ?? []);
    } catch (error) {
      this.logger.warn(`Bank consent revoke warning: ${safeErrorSummary(error)}`);
    }
  }

  formatProfile(profile: UserProfile): FormattedProfile {
    return formatProfileRow(profile);
  }

  /**
   * Lazily creates the profile row on first access. The row is empty defaults only (no
   * fabricated financial data). Two parallel first requests can both miss findOne and
   * both insert; user_id is unique, so the loser gets a unique violation (23505) and
   * re-reads the winner's row. Any other error propagates unchanged.
   */
  private async findOrCreateProfile(
    userId: string,
    defaults: Partial<UserProfile>,
  ): Promise<UserProfile> {
    const existing = await this.userProfileRepository.findOne({ where: { userId } });
    if (existing) {
      return existing;
    }
    // An erased account must not get a fresh profile row from a request made with a token issued
    // before the deletion (WorkOS access tokens stay valid until they expire).
    if (await this.accountDeletion.isErased(userId)) {
      throw accountDeletedException();
    }

    try {
      return await this.userProfileRepository.save(
        this.userProfileRepository.create({ ...defaults, userId }),
      );
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
      const winner = await this.userProfileRepository.findOne({ where: { userId } });
      if (!winner) {
        throw error;
      }
      return winner;
    }
  }

  /**
   * The profile as `getProfile` answers it, read inside a caller's transaction (the workspace's
   * read-only one), or null when the row does not exist yet. Never creates it: that is a write,
   * left to `getProfile`.
   */
  async findProfile(
    manager: EntityManager,
    userId: string,
    email?: string,
  ): Promise<ProfileView | null> {
    const profile = await manager.getRepository(UserProfile).findOne({ where: { userId } });
    return profile ? { ...this.formatProfile(profile), email: email || null } : null;
  }

  async getProfile(userId: string, email?: string): Promise<ProfileView> {
    const profile = await this.findOrCreateProfile(userId, {
      userId,
      firstName: null,
      lastName: null,
      avatarUrl: null,
      currency: "GBP",
      country: "GB",
      employmentType: null,
      annualSalary: null,
      monthlyTakeHome: null,
      secondIncomeMonthly: null,
      hasRentalIncome: false,
      rentalIncomeMonthly: null,
      hasMortgage: false,
      mortgageType: "repayment",
      propertyOwnershipShare: 100.0,
      pensionPercent: null,
      pensionEmployerPercent: null,
      isSalarySacrifice: null,
      isSalarySacrificeEmployerNi: false,
      setupChecklistCompletedSteps: [],
      enabledPages: ["accounts", "budget", "savings", "pension", "mortgage"],
      dashboardWidgets: ["accounts", "budget", "savings", "pension", "mortgage"],
      // Empty: the dashboard's default section order until the user moves a section.
      dashboardWidgetOrder: [],
      onboardingCompleted: false,
      netWorthCountsProperty: true,
      netWorthCountsStudentLoan: false,
      netWorthCountsPension: false,
      partnerMode: false,
    });

    return {
      ...this.formatProfile(profile),
      email: email || null,
    };
  }

  /**
   * Resolves the caller's sign-in email for Profile: WorkOS's
   * answer, bounded by `EMAIL_LOOKUP_TIMEOUT_MS`, else the token's `email` claim, which keeps the old
   * address for a while after a change of email. Any failure, timeout, missing client or missing user
   * falls back to the claim or `null` (never throws); failures log class/code only, never the address
   * or user id.
   */
  async getEmail(userId: string, tokenEmail?: string): Promise<string | null> {
    const claimEmail = tokenEmail?.trim() || null;
    if (!userId) {
      return claimEmail;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const lookup = this.identityAdapter.getUserEmail(userId);
    // Avoid an unhandled rejection if WorkOS rejects after the timeout race already settled.
    lookup.catch(() => undefined);

    try {
      const resolved = await Promise.race([
        lookup,
        new Promise<null>((_, reject) => {
          timer = setTimeout(() => {
            const err = new Error();
            err.name = "TimeoutError";
            reject(err);
          }, EMAIL_LOOKUP_TIMEOUT_MS);
        }),
      ]);
      return resolved?.trim() || claimEmail;
    } catch (error: unknown) {
      this.logger.warn(`Account email lookup failed: ${emailLookupErrorSummary(error)}`);
      return claimEmail;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * `expectedVersion` (from If-Match, BE-09) makes the update conditional: the version claim, the
   * read and the write run in one transaction (updateProfileIn), so a stale ETag (or a profile
   * that does not exist yet) is a 412 and writes nothing, and a validation error after the claim
   * rolls the claim back. Without it the same transaction updates the profile as it stands.
   */
  async updateProfile(
    userId: string,
    body: UpdateProfileRequest,
    email?: string,
    expectedVersion?: Date,
  ): Promise<ProfileView> {
    if (body.goalOrder && body.goalOrder.length > 0) {
      await this.planService.requirePlus(userId);
    }
    if (!expectedVersion) {
      await this.findOrCreateProfile(userId, PROFILE_UPDATE_DEFAULTS(userId));
    }
    const { profile, saved, wasOnboarded } = await this.userProfileRepository.manager.transaction(
      (em) => updateProfileIn(em, userId, body, expectedVersion),
    );

    // E30 D8: finishing onboarding records the first monthly snapshot of the user's accounts.
    if (!wasOnboarded && saved.onboardingCompleted) {
      try {
        await writeOnboardingSnapshot(this.accountRepository, this.accountDetailRepository, userId);
      } catch (error: unknown) {
        // The profile is already saved; a missed first snapshot is recoverable in the check-in.
        this.logger.warn(`First snapshot warning: ${safeErrorSummary(error)}`);
      }
    }

    // Synchronize first/last name with identity provider
    if (body.firstName !== undefined || body.lastName !== undefined) {
      try {
        await this.identityAdapter.updateName(
          userId,
          // null clears the name here; the adapter treats a missing name as "leave alone".
          body.firstName !== undefined
            ? (body.firstName ?? undefined)
            : profile.firstName || undefined,
          body.lastName !== undefined
            ? (body.lastName ?? undefined)
            : profile.lastName || undefined,
        );
      } catch (error: unknown) {
        this.logger.warn(`Identity name sync warning: ${safeErrorSummary(error)}`);
      }
    }

    return {
      ...this.formatProfile(saved),
      email: email || null,
    };
  }

  async resetFinancialData(userId: string, email?: string): Promise<ResetFinancialDataResult> {
    // The reset writes a profile row; never for an erased account (see findOrCreateProfile).
    if (await this.accountDeletion.isErased(userId)) {
      throw accountDeletedException();
    }
    await assertBusinessIsTheirsAlone(this.dataSource, userId);
    // Bank consent first (BE-04 seam, BE-12 fills it): identifiers only, never the stored tokens.
    await this.revokeBankConsent(userId, this.bankConnectionRepository);

    // Every repository comes from the transaction's manager, so the reset commits or rolls back whole.
    const performReset = async (
      repoFor: (entity: EntityTarget<ObjectLiteral>) => Repository<ObjectLiteral>,
    ) => {
      // Rows removed per table, for the audit event. `affected` is a count, never a value.
      const removed = (result: { affected?: number | null } | undefined): number =>
        result?.affected ?? 0;
      const counts: FinancialDataResetCounts = {};
      // The profile row is locked first, as every write that hangs off it locks it (the hours
      // log's add and remove): one in flight finishes before the deletes below, so its row is
      // seen and removed rather than committed after them.
      const profileRepo = repoFor(UserProfile) as Repository<UserProfile>;
      let profile = await profileRepo.findOne({
        where: { userId },
        lock: { mode: "pessimistic_write" },
      });
      // Every registry table marked financial-clear or revoke (M-PRIV1), in deletion order. The
      // profile is the exception: its row stays and its financial fields are cleared below.
      for (const t of this.userData.tables) {
        if (t.entity === UserProfile || t.reset.kind === "keep") {
          continue;
        }
        const repo = repoFor(t.entity);
        if (t.entity === AccountDetail) {
          // Belt and braces: history rows keyed to the user's accounts, whatever their user_id.
          const accounts: Array<{ id: string }> =
            ((await repoFor(Account).find({ where: { userId }, select: { id: true } })) as
              | Array<{ id: string }>
              | undefined) ?? [];
          let n = removed(await repo.delete({ userId }));
          if (accounts.length > 0) {
            n += removed(await repo.delete({ accountId: In(accounts.map((a) => a.id)) }));
          }
          counts[t.key] = n;
          continue;
        }
        counts[t.key] = removed(await repo.delete(rowsOfUser(t, userId)));
      }

      if (!profile) {
        profile = profileRepo.create({ userId });
      } else {
        // Migration before-images hang off the profile row, which a reset keeps, so ON DELETE
        // CASCADE never fires: clear this user's rows here, so no rollback can bring back
        // financial data the user reset (security review, slice 6).
        for (const [table, { parent }] of Object.entries(this.userData.cascadeOnlyTables)) {
          if (parent !== "user_profiles") {
            continue;
          }
          const [exists] = await profileRepo.query<Array<{ t: string | null }>>(
            "SELECT to_regclass($1) AS t",
            [`public.${table}`],
          );
          if (exists?.t) {
            await profileRepo.query(`DELETE FROM "${table}" WHERE "profile_id" = $1`, [profile.id]);
          }
        }
      }
      clearFinancialProfileFields(profile);
      return { saved: await profileRepo.save(profile), counts };
    };

    // Outside the write fence: this transaction takes the exclusive lockUserData itself.
    const { saved, counts } = await withoutWriteFence(() =>
      this.dataSource.transaction(async (manager) => {
        // First statement: serialise with an erasure of the same user, so the tombstone check
        // below sees a committed erasure and a reset never recreates the deleted profile row.
        await lockUserData(manager, userId);
        await assertBusinessIsTheirsAlone(manager, userId);
        if (await this.accountDeletion.isErased(userId, manager)) {
          throw accountDeletedException();
        }
        await stopSharingHousing(manager, userId);
        await stopGivenAccess(manager, userId);
        const result = await performReset((entity) => manager.getRepository(entity));
        // AI apps connected through Flump sign-in are revoked in place, not deleted: a token
        // they hold stays valid until it expires, and a deleted row would be made again on the
        // app's next call.
        await manager
          .getRepository(McpOAuthConnection)
          .update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
        // BE-06: the reset revoked every AI token and bank connection, so their consents close,
        // and the action is recorded in the same transaction.
        await withdrawAllConsents(manager, { userId, kind: "ai_access" });
        await withdrawAllConsents(manager, { userId, kind: "bank_access" });
        await recordAuditEvent(manager, {
          userId,
          action: "financial_data.reset",
          metadata: { removed: result.counts },
        });
        return result;
      }),
    );

    await endRevokedAiAppAuthorizations(
      {
        connections: this.dataSource.getRepository(McpOAuthConnection),
        identity: this.identityAdapter,
      },
      userId,
    );
    await deleteUnusedSignInPeople({ db: this.dataSource, identity: this.identityAdapter });

    // One structured event after the transaction has committed: row counts only, no user id (S6),
    // amounts, names or email. The audit row written above holds the user id, and the request id
    // the logger attaches joins this line to it. A logging failure never turns a completed reset
    // into an error.
    try {
      this.logger.log({ event: "financial_data_reset", removed: counts });
    } catch {
      // logging failure is ignored
    }

    return {
      success: true,
      message: "All financial data has been reset",
      profile: {
        ...this.formatProfile(saved),
        email: email || null,
      },
    };
  }

  /**
   * Sets one named step done or not done, or records that the person closed the checklist
   * (decision 13). Unconditional by contract: each change names exactly what it sets.
   */
  async updateChecklist(
    userId: string,
    change: UpdateChecklistRequest,
    email?: string,
  ): Promise<ProfileView> {
    await this.findOrCreateProfile(userId, {
      userId,
      currency: "GBP",
      country: "GB",
      employmentType: null,
      annualSalary: null,
      monthlyTakeHome: null,
      secondIncomeMonthly: null,
      hasRentalIncome: false,
      rentalIncomeMonthly: null,
      hasMortgage: false,
      propertyOwnershipShare: 100.0,
      pensionPercent: null,
      pensionEmployerPercent: null,
      isSalarySacrifice: null,
      setupChecklistCompletedSteps: [],
      onboardingCompleted: false,
    });

    // Read again under its lock: a save writes the whole row back, so one read earlier would undo
    // a change of country (or any other edit) that landed in between.
    const saved = await this.userProfileRepository.manager.transaction(async (em) => {
      const profiles = em.getRepository(UserProfile);
      const profile = await profiles.findOneOrFail({
        where: { userId },
        lock: { mode: "for_no_key_update" },
      });
      if (change.dismissed !== undefined) {
        profile.setupChecklistDismissed = change.dismissed;
      } else {
        // The contract requires both when `dismissed` is absent.
        const step = change.step ?? "";
        const steps = profile.setupChecklistCompletedSteps ?? [];
        const others = steps.filter((s) => s !== step);
        const ticked = steps.includes(step) ? steps : [...steps, step];
        profile.setupChecklistCompletedSteps = change.completed === true ? ticked : others;
      }
      return profiles.save(profile);
    });
    // Same shape as GET /user-profile, email included (E21).
    return { ...this.formatProfile(saved), email: email || null };
  }

  /**
   * Triggers a WorkOS password reset for the caller's own address. The address is
   * resolved server-side from the user id (never from the request). Failures are
   * reported honestly as a generic 503 (no provider message is echoed; only the
   * error class/code is logged) so the UI can show its error state.
   */
  async sendPasswordReset(userId: string): Promise<{ success: true }> {
    const fail = (): never => {
      throw new ServiceUnavailableException("Password reset is unavailable. Please try again.");
    };
    if (!userId) {
      return fail();
    }
    try {
      const email = await this.identityAdapter.getUserEmail(userId);
      if (!email) {
        this.logger.warn("Password reset failed: email not resolved");
        return fail();
      }
      await this.identityAdapter.sendPasswordReset(email);
    } catch (error: unknown) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      const e = typeof error === "object" && error !== null ? error : undefined;
      const name = e && "name" in e ? e.name : undefined;
      const code = e && "code" in e ? e.code : undefined;
      this.logger.warn(
        `Password reset failed: ${String(name ?? "Error")}${code ? ` (${String(code)})` : ""}`,
      );
      return fail();
    }
    return { success: true };
  }
}
