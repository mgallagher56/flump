import {
  AccountSubtype,
  Currency,
  HOUSEHOLD_INVITATION_TTL_HOURS,
  HouseholdBudgetLineRef,
  HouseholdInvitationToken,
  issuesFromZodError,
  StoredAccountType,
  UpdateHouseholdAccountMatchRequest,
  UpdateHouseholdIncomeComparisonSharingRequest,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdSharedAccountPastRequest,
  UpdateHouseholdSharedAccountRequest,
  UpdateHouseholdSharedBudgetLineRequest,
  Uuid,
} from "@flump/api-contract";
import type {
  AcceptHouseholdInvitationResponse,
  CreateHouseholdInvitationResponse,
  HouseholdBudgetResponse,
  HouseholdCheckInResponse,
  HouseholdChildBenefitChargeResponse,
  HouseholdDoneResponse,
  HouseholdInvitationPreviewResponse,
  HouseholdResponse,
  HouseholdRetirementResponse,
  HouseholdViewAccount,
  HouseholdViewResponse,
  UpdateHouseholdAccountMatchResponse,
  UpdateHouseholdIncomeComparisonSharingResponse,
  UpdateHouseholdRetirementSharingResponse,
  UpdateHouseholdRetirementTargetResponse,
  UpdateHouseholdSharedAccountPastResponse,
  UpdateHouseholdSharedAccountResponse,
  UpdateHouseholdSharedBudgetLineResponse,
} from "@flump/api-contract";
import {
  applyAccountShare,
  buildHouseholdPicture,
  combineHouseholdRetirement,
  convertHouseholdAccounts,
  compareHouseholdAdjustedNetIncome,
  getUkCalendarDate,
  HOUSEHOLD_HOUSING_LINE,
  householdIncomeComparisonTaxYear,
  isCheckInLiability,
  profileFactsFromProfile,
  resolveAccountOwnership,
  selectHouseholdNetWorthSeries,
} from "@flump/finance-engine";
import type { RawAccount } from "@flump/finance-engine";
import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/audit-events";
import { hashInviteToken, newInviteToken } from "../../common/invite-token";
import { parseRows } from "../../common/parse-rows";
import { isHouseholdEnabled } from "../../config/household-gate";
import { FeatureStatesService } from "../../features/feature-states.service";
import { readName } from "../../security/name-cipher";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import { AccountDeletionService } from "../privacy/account-deletion.service";
import { leaveHousehold } from "../privacy/household-leave";
import { lockUserDataShared, withoutWriteFence } from "../privacy/user-data-lock";
import { householdBudgetIn, readHouseholdBudget } from "./household-budget-rows";
import {
  householdCurrenciesDiffer,
  householdRatesUnavailable,
  isMixedCurrencyHousehold,
  readWithHouseholdRates,
} from "./household-currency";
import { loadIncomeComparisonFacts } from "./household-income-comparison-rows";
import {
  isRetirementEstimateDue,
  keptRetirementMember,
  workOutKeptRetirement,
} from "./household-kept-retirement";
import {
  householdBudgetSources,
  householdCheckInSources,
  householdIncomeComparisonSources,
  householdRetirementSources,
  householdVisibleAccounts,
} from "./household-visibility";
import type { HouseholdVisibleAccount } from "./household-visibility";

/**
 * First key of the two-key advisory lock taken per person while their household state changes
 * ("HOUS" in ASCII): creating a link, accepting one (both people, in sorted order) and leaving.
 */
const HOUSEHOLD_LOCK_NAMESPACE = 0x48_4f_55_53;

/** One 410 for every unusable link, saying nothing of why (G8). */
const householdInviteUnusable = () =>
  new GoneException({
    statusCode: 410,
    error: "invite_unusable",
    message: "This invitation link cannot be used.",
  });

/** The caller is already in a household: their own state, so it tells them nothing new. */
const alreadyInHousehold = () =>
  new ConflictException({
    statusCode: 409,
    error: "already_in_household",
    message: "You are already in a household.",
  });

/** The caller is in no household (not the switch's 404: that one is the unknown-route answer). */
const householdNotFound = () =>
  new NotFoundException({
    statusCode: 404,
    error: "household_not_found",
    message: "You are not in a household.",
  });

/**
 * Not one of the caller's own accounts: the same answer for another person's account and for an id
 * that does not exist, so it says nothing about anyone else's accounts (G3).
 */
const accountNotFound = () => new NotFoundException("Account not found");

/** The shared budget with no recent rate for an amount it needs: no figure, not even a line. */
const NO_BUDGET_FIGURES = {
  lines: [],
  categories: [],
  totalMonthly: null,
  countsJointLines: false,
  breathingRoom: null,
  breathingRoomMissing: null,
  conversion: null,
} satisfies Omit<HouseholdBudgetResponse, "yours">;

/**
 * Not one of the caller's own spending lines: the same answer for another person's line, an income
 * line and an id that does not exist (G3).
 */
const budgetLineNotFound = () => new NotFoundException("Budget line not found");

/**
 * One body field read with the contract's own body schema: anything that fails it is the 400 the
 * contract interceptor gives, also given here so it holds with enforcement off. A share choice that
 * is not a real boolean is never read as "stop sharing".
 */
function parseBodyField<T>(schema: z.ZodType<T>, value: unknown, field: string): T {
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues: issuesFromZodError(result.error).map((issue) => ({ ...issue, path: `body.${field}` })),
  });
}

const parseSharedChoice = (shared: unknown): boolean =>
  parseBodyField(UpdateHouseholdSharedAccountRequest.shape.shared, shared, "shared");

/** The switch is off: the same answer as a route that does not exist. Defence in depth only. */
const switchedOff = () => new NotFoundException("Not found");

const acceptRefusal = (outcome: AcceptRefused["outcome"]) => {
  switch (outcome) {
    case "already-in-household":
      return alreadyInHousehold();
    case "unusable":
      return householdInviteUnusable();
  }
};

/** Thrown inside the accept transaction to roll it back, so the link is not used up. */
class AcceptRefused extends Error {
  constructor(readonly outcome: "unusable" | "already-in-household") {
    super(outcome);
  }
}

const iso = (value: Date): string => value.toISOString();

/**
 * The other member's first name as the household shows it: decrypted in app code under its own
 * profile row (E36 H4; raw SQL is not seen by the name subscriber), then trimmed. Blank is none.
 */
function partnerFirstName(row: z.infer<typeof NameRow> | undefined): string | null {
  const plain = readName("user_profiles", "first_name", row?.id, row?.first_name ?? null);
  const trimmed = plain?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/** Row shapes of the raw queries below, as `pg` returns them (timestamptz as Date, numeric as string). */
const AnyRow = z.object({});
const MemberRow = z.object({
  household_id: z.string(),
  shares_retirement_estimate: z.boolean(),
  shares_income_comparison: z.boolean(),
});
const IncomeComparisonSharingRow = z.object({ shares_income_comparison: z.boolean() });
const StoredIncomeComparisonRow = z.object({
  id: z.string(),
  income_comparison_higher_slot: z.number().nullable(),
  income_comparison_worked_out_at: z.date().nullable(),
});
/**
 * How long the household keeps its answer to whose income is higher before working it out again
 * (owner, 21 December 2026; DPIA 12B): 30 days. Without it a member could change their own saved
 * salary over and over and narrow down the other's income; with it, one step a month at most.
 */
const INCOME_COMPARISON_KEPT_MS = 30 * 24 * 60 * 60 * 1000;
const RetirementSharingRow = z.object({ shares_retirement_estimate: z.boolean() });
const RetirementTargetRow = z.object({ retirement_target_yearly_gbp: z.string().nullable() });
const ExpiresRow = z.object({ expires_at: z.date() });
/** The other member's profile id and stored first name (encrypted under E36 H4 when switched on). */
const NameRow = z.object({ id: z.string().nullable(), first_name: z.string().nullable() });
const InviterRow = z.object({ inviter_user_id: z.string() });
const IdRow = z.object({ id: z.string() });
const SharedAccountRow = z.object({ id: z.string(), includes_past: z.boolean() });
const OwnedRow = z.object({ owned: z.boolean() });
const MatchPairRow = z.object({ own_type: z.string(), shared_type: z.string() });

const PG_UNIQUE_VIOLATION = "23505";
const PG_FOREIGN_KEY_VIOLATION = "23503";
const hasPgCode = (err: unknown, code: string): boolean =>
  typeof err === "object" &&
  err !== null &&
  ((err as { code?: unknown }).code === code ||
    (err as { driverError?: { code?: unknown } }).driverError?.code === code);
const isUniqueViolation = (err: unknown): boolean => hasPgCode(err, PG_UNIQUE_VIOLATION);

/**
 * Shares one account. `own` reads the caller's own open account (`a.user_id = $1`) and the INSERT
 * writes only what it found, for a household the caller is a member of, so no row for another
 * person's account can be written. A closed account is not found: closing one stops its sharing.
 * The account is held (FOR SHARE) until this commits, so one being closed at the same moment is
 * either seen as closed here, or is closed after this and takes this share away. Only balances from
 * this London month on are shared: `includes_past` starts off. Sharing an account already shared
 * changes nothing, the month it began and the choice about past balances included.
 */
const SHARE_ACCOUNT_SQL = `
  WITH own AS (
    SELECT a."id", a."user_id" FROM "accounts" a
    WHERE a."id" = $2 AND a."user_id" = $1 AND a."closed_on" IS NULL
    FOR SHARE OF a
  ), ins AS (
    INSERT INTO "household_shared_accounts"
      ("household_id", "account_id", "user_id", "shares_from", "includes_past")
    SELECT v."household_id", own."id", own."user_id",
           date_trunc('month', now() AT TIME ZONE 'Europe/London')::date, false
    FROM own
    JOIN "household_members" v ON v."user_id" = own."user_id" AND v."household_id" = $3
    ON CONFLICT ("household_id", "account_id") DO NOTHING
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM own) AS "owned"`;

/**
 * Changes whether one shared account shows its balances from before the sharing began. Only an
 * existing share of the caller's own account in the household they are in: it never makes one.
 */
const SHARE_PAST_BALANCES_SQL = `
  WITH upd AS (
    UPDATE "household_shared_accounts" s SET "includes_past" = $3
    FROM "accounts" a, "household_members" v
    WHERE s."account_id" = $2 AND s."user_id" = $1
      AND a."id" = s."account_id" AND a."user_id" = s."user_id"
      AND v."user_id" = s."user_id" AND v."household_id" = s."household_id"
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM upd) AS "owned"`;

/** Stops sharing one account: only the caller's own share of their own account is deleted. */
const UNSHARE_ACCOUNT_SQL = `
  WITH own AS (
    SELECT a."id" FROM "accounts" a WHERE a."id" = $2 AND a."user_id" = $1
  ), del AS (
    DELETE FROM "household_shared_accounts" s
    WHERE s."account_id" = $2 AND s."user_id" = $1 AND s."account_id" IN (SELECT "id" FROM own)
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM own) AS "owned"`;

/**
 * The two accounts of one match, both open: the caller's own joint account, and a joint account the other
 * member shares with the household ($4) in the same currency. The caller's account and the share are
 * held until the match is saved, so neither can go in between; a shared account that stops being
 * joint is left out when read. No row when any of it fails, so the caller cannot tell which (G3).
 */
const MATCH_PAIR_SQL = `
  SELECT mine."type" AS "own_type", theirs."type" AS "shared_type"
  FROM "accounts" mine
  JOIN "household_shared_accounts" s
    ON s."share_ref" = $3 AND s."household_id" = $4 AND s."user_id" <> mine."user_id"
  JOIN "accounts" theirs
    ON theirs."id" = s."account_id" AND theirs."user_id" = s."user_id"
      AND theirs."ownership" = 'joint' AND theirs."currency" = mine."currency"
      AND theirs."closed_on" IS NULL
  WHERE mine."id" = $2 AND mine."user_id" = $1 AND mine."ownership" = 'joint'
    AND mine."closed_on" IS NULL
  FOR SHARE OF mine, s`;

/**
 * Shares one budget line, as SHARE_ACCOUNT_SQL shares an account. The INSERT itself checks that the
 * line is the caller's own, that it is not income (nobody's pay is ever shared this way), that it is
 * not the line linked to their saved rent or mortgage (shared as "housing") and that the caller is a
 * member of the household it names. The line is held (FOR SHARE) until the share is saved, so one
 * turned into income at the same moment either is seen here or takes this share away with it
 * (TRG_budget_entries_stop_sharing).
 */
const SHARE_BUDGET_LINE_SQL = `
  WITH own AS (
    SELECT b."id", b."user_id" FROM "budget_entries" b
    WHERE b."id" = $2 AND b."user_id" = $1 AND b."is_income" = false
      AND b."link_kind" IS DISTINCT FROM 'housing'
    FOR SHARE OF b
  ), ins AS (
    INSERT INTO "household_shared_budget_entries" ("household_id", "budget_entry_id", "user_id")
    SELECT v."household_id", own."id", own."user_id"
    FROM own
    JOIN "household_members" v ON v."user_id" = own."user_id" AND v."household_id" = $3
    ON CONFLICT ("household_id", "budget_entry_id") DO NOTHING
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM own) AS "owned"`;

/** Stops sharing one line: only the caller's own share of their own line is deleted. */
const UNSHARE_BUDGET_LINE_SQL = `
  WITH own AS (
    SELECT b."id" FROM "budget_entries" b WHERE b."id" = $2 AND b."user_id" = $1
  ), del AS (
    DELETE FROM "household_shared_budget_entries" s
    WHERE s."budget_entry_id" = $2 AND s."user_id" = $1
      AND s."budget_entry_id" IN (SELECT "id" FROM own)
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM own) AS "owned"`;

/** A stored subtype the contract knows, else null. */
const knownSubtype = (stored: string | null): HouseholdViewAccount["accountSubtype"] => {
  const parsed = AccountSubtype.safeParse(stored);
  return parsed.success ? parsed.data : null;
};

/** No profile is shared into the household view, so the picture's take-home stays unknown. */
const NO_SHARED_PROFILE = profileFactsFromProfile(null);

/** A visible account as the engine reads it: the stored fields only. */
const toRawAccount = (a: HouseholdVisibleAccount): RawAccount => ({
  id: a.id,
  name: a.name,
  type: a.type,
  accountSubtype: a.accountSubtype,
  childMoney: a.childMoney,
  heldBefore: a.heldBefore,
  linkedAccountId: a.linkedAccountId,
  repaymentType:
    a.repaymentType === "interest-only" || a.repaymentType === "repayment" ? a.repaymentType : null,
  balance: a.balance,
  interestRate: a.interestRate,
  monthlyContribution: a.monthlyContribution,
  creditLimit: a.creditLimit,
  promoZeroPercentUntil: a.promoZeroPercentUntil,
  termMonths: a.termMonths,
  fixedRateEndDate: a.fixedRateEndDate,
  currency: a.currency,
  isCurrent: a.isCurrent,
  ownership: a.ownership,
  sharePercent: a.sharePercent,
});

/**
 * Households for couples (E34 C3), behind the household switch. Two equal people, no administrator:
 * nothing here changes the other person's settings or reads anything of theirs except the joint
 * accounts they chose to share, and their first name. Every method refuses while the switch is off
 * (the routes' middleware already answers first); erasure and export run whatever the switch says
 * and live in the privacy module.
 *
 * Logs carry event names and counts only: never a token, its hash or a user id.
 */
@Injectable()
export class HouseholdService {
  private readonly logger = new Logger(HouseholdService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly deletion: AccountDeletionService,
    private readonly exchangeRates: ExchangeRatesService,
    private readonly features: FeatureStatesService,
  ) {}

  private assertEnabled(): void {
    if (!isHouseholdEnabled(process.env)) {
      throw switchedOff();
    }
  }

  /** The two-key advisory lock on each person's household state, in sorted order. */
  private async lockHouseholdState(m: EntityManager, userIds: Array<string>): Promise<void> {
    for (const id of [...new Set(userIds)].sort()) {
      await m.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [
        HOUSEHOLD_LOCK_NAMESPACE,
        id,
      ]);
    }
  }

  /** For the figures worked out from UK rules: two people in different currencies get a 409. */
  private async assertOneCurrency(m: EntityManager | DataSource, userId: string): Promise<void> {
    if (await isMixedCurrencyHousehold(m, userId)) {
      throw householdCurrenciesDiffer();
    }
  }

  private async isMember(m: EntityManager | DataSource, userId: string): Promise<boolean> {
    const rows = parseRows(
      "household.is-member",
      AnyRow,
      await m.query(`SELECT 1 FROM "household_members" WHERE "user_id" = $1`, [userId]),
    );
    return rows.length > 0;
  }

  /**
   * The caller's own state. `withName` is the other member's first name from their own profile,
   * trimmed, else null; nothing else about them (coordinator ruling, 25 Nov 2026).
   */
  async get(userId: string): Promise<HouseholdResponse> {
    this.assertEnabled();
    const members = parseRows(
      "household.get.member",
      MemberRow,
      await this.dataSource.query(
        `SELECT "household_id", "shares_retirement_estimate",
                "shares_income_comparison"
         FROM "household_members" WHERE "user_id" = $1`,
        [userId],
      ),
    );
    const invitations = parseRows(
      "household.get.invitation",
      ExpiresRow,
      await this.dataSource.query(
        `SELECT "expires_at" FROM "household_invitations"
         WHERE "inviter_user_id" = $1 AND "expires_at" > now()`,
        [userId],
      ),
    );
    const member = members[0];
    let household: HouseholdResponse["household"] = null;
    if (member) {
      const names = parseRows(
        "household.get.with-name",
        NameRow,
        await this.dataSource.query(
          `SELECT p."id"::text AS "id", p."first_name"
           FROM "household_members" o
           LEFT JOIN "user_profiles" p ON p."user_id" = o."user_id"
           WHERE o."household_id" = $1 AND o."user_id" <> $2`,
          [member.household_id, userId],
        ),
      );
      const shared = parseRows(
        "household.get.shared-accounts",
        SharedAccountRow,
        await this.dataSource.query(
          `SELECT s."account_id" AS "id", s."includes_past"
           FROM "household_shared_accounts" s
           JOIN "accounts" a ON a."id" = s."account_id" AND a."user_id" = s."user_id"
           WHERE s."household_id" = $1 AND s."user_id" = $2
           ORDER BY s."account_id"`,
          [member.household_id, userId],
        ),
      );
      household = {
        sharesJointSummary: false,
        withName: partnerFirstName(names[0]),
        sharesRetirementEstimate: member.shares_retirement_estimate === true,
        sharesIncomeComparison: member.shares_income_comparison === true,
        currenciesDiffer: await isMixedCurrencyHousehold(this.dataSource, userId),
        sharedAccountIds: shared.map((row) => row.id),
        pastBalancesAccountIds: shared.flatMap((row) => (row.includes_past ? [row.id] : [])),
      };
    }
    const invitation = invitations[0];
    return {
      household,
      invitation: invitation ? { expiresAt: iso(invitation.expires_at) } : null,
    };
  }

  /**
   * A new link, replacing the caller's previous one. The raw token is returned here once and never
   * stored or logged: only its SHA-256 hash is kept. 409 when the caller is already in a household.
   */
  async createInvitation(userId: string): Promise<CreateHouseholdInvitationResponse> {
    this.assertEnabled();
    const token = newInviteToken();
    const expiresAt = await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      await this.lockHouseholdState(m, [userId]);
      if (await this.isMember(m, userId)) {
        throw alreadyInHousehold();
      }
      const rows = parseRows(
        "household.create-invitation",
        ExpiresRow,
        await m.query(
          `INSERT INTO "household_invitations" ("token_hash", "inviter_user_id", "expires_at")
           VALUES ($1, $2, now() + make_interval(hours => $3))
           ON CONFLICT ("inviter_user_id") DO UPDATE
             SET "token_hash" = EXCLUDED."token_hash", "created_at" = now(),
                 "expires_at" = EXCLUDED."expires_at"
           RETURNING "expires_at"`,
          [hashInviteToken(token), userId, HOUSEHOLD_INVITATION_TTL_HOURS],
        ),
      );
      const row = rows[0];
      if (!row) {
        throw new Error("household invitation insert returned no row");
      }
      return row.expires_at;
    });
    this.logger.log("household_invitation_created");
    return { token, expiresAt: iso(expiresAt) };
  }

  /** Cancels the caller's open link. The same answer whether or not there was one. */
  async cancelInvitation(userId: string): Promise<HouseholdDoneResponse> {
    this.assertEnabled();
    await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      await this.lockHouseholdState(m, [userId]);
      await m.query(`DELETE FROM "household_invitations" WHERE "inviter_user_id" = $1`, [userId]);
    });
    return { success: true };
  }

  /**
   * The usable link's inviter, or null for any unusable one: malformed, unknown, expired, the
   * caller's own, an erased inviter, or an inviter now in a household.
   */
  private async usableInviter(
    m: EntityManager,
    callerId: string,
    tokenHash: string,
  ): Promise<string | null> {
    const rows = parseRows(
      "household.usable-inviter",
      InviterRow,
      await m.query(
        `SELECT "inviter_user_id" FROM "household_invitations"
         WHERE "token_hash" = $1 AND "expires_at" > now() AND "inviter_user_id" <> $2`,
        [tokenHash, callerId],
      ),
    );
    const inviter = rows[0]?.inviter_user_id;
    if (!inviter) {
      return null;
    }
    if (await this.deletion.isErasedForWrite(inviter, m)) {
      return null;
    }
    if (await this.isMember(m, inviter)) {
      return null;
    }
    return inviter;
  }

  /**
   * What joining shares: nothing (G8). The same checks as accepting, without using the link up.
   * No inviter name and no figure, and nothing about which currency either person uses.
   */
  async previewInvitation(
    userId: string,
    token: unknown,
  ): Promise<HouseholdInvitationPreviewResponse> {
    this.assertEnabled();
    if (await this.isMember(this.dataSource, userId)) {
      throw alreadyInHousehold();
    }
    const parsedToken = HouseholdInvitationToken.safeParse(token);
    if (!parsedToken.success) {
      this.logger.warn("household_invitation_preview_refused reason=unusable");
      throw householdInviteUnusable();
    }
    const inviter = await this.dataSource.transaction((m) =>
      this.usableInviter(m, userId, hashInviteToken(parsedToken.data)),
    );
    if (!inviter) {
      this.logger.warn("household_invitation_preview_refused reason=unusable");
      throw householdInviteUnusable();
    }
    return { shares: [] };
  }

  /**
   * Accepts a link: single use, bound to the accepting account by the membership row. The caller's
   * own state is checked first (409), before any token lookup, so the answer is no oracle. Then, in
   * one transaction: the shared user-data lock on both people in sorted order (so an erasure of
   * either serialises with this), the link claimed by one conditional DELETE (so two people racing
   * for one link cannot both win), the inviter checked (not erased, not in a household), the
   * household and both member rows (sharing off for both, G2) written, and the caller's own open
   * link removed. Any refusal or unique violation rolls the whole transaction back, so the link is
   * not used up by a refused attempt.
   */
  async acceptInvitation(
    userId: string,
    token: unknown,
  ): Promise<AcceptHouseholdInvitationResponse> {
    this.assertEnabled();
    if (await this.isMember(this.dataSource, userId)) {
      throw alreadyInHousehold();
    }
    const parsedToken = HouseholdInvitationToken.safeParse(token);
    if (!parsedToken.success) {
      this.logger.warn("household_invitation_accept_refused reason=unusable");
      throw householdInviteUnusable();
    }
    const tokenHash = hashInviteToken(parsedToken.data);
    try {
      await this.dataSource.transaction(async (m) => {
        const found = parseRows(
          "household.accept.find",
          InviterRow,
          await m.query(
            `SELECT "inviter_user_id" FROM "household_invitations" WHERE "token_hash" = $1`,
            [tokenHash],
          ),
        );
        const inviter = found[0]?.inviter_user_id;
        if (!inviter || inviter === userId) {
          throw new AcceptRefused("unusable");
        }
        for (const id of [inviter, userId].sort()) {
          await lockUserDataShared(m, id);
        }
        await this.lockHouseholdState(m, [inviter, userId]);
        if (await this.isMember(m, userId)) {
          throw new AcceptRefused("already-in-household");
        }
        const claimed = parseRows(
          "household.accept.claim",
          InviterRow,
          await m.query(
            `DELETE FROM "household_invitations"
             WHERE "token_hash" = $1 AND "expires_at" > now() AND "inviter_user_id" <> $2
             RETURNING "inviter_user_id"`,
            [tokenHash, userId],
          ),
        );
        if (claimed[0]?.inviter_user_id !== inviter) {
          throw new AcceptRefused("unusable");
        }
        if (await this.deletion.isErasedForWrite(inviter, m)) {
          throw new AcceptRefused("unusable");
        }
        if (await this.isMember(m, inviter)) {
          throw new AcceptRefused("unusable");
        }
        const households = parseRows(
          "household.accept.create",
          IdRow,
          await m.query(`INSERT INTO "households" DEFAULT VALUES RETURNING "id"`),
        );
        const householdId = households[0]?.id;
        if (!householdId) {
          throw new Error("household insert returned no row");
        }
        await m.query(
          `INSERT INTO "household_members" ("household_id", "user_id", "slot")
           VALUES ($1, $2, 1), ($1, $3, 2)`,
          [householdId, inviter, userId],
        );
        await m.query(`DELETE FROM "household_invitations" WHERE "inviter_user_id" = $1`, [userId]);
        // H6: the trail of the person who accepted only, naming neither the inviter nor the
        // household. The inviter's trail holds their own actions, and this was not one.
        await recordAuditEvent(m, { userId, action: "household.joined" });
      });
    } catch (error) {
      if (error instanceof AcceptRefused) {
        this.logger.warn(`household_invitation_accept_refused reason=${error.outcome}`);
        throw acceptRefusal(error.outcome);
      }
      if (isUniqueViolation(error)) {
        this.logger.warn("household_invitation_accept_refused reason=conflict");
        if (await this.isMember(this.dataSource, userId)) {
          throw alreadyInHousehold();
        }
        throw householdInviteUnusable();
      }
      throw error;
    }
    this.logger.log("household_invitation_accepted");
    return { status: "joined" };
  }

  /**
   * Leave at once, alone: the household closes and the caller's open link goes. No approval, no
   * notice, no message (CD6, G5). The same answer whether or not there was anything to leave.
   * Leaving a household goes on the leaver's own audit trail and nowhere else (H6): the other
   * person's trail says nothing. Erasing an account calls `leaveHousehold` itself and records only
   * `user.deleted`.
   */
  async leave(userId: string): Promise<HouseholdDoneResponse> {
    this.assertEnabled();
    await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      await this.lockHouseholdState(m, [userId]);
      const { households } = await leaveHousehold(m, userId);
      if (households > 0) {
        await recordAuditEvent(m, { userId, action: "household.left" });
      }
    });
    return { success: true };
  }

  /**
   * Share one of the caller's own accounts with their household, or stop (E34 C4). Only the owner
   * can (G2): another person's account and an id that does not exist get the same 404. 404
   * `household_not_found` when the caller is in no household. The household row is held (FOR KEY
   * SHARE) while the share is written, so the other member leaving waits for this to commit and
   * then removes the share with the household. Nothing is logged or told to the other member (G4).
   */
  async updateSharedAccount(
    userId: string,
    accountId: unknown,
    sharedInput: unknown,
  ): Promise<UpdateHouseholdSharedAccountResponse> {
    this.assertEnabled();
    const shared = parseSharedChoice(sharedInput);
    const parsedId = Uuid.safeParse(accountId);
    if (!parsedId.success) {
      throw accountNotFound();
    }
    const id = parsedId.data;
    let outcome: "done" | "no-household" | "not-found";
    try {
      outcome = await this.dataSource.transaction(async (m) => {
        await lockUserDataShared(m, userId);
        // One at a time: an "off" never answers while an earlier "on" is still being saved.
        await this.lockHouseholdState(m, [userId]);
        const households = parseRows(
          "household.shared-accounts.household",
          IdRow,
          await m.query(
            `SELECT h."id" FROM "households" h
             JOIN "household_members" v ON v."household_id" = h."id"
             WHERE v."user_id" = $1
             FOR KEY SHARE OF h`,
            [userId],
          ),
        );
        const householdId = households[0]?.id;
        if (!householdId) {
          return "no-household";
        }
        const rows = parseRows(
          "household.shared-accounts.write",
          OwnedRow,
          shared
            ? await m.query(SHARE_ACCOUNT_SQL, [userId, id, householdId])
            : await m.query(UNSHARE_ACCOUNT_SQL, [userId, id]),
        );
        return rows[0]?.owned === true ? "done" : "not-found";
      });
    } catch (error) {
      // The account was deleted between the check and the insert: it is no longer the caller's.
      if (hasPgCode(error, PG_FOREIGN_KEY_VIOLATION)) {
        throw accountNotFound();
      }
      throw error;
    }
    if (outcome === "no-household") {
      throw householdNotFound();
    }
    if (outcome === "not-found") {
      throw accountNotFound();
    }
    return { accountId: id, shared };
  }

  /**
   * Show, or stop showing, one shared account's balances from before the sharing began (owner, 23
   * December 2026). An account the caller does not share, another person's and one that does not
   * exist are the same 404, and so is everything when the caller is in no household: there is then
   * no share to change. Nothing is logged or told to the other member (G4).
   */
  async updateSharedAccountPast(
    userId: string,
    accountId: unknown,
    includesPastInput: unknown,
  ): Promise<UpdateHouseholdSharedAccountPastResponse> {
    this.assertEnabled();
    const includesPast = parseBodyField(
      UpdateHouseholdSharedAccountPastRequest.shape.includesPast,
      includesPastInput,
      "includesPast",
    );
    const parsedId = Uuid.safeParse(accountId);
    if (!parsedId.success) {
      throw accountNotFound();
    }
    const id = parsedId.data;
    const rows = await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      // One at a time with sharing and leaving: an "off" never answers before an earlier "on".
      await this.lockHouseholdState(m, [userId]);
      return parseRows(
        "household.shared-accounts.past-balances",
        OwnedRow,
        await m.query(SHARE_PAST_BALANCES_SQL, [userId, id, includesPast]),
      );
    });
    if (rows[0]?.owned !== true) {
      throw accountNotFound();
    }
    return { accountId: id, includesPast };
  }

  /**
   * The household view (E34 C4): the accounts each member shares, the caller's and the other
   * member's, and the household net worth over them (buildHouseholdPicture, each person's shared
   * rows as one side). What may be read is decided by householdVisibleAccounts alone; nothing about
   * an account that is not shared is read or returned (G3). No link between two copies of one joint
   * account is stored yet, so each copy counts at its owner's share. Every amount kept in another
   * currency is converted into the caller's before anything is added (convertHouseholdAccounts). 404
   * `household_not_found` when the caller is in no household.
   */
  async view(userId: string, now: Date = new Date()): Promise<HouseholdViewResponse> {
    this.assertEnabled();
    const { found, rates, conversion } = await readWithHouseholdRates(
      this.exchangeRates,
      async () => {
        const visible = await householdVisibleAccounts(this.dataSource.manager, userId);
        if (!visible) {
          throw householdNotFound();
        }
        return { ...visible, kept: visible.accounts.map((a) => a.currency) };
      },
      now,
    );
    if (rates === null) {
      throw householdRatesUnavailable();
    }
    const converted = convertHouseholdAccounts(found.accounts, rates);
    if (converted === null) {
      throw new Error("household view: a currency has no loaded rate");
    }
    // E36 H4: raw SQL skips the entity subscriber, so decrypt here.
    const accounts = converted.map((a) => ({
      ...a,
      name: readName("accounts", "name", a.id, a.name) ?? "",
    }));
    const rowsOf = (who: "you" | "other") =>
      accounts.filter((a) => a.addedBy === who).map(toRawAccount);
    const picture = buildHouseholdPicture({
      a: { profile: NO_SHARED_PROFILE, accounts: rowsOf("you") },
      b: { profile: NO_SHARED_PROFILE, accounts: rowsOf("other") },
    });
    const historyOf = (who: "you" | "other") =>
      accounts
        .filter((a) => a.addedBy === who)
        .map((a) => ({ ...toRawAccount(a), history: a.history }));
    const netWorthHistory = selectHouseholdNetWorthSeries({
      a: historyOf("you"),
      b: historyOf("other"),
    });
    const items: Array<HouseholdViewAccount> = accounts.map((a) => {
      const raw = toRawAccount(a);
      const ownership = resolveAccountOwnership(raw);
      return {
        accountId: a.addedBy === "you" ? a.id : null,
        name: a.name,
        // The database's type check keeps every stored type in the contract's list.
        type: StoredAccountType.parse(a.type),
        // A subtype the contract does not know is shown as none rather than failing the view.
        accountSubtype: knownSubtype(a.accountSubtype),
        childMoney: a.childMoney,
        ownership,
        wholeBalance: a.balance,
        myShare:
          a.addedBy === "you" && ownership === "joint" ? applyAccountShare(a.balance, raw) : null,
        addedBy: a.addedBy,
        history: a.history,
        original: a.original,
      };
    });
    items.sort(
      (x, y) =>
        x.name.localeCompare(y.name, "en-GB") ||
        x.addedBy.localeCompare(y.addedBy) ||
        x.wholeBalance - y.wholeBalance,
    );
    return {
      accounts: items,
      netWorth: {
        netWorth: picture.netWorth.netWorth,
        totalAssets: picture.netWorth.totalAssets,
        totalLiabilities: picture.netWorth.totalLiabilities,
      },
      netWorthHistory,
      conversion,
    };
  }

  /**
   * Share the caller's own retirement estimate with their household, or stop (E34 C6). Only the
   * caller's own row is written (G2, G6); a `shares` that is not a boolean is a 400, never an
   * unshare. 404 `household_not_found` when the caller is in no household. Nothing is logged or
   * told to the other member (G4).
   */
  async updateRetirementSharing(
    userId: string,
    sharesInput: unknown,
  ): Promise<UpdateHouseholdRetirementSharingResponse> {
    this.assertEnabled();
    const shares = parseBodyField(
      UpdateHouseholdRetirementSharingRequest.shape.shares,
      sharesInput,
      "shares",
    );
    const rows = await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      return parseRows(
        "household.retirement-sharing",
        RetirementSharingRow,
        await m.query(
          `UPDATE "household_members" SET "shares_retirement_estimate" = $2
           WHERE "user_id" = $1 RETURNING "shares_retirement_estimate"`,
          [userId, shares],
        ),
      );
    });
    const row = rows[0];
    if (!row) {
      throw householdNotFound();
    }
    return { sharesRetirementEstimate: row.shares_retirement_estimate === true };
  }

  /**
   * Set or clear the household's yearly retirement target (E34 C6). Either member may (equal
   * members, G6); who set it is not stored (G4). The UPDATE itself checks that the caller is a
   * member of the household it writes. 404 `household_not_found` when the caller is in none.
   */
  async updateRetirementTarget(
    userId: string,
    yearlyGbpInput: unknown,
  ): Promise<UpdateHouseholdRetirementTargetResponse> {
    this.assertEnabled();
    const yearlyGbp = parseBodyField(
      UpdateHouseholdRetirementTargetRequest.shape.yearlyGbp,
      yearlyGbpInput,
      "yearlyGbp",
    );
    const rows = await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      return parseRows(
        "household.retirement-target",
        RetirementTargetRow,
        await m.query(
          `UPDATE "households" h SET "retirement_target_yearly_gbp" = $2
           FROM "household_members" v
           WHERE v."household_id" = h."id" AND v."user_id" = $1
           RETURNING h."retirement_target_yearly_gbp"`,
          [userId, yearlyGbp],
        ),
      );
    });
    const row = rows[0];
    if (!row) {
      throw householdNotFound();
    }
    const saved = row.retirement_target_yearly_gbp;
    return { yearlyGbp: saved === null ? null : Number(saved) };
  }

  /**
   * The household retirement view (E34 C6). Whose estimate may be read is decided by
   * householdRetirementSources alone, and only figures are returned: no input, account or budget
   * line. A member who does not share, and one who shares with no estimate or lives outside the UK,
   * are left out with no placeholder (G3). 404 `household_not_found` when the caller is in no
   * household.
   *
   * It answers only from the estimates kept on the member rows, each worked out at most once every
   * 30 days (owner, 24 December 2026; DPIA 12F). The year the figures are for depends on both
   * retirement ages, so without that a member could change their own again and again and read the
   * other's income year by year. Any that are due are worked out first, and the sources are then
   * read again, so nothing is shown of a member who has just left or stopped sharing.
   */
  async retirement(userId: string, now: Date = new Date()): Promise<HouseholdRetirementResponse> {
    this.assertEnabled();
    let sources = await this.keptRetirement(userId);
    const due = sources.members.filter((m) => isRetirementEstimateDue(m.workedOutAt, now));
    for (const { userId: memberId } of due) {
      const areas = await this.features.enabledFor(memberId);
      await this.dataSource.transaction((m) => workOutKeptRetirement(m, memberId, areas, now));
    }
    if (due.length > 0) {
      sources = await this.keptRetirement(userId);
    }
    const members = sources.members.flatMap(({ addedBy, kept, workedOutAt }) =>
      kept && workedOutAt ? [keptRetirementMember(addedBy, kept, workedOutAt, now)] : [],
    );
    const { beforeBothRetired, combined, target, ...result } = combineHouseholdRetirement(
      members,
      sources.targetYearlyGbp,
    );
    return { members: result.members, beforeBothRetired, combined, target };
  }

  /** Who shares their estimate with the caller's household, with the estimate kept for each. */
  private async keptRetirement(userId: string) {
    const sources = await this.dataSource.transaction(async (m) => {
      const found = await householdRetirementSources(m, userId);
      if (found) {
        await this.assertOneCurrency(m, userId);
      }
      return found;
    });
    if (!sources) {
      throw householdNotFound();
    }
    return sources;
  }

  /**
   * Let the household compare the caller's income for the Child Benefit charge, or stop (E34 C6).
   * Only the caller's own row is written (G2, G6); a `shares` that is not a boolean is a 400, never
   * a stop. 404 `household_not_found` when the caller is in no household. Nothing is logged or told
   * to the other member (G4).
   */
  async updateIncomeComparisonSharing(
    userId: string,
    sharesInput: unknown,
  ): Promise<UpdateHouseholdIncomeComparisonSharingResponse> {
    this.assertEnabled();
    const shares = parseBodyField(
      UpdateHouseholdIncomeComparisonSharingRequest.shape.shares,
      sharesInput,
      "shares",
    );
    const rows = await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      return parseRows(
        "household.income-comparison-sharing",
        IncomeComparisonSharingRow,
        await m.query(
          `UPDATE "household_members" SET "shares_income_comparison" = $2
           WHERE "user_id" = $1 RETURNING "shares_income_comparison"`,
          [userId, shares],
        ),
      );
    });
    const row = rows[0];
    if (!row) {
      throw householdNotFound();
    }
    return { sharesIncomeComparison: row.shares_income_comparison === true };
  }

  /**
   * Whose income is higher, for the Child Benefit charge (E34 C6). Whose incomes may be read is
   * decided by householdIncomeComparisonSources alone: both members must have switched the
   * comparison on. Each income is that member's adjusted net income from their own saved profile
   * (compareHouseholdAdjustedNetIncome), and only "you", "other" or "equal" is returned: never an
   * amount, a percentage or an income. `higherIncome` is null, in a body the same whichever it is,
   * when either switch is off, either member has no usable saved salary or either lives outside the
   * UK. 404
   * `household_not_found` when the caller is in no household.
   *
   * The answer is worked out at most once every 30 days (INCOME_COMPARISON_KEPT_MS, DPIA 12B): a
   * stored answer younger than that is given as it is, with the tax year it was worked out in, and
   * no profile is read. Otherwise it is worked out again and, when it is not null, stored with
   * `now`; a null answer stores nothing. Switching off and on again keeps the stored answer; only
   * the household's end clears it.
   *
   * One transaction. The household row is held first (FOR NO KEY UPDATE, the order leaving takes
   * its locks in), so two reads at once cannot both work it out, and then the sources hold both
   * member rows while the profiles are read.
   */
  async childBenefitCharge(
    userId: string,
    now: Date = new Date(),
  ): Promise<HouseholdChildBenefitChargeResponse> {
    this.assertEnabled();
    const result = await this.dataSource.transaction(async (m) => {
      const stored = parseRows(
        "household.income-comparison.stored",
        StoredIncomeComparisonRow,
        await m.query(
          `SELECT h."id", h."income_comparison_higher_slot", h."income_comparison_worked_out_at"
           FROM "households" h
           JOIN "household_members" v ON v."household_id" = h."id"
           WHERE v."user_id" = $1
           FOR NO KEY UPDATE OF h`,
          [userId],
        ),
      )[0];
      if (!stored) {
        return null;
      }
      const sources = await householdIncomeComparisonSources(m, userId);
      if (!sources || sources.householdId !== stored.id) {
        return null;
      }
      await this.assertOneCurrency(m, userId);
      const pair = sources.pair;
      if (!pair) {
        return compareHouseholdAdjustedNetIncome(NO_SHARED_PROFILE, NO_SHARED_PROFILE, { now });
      }
      const workedOutAt = stored.income_comparison_worked_out_at;
      if (workedOutAt && now.getTime() < workedOutAt.getTime() + INCOME_COMPARISON_KEPT_MS) {
        const slot = stored.income_comparison_higher_slot;
        return {
          higherIncome: slot === null ? "equal" : slot === pair.viewerSlot ? "you" : "other",
          taxYear: householdIncomeComparisonTaxYear(workedOutAt),
        } as const;
      }
      const viewer = await loadIncomeComparisonFacts(m, pair.viewerId);
      const other = await loadIncomeComparisonFacts(m, pair.otherId);
      const worked = compareHouseholdAdjustedNetIncome(viewer, other, { now });
      if (worked.higherIncome !== null) {
        const higherSlot =
          worked.higherIncome === "you"
            ? pair.viewerSlot
            : worked.higherIncome === "other"
              ? pair.otherSlot
              : null;
        await m.query(
          `UPDATE "households"
           SET "income_comparison_higher_slot" = $2, "income_comparison_worked_out_at" = $3
           WHERE "id" = $1`,
          [stored.id, higherSlot, now],
        );
      }
      return worked;
    });
    if (!result) {
      throw householdNotFound();
    }
    return { higherIncome: result.higherIncome, taxYear: result.taxYear };
  }
  /**
   * Share one of the caller's own budget lines with their household, or stop (E34 C5). Only the
   * owner can (G2), and never an income line: another person's line, an income line and an id that
   * does not exist get the same 404. "housing" is the line that reads a saved rent or mortgage,
   * added by Budget or linked by the person, kept on the caller's own member row. 404
   * `household_not_found` when the caller is in no household. The household row is held while the
   * share is written, as in updateSharedAccount. Nothing is logged or told to the other member (G4).
   */
  async updateSharedBudgetLine(
    userId: string,
    lineInput: unknown,
    sharedInput: unknown,
  ): Promise<UpdateHouseholdSharedBudgetLineResponse> {
    this.assertEnabled();
    const shared = parseBodyField(
      UpdateHouseholdSharedBudgetLineRequest.shape.shared,
      sharedInput,
      "shared",
    );
    const parsedLine = HouseholdBudgetLineRef.safeParse(lineInput);
    if (!parsedLine.success) {
      throw budgetLineNotFound();
    }
    const line = parsedLine.data;
    let outcome: "done" | "no-household" | "not-found";
    try {
      outcome = await this.dataSource.transaction(async (m) => {
        await lockUserDataShared(m, userId);
        // One at a time: an "off" never answers while an earlier "on" is still being saved.
        await this.lockHouseholdState(m, [userId]);
        const households = parseRows(
          "household.shared-budget-lines.household",
          IdRow,
          await m.query(
            `SELECT h."id" FROM "households" h
             JOIN "household_members" v ON v."household_id" = h."id"
             WHERE v."user_id" = $1
             FOR KEY SHARE OF h`,
            [userId],
          ),
        );
        const householdId = households[0]?.id;
        if (!householdId) {
          return "no-household";
        }
        if (line === HOUSEHOLD_HOUSING_LINE) {
          await m.query(
            `UPDATE "household_members" SET "shares_housing_line" = $3
             WHERE "user_id" = $1 AND "household_id" = $2`,
            [userId, householdId, shared],
          );
          return "done";
        }
        const rows = parseRows(
          "household.shared-budget-lines.write",
          OwnedRow,
          shared
            ? await m.query(SHARE_BUDGET_LINE_SQL, [userId, line, householdId])
            : await m.query(UNSHARE_BUDGET_LINE_SQL, [userId, line]),
        );
        return rows[0]?.owned === true ? "done" : "not-found";
      });
    } catch (error) {
      // The line was deleted between the check and the insert: it is no longer the caller's.
      if (hasPgCode(error, PG_FOREIGN_KEY_VIOLATION)) {
        throw budgetLineNotFound();
      }
      throw error;
    }
    if (outcome === "no-household") {
      throw householdNotFound();
    }
    if (outcome === "not-found") {
      throw budgetLineNotFound();
    }
    return { line, shared };
  }

  /**
   * The household budget and shared breathing room (E34 C5). What may be read is decided by
   * householdBudgetSources alone; each member's lines are worked out from their own rows and only
   * the shared ones are kept (householdBudgetIn). The other member's line carries no id. One
   * snapshot, so nothing changed after its owner stopped sharing it is ever read. Every amount kept
   * in another currency is converted into the caller's before anything is added. With no recent rate
   * for one there is no figure (`totalMonthly` null), and the caller's own lines are still given, so
   * they can always stop sharing. 404 `household_not_found` when the caller is in no household.
   */
  async budget(userId: string, now: Date = new Date()): Promise<HouseholdBudgetResponse> {
    this.assertEnabled();
    // It cannot write, so it takes no write fence, which a snapshot could not honour.
    const read = () =>
      withoutWriteFence(() =>
        this.dataSource.transaction("REPEATABLE READ", async (m) => {
          await m.query("SET TRANSACTION READ ONLY");
          const sources = await householdBudgetSources(m, userId);
          if (!sources) {
            throw householdNotFound();
          }
          return readHouseholdBudget(m, sources, now);
        }),
      );
    const { found, rates, conversion } = await readWithHouseholdRates(
      this.exchangeRates,
      read,
      now,
    );
    const yours = found.yours.map((l) => ({
      line: HouseholdBudgetLineRef.parse(l.line),
      name: l.name,
      category: l.category,
      joint: l.joint,
      monthly: l.monthly,
      currency: Currency.parse(l.currency),
      severalCurrencies: l.severalCurrencies,
      shared: l.shared,
    }));
    if (rates === null) {
      return { ...NO_BUDGET_FIGURES, yours };
    }
    const budget = householdBudgetIn(found, rates, now);
    return {
      lines: budget.lines.map((l) => ({
        line: l.addedBy === "you" ? HouseholdBudgetLineRef.parse(l.line) : null,
        name: l.name,
        category: l.category,
        joint: l.joint,
        monthly: l.monthly,
        original: l.original,
        addedBy: l.addedBy,
      })),
      categories: budget.categories,
      totalMonthly: budget.totalMonthly,
      countsJointLines: budget.countsJointLines,
      breathingRoom: budget.breathingRoom,
      breathingRoomMissing: budget.breathingRoomMissing,
      conversion,
      yours,
    };
  }

  /**
   * What the caller's check-in may offer from their household (E34 C5): the joint accounts the
   * other member shares, with this London month's recorded balance, and the caller's own matches.
   * What may be read is decided by householdCheckInSources alone. Balances read as the check-in
   * shows them (a debt as the positive amount owed); no date, time or source is sent (G4). 404
   * `household_not_found` when the caller is in no household.
   */
  async checkIn(userId: string, now: Date = new Date()): Promise<HouseholdCheckInResponse> {
    this.assertEnabled();
    const today = getUkCalendarDate(now);
    const sources = await householdCheckInSources(this.dataSource.manager, userId, {
      year: Number(today.slice(0, 4)),
      month: Number(today.slice(5, 7)),
    });
    if (!sources) {
      throw householdNotFound();
    }
    const accounts = sources.map((s) => ({
      ref: s.ref,
      // E36 H4: raw SQL skips the entity subscriber, so decrypt here.
      name: readName("accounts", "name", s.accountId, s.name) ?? "",
      type: StoredAccountType.parse(s.type),
      balance: s.balance !== null && isCheckInLiability(s.type) ? Math.abs(s.balance) : s.balance,
    }));
    accounts.sort((x, y) => x.name.localeCompare(y.name, "en-GB") || x.ref.localeCompare(y.ref));
    return {
      month: today.slice(0, 7),
      accounts,
      matches: sources.flatMap((s) =>
        s.matchedAccountIds.map((accountId) => ({ accountId, ref: s.ref })),
      ),
    };
  }

  /**
   * Match one of the caller's own joint accounts to a joint account the other member shares, or
   * remove the match (E34 C5). It changes no figure of either person and is told to nobody (G4).
   * Every refusal is one 404, whether the shared account is unknown, not joint, no longer shared or
   * of another kind (G3). 404 `household_not_found` when the caller is in no household.
   */
  async updateAccountMatch(
    userId: string,
    accountIdInput: unknown,
    refInput: unknown,
  ): Promise<UpdateHouseholdAccountMatchResponse> {
    this.assertEnabled();
    const ref = parseBodyField(UpdateHouseholdAccountMatchRequest.shape.ref, refInput, "ref");
    const parsedId = Uuid.safeParse(accountIdInput);
    if (!parsedId.success) {
      throw accountNotFound();
    }
    const accountId = parsedId.data;
    const outcome = await this.dataSource.transaction(async (m) => {
      await lockUserDataShared(m, userId);
      // One at a time: a removal never answers while an earlier match is still being saved.
      await this.lockHouseholdState(m, [userId]);
      const household = parseRows(
        "household.account-matches.household",
        IdRow,
        await m.query(
          `SELECT h."id" FROM "households" h
           JOIN "household_members" v ON v."household_id" = h."id"
           WHERE v."user_id" = $1
           FOR KEY SHARE OF h`,
          [userId],
        ),
      )[0];
      if (!household) {
        return "no-household";
      }
      if (ref === null) {
        const own = parseRows(
          "household.account-matches.own",
          IdRow,
          await m.query(`SELECT "id" FROM "accounts" WHERE "id" = $2 AND "user_id" = $1`, [
            userId,
            accountId,
          ]),
        );
        await m.query(
          `DELETE FROM "household_account_matches" WHERE "account_id" = $2 AND "user_id" = $1`,
          [userId, accountId],
        );
        return own.length > 0 ? "done" : "not-found";
      }
      const pair = parseRows(
        "household.account-matches.pair",
        MatchPairRow,
        await m.query(MATCH_PAIR_SQL, [userId, accountId, ref, household.id]),
      )[0];
      if (!pair || isCheckInLiability(pair.own_type) !== isCheckInLiability(pair.shared_type)) {
        return "not-found";
      }
      await m.query(
        `INSERT INTO "household_account_matches" ("account_id", "user_id", "share_ref")
         VALUES ($2, $1, $3)
         ON CONFLICT ("account_id") DO UPDATE SET "share_ref" = EXCLUDED."share_ref"`,
        [userId, accountId, ref],
      );
      return "done";
    });
    if (outcome === "no-household") {
      throw householdNotFound();
    }
    if (outcome === "not-found") {
      throw accountNotFound();
    }
    return { accountId, ref };
  }
}
