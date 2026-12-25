import { usesUkRules } from "@flump/api-contract";
import { HOUSEHOLD_HOUSING_LINE } from "@flump/finance-engine";
import { DEFAULT_CURRENCY } from "@flump/format";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import type { KeptRetirementEstimate } from "../../entities/household-member.entity";
import { keptRetirementFrom } from "./household-kept-retirement";

/** Row shape of the household view query, as `pg` returns it (numeric as string, json parsed). */
const VisibleAccountRow = z.object({
  household_id: z.string(),
  viewer_currency: z.string(),
  id: z.string().nullable(),
  user_id: z.string().nullable(),
  name: z.string().nullable(),
  type: z.string().nullable(),
  account_subtype: z.string().nullable(),
  child_money: z.boolean().nullable(),
  held_before: z.boolean().nullable(),
  balance: z.string().nullable(),
  interest_rate: z.string().nullable(),
  monthly_contribution: z.string().nullable(),
  credit_limit: z.string().nullable(),
  promo_zero_percent_until: z.string().nullable(),
  term_months: z.number().nullable(),
  fixed_rate_end_date: z.string().nullable(),
  is_current: z.boolean().nullable(),
  currency: z.string().nullable(),
  ownership: z.string().nullable(),
  share_percent: z.number().nullable(),
  linked_account_id: z.string().nullable(),
  repayment_type: z.string().nullable(),
  history: z
    .array(
      z.object({
        year: z.number(),
        month: z.number(),
        value: z.union([z.number(), z.string()]),
      }),
    )
    .nullable(),
});

/** One stored monthly value of a visible account. */
interface HouseholdVisibleMonth {
  year: number;
  month: number;
  value: number;
}

/**
 * One account the viewer may see in the household view, as stored (the name still as stored:
 * encrypted names are decrypted by the caller). `addedBy` says whose it is; the owner's id is never
 * passed on. `linkedAccountId` is kept only when it points at another visible account, so a link
 * never names an account that is not shared.
 */
export interface HouseholdVisibleAccount {
  id: string;
  addedBy: "you" | "other";
  name: string;
  type: string;
  accountSubtype: string | null;
  childMoney: boolean;
  /**
   * Held before it was added, and its past months are shared: only then do the household's months
   * before its first value count it. Without the past months, nothing says it was there.
   */
  heldBefore: boolean;
  balance: number;
  interestRate: number | null;
  monthlyContribution: number | null;
  creditLimit: number | null;
  promoZeroPercentUntil: string | null;
  termMonths: number | null;
  fixedRateEndDate: string | null;
  isCurrent: boolean;
  currency: string;
  ownership: string;
  sharePercent: number | null;
  linkedAccountId: string | null;
  repaymentType: string | null;
  history: Array<HouseholdVisibleMonth>;
}

const toNumberOrNull = (value: string | null): number | null =>
  value === null ? null : Number(value);

/**
 * What the household view may read (E34 C4): the one place that decides it. Null when the viewer is
 * in no household. Otherwise every account in the share table of the viewer's own household whose
 * sharer is still a member of that household and still owns the account, with its stored monthly
 * values. One statement: the viewer's membership, the sharer's membership and the ownership are all
 * rechecked in it, so a share left behind by someone who has just left, or a row naming another
 * person's account, is never read. Nothing is filtered by household alone (G2, G3). A closed
 * account is not read, so the other person never sees that one was closed, or when. Monthly values
 * from before the month the sharing began are read only when the sharer chose to include them, for
 * both people alike, so the two see the same household history.
 */
export async function householdVisibleAccounts(
  manager: EntityManager,
  viewerId: string,
): Promise<{
  householdId: string;
  /** The viewer's own currency, read in the same statement as the accounts. */
  viewerCurrency: string;
  accounts: Array<HouseholdVisibleAccount>;
} | null> {
  const rows = parseRows(
    "household.view.accounts",
    VisibleAccountRow,
    await manager.query(
      `SELECT v."household_id", COALESCE(NULLIF(vp."currency", ''), $2) AS "viewer_currency",
              a."id", a."user_id", a."name", a."type", a."account_subtype", a."child_money",
              (a."held_before" AND s."includes_past") AS "held_before",
              a."balance", a."interest_rate", a."monthly_contribution", a."credit_limit",
              to_char(a."promo_zero_percent_until", 'YYYY-MM-DD') AS "promo_zero_percent_until",
              a."term_months", to_char(a."fixed_rate_end_date", 'YYYY-MM-DD') AS "fixed_rate_end_date",
              a."is_current", a."currency", a."ownership", a."share_percent",
              a."linked_account_id", a."repayment_type",
              (SELECT json_agg(json_build_object('year', d."year", 'month', d."month", 'value', d."value")
                               ORDER BY d."year", d."month")
               FROM "account_details" d
               WHERE d."account_id" = a."id" AND d."user_id" = a."user_id"
                 AND (s."includes_past"
                      OR make_date(d."year", d."month", 1) >= s."shares_from")) AS "history"
       FROM "household_members" v
       LEFT JOIN "user_profiles" vp ON vp."user_id" = v."user_id"
       LEFT JOIN (
         "household_shared_accounts" s
         JOIN "household_members" m
           ON m."household_id" = s."household_id" AND m."user_id" = s."user_id"
         JOIN "accounts" a
           ON a."id" = s."account_id" AND a."user_id" = s."user_id" AND a."closed_on" IS NULL
       ) ON s."household_id" = v."household_id"
       WHERE v."user_id" = $1
       ORDER BY a."id"`,
      [viewerId, DEFAULT_CURRENCY],
    ),
  );
  const first = rows[0];
  if (!first) {
    return null;
  }
  const visible = rows.flatMap((r) =>
    r.id !== null && r.user_id !== null ? [{ ...r, id: r.id, user_id: r.user_id }] : [],
  );
  const ids = new Set(visible.map((r) => r.id));
  return {
    householdId: first.household_id,
    viewerCurrency: first.viewer_currency,
    accounts: visible.map((r) => ({
      id: r.id,
      addedBy: r.user_id === viewerId ? "you" : "other",
      name: r.name ?? "",
      type: r.type ?? "",
      accountSubtype: r.account_subtype,
      childMoney: r.child_money === true,
      heldBefore: r.held_before === true,
      balance: Number(r.balance ?? 0),
      interestRate: toNumberOrNull(r.interest_rate),
      monthlyContribution: toNumberOrNull(r.monthly_contribution),
      creditLimit: toNumberOrNull(r.credit_limit),
      promoZeroPercentUntil: r.promo_zero_percent_until,
      termMonths: r.term_months,
      fixedRateEndDate: r.fixed_rate_end_date,
      isCurrent: r.is_current !== false,
      currency: r.currency || DEFAULT_CURRENCY,
      ownership: r.ownership ?? "sole",
      sharePercent: r.share_percent,
      linkedAccountId:
        r.linked_account_id !== null && ids.has(r.linked_account_id) ? r.linked_account_id : null,
      repaymentType: r.repayment_type,
      history: (r.history ?? []).map((h) => ({
        year: h.year,
        month: h.month,
        value: Number(h.value),
      })),
    })),
  };
}

/** Row shapes of the retirement sources queries, as `pg` returns them (numeric as string). */
const RetirementHouseholdRow = z.object({
  household_id: z.string(),
  retirement_target_yearly_gbp: z.string().nullable(),
});
const RetirementSharerRow = z.object({
  user_id: z.string(),
  country: z.string().nullable(),
  retirement_estimate: z.unknown(),
  retirement_estimate_at: z.date().nullable(),
});

/** One household member whose retirement estimate the viewer may see. */
export interface RetirementSourceMember {
  userId: string;
  addedBy: "you" | "other";
  /** Their estimate as last worked out for this view, and when; null when there is none. */
  kept: KeptRetirementEstimate | null;
  workedOutAt: Date | null;
}

/**
 * Whose retirement estimate the household retirement view may read (E34 C6): the one place that
 * decides it. Null when the viewer is in no household. Otherwise the household's own target and the
 * members of the viewer's own household who chose to share their estimate, the viewer included when
 * they share, the viewer first. Nobody outside the viewer's household and nobody who has not shared
 * (G2, G3). The estimate is worked out from UK rules, so a member outside the UK is left out as one
 * who does not share; their choice is kept for if they move back.
 *
 * Run it inside the transaction that then reads the members' rows: it holds the household row (FOR
 * KEY SHARE) and each sharing member's row (FOR SHARE) until that transaction ends, so neither
 * leaving nor stopping sharing can commit while their estimate is being read.
 */
export async function householdRetirementSources(
  manager: EntityManager,
  viewerId: string,
): Promise<{
  householdId: string;
  targetYearlyGbp: number | null;
  members: Array<RetirementSourceMember>;
} | null> {
  const households = parseRows(
    "household.retirement.household",
    RetirementHouseholdRow,
    await manager.query(
      `SELECT h."id" AS "household_id", h."retirement_target_yearly_gbp"
       FROM "households" h
       JOIN "household_members" v ON v."household_id" = h."id"
       WHERE v."user_id" = $1
       FOR KEY SHARE OF h`,
      [viewerId],
    ),
  );
  const household = households[0];
  if (!household) {
    return null;
  }
  const sharers = parseRows(
    "household.retirement.sharers",
    RetirementSharerRow,
    await manager.query(
      `SELECT m."user_id", p."country", m."retirement_estimate", m."retirement_estimate_at"
       FROM "household_members" m
       LEFT JOIN "user_profiles" p ON p."user_id" = m."user_id"
       WHERE m."household_id" = $1 AND m."shares_retirement_estimate" = true
       ORDER BY (m."user_id" = $2) DESC, m."slot"
       FOR SHARE OF m`,
      [household.household_id, viewerId],
    ),
  );
  return {
    householdId: household.household_id,
    targetYearlyGbp: toNumberOrNull(household.retirement_target_yearly_gbp),
    members: sharers.flatMap((r) =>
      usesUkRules(r.country)
        ? [
            {
              userId: r.user_id,
              addedBy: r.user_id === viewerId ? "you" : "other",
              ...keptRetirementFrom(r.retirement_estimate, r.retirement_estimate_at),
            },
          ]
        : [],
    ),
  };
}

/** Row shape of the income comparison sources query, as `pg` returns it. */
const IncomeComparisonMemberRow = z.object({
  household_id: z.string(),
  user_id: z.string(),
  slot: z.number(),
  shares_income_comparison: z.boolean(),
  country: z.string().nullable(),
});

/**
 * Whose saved incomes the Child Benefit comparison may read (E34 C6): the one place that decides
 * it. Null when the viewer is in no household. Otherwise the household and, only when the
 * household has two members and BOTH have switched the comparison on, the viewer's and the other
 * member's ids and slots (the slots name the stored answer, AddHouseholdIncomeComparison1797990000000);
 * `pair` is null in every other case (one member, either switch off, or either member outside the
 * UK, where the charge does not exist), so the caller cannot tell which. Nobody outside the viewer's household (G2, G3).
 *
 * One statement reads the viewer's membership and every member row of that household, with both
 * switches, and holds those rows (FOR SHARE) until the caller's transaction ends, so neither
 * leaving nor switching the comparison off can commit while the incomes are being read.
 */
export async function householdIncomeComparisonSources(
  manager: EntityManager,
  viewerId: string,
): Promise<{
  householdId: string;
  pair: { viewerId: string; otherId: string; viewerSlot: number; otherSlot: number } | null;
} | null> {
  const rows = parseRows(
    "household.income-comparison.sources",
    IncomeComparisonMemberRow,
    await manager.query(
      `SELECT m."household_id", m."user_id", m."slot", m."shares_income_comparison", p."country"
       FROM "household_members" m
       LEFT JOIN "user_profiles" p ON p."user_id" = m."user_id"
       WHERE m."household_id" = (
         SELECT v."household_id" FROM "household_members" v WHERE v."user_id" = $1
       )
       ORDER BY m."slot"
       FOR SHARE OF m`,
      [viewerId],
    ),
  );
  const viewer = rows.find((r) => r.user_id === viewerId);
  if (!viewer) {
    return null;
  }
  const other = rows.find((r) => r.user_id !== viewerId);
  const bothShare =
    rows.length === 2 &&
    rows.every((r) => usesUkRules(r.country)) &&
    other !== undefined &&
    viewer.shares_income_comparison === true &&
    other.shares_income_comparison === true;
  return {
    householdId: viewer.household_id,
    pair: bothShare
      ? { viewerId, otherId: other.user_id, viewerSlot: viewer.slot, otherSlot: other.slot }
      : null,
  };
}

/** Row shapes of the budget sources queries, as `pg` returns them. */
const BudgetHouseholdRow = z.object({ household_id: z.string() });
const BudgetMemberRow = z.object({ user_id: z.string(), shares_housing_line: z.boolean() });
const SharedLineRow = z.object({ user_id: z.string(), budget_entry_id: z.string() });
const SharedAccountRow = z.object({ user_id: z.string(), account_id: z.string() });

/** One household member and what they share into the household budget. */
export interface HouseholdBudgetSourceMember {
  userId: string;
  addedBy: "you" | "other";
  /** Their shared budget entries' ids, and "housing" when they share the added housing line. */
  lines: ReadonlySet<string>;
  /** The accounts they share (E34 C4), which breathing room draws on. */
  accountIds: ReadonlySet<string>;
}

/**
 * What the household budget and shared breathing room may read (E34 C5): the one place that decides
 * it. Null when the viewer is in no household. Otherwise each member of the viewer's own household,
 * the viewer first, with the lines and accounts they share. A share counts only while its sharer is
 * a member and still owns the item: a share naming another person's line is never passed on (G2,
 * G3). An income line is never passed on, and nor is one linked to the saved rent or mortgage: that
 * is the housing line, shared by its own switch.
 *
 * Run it inside the REPEATABLE READ transaction that then reads the members' rows: who shares what
 * and the items themselves are then one moment's state, so a line unshared and renamed while the
 * budget is being read never shows its new name. It locks nothing, so it cannot hold up, or
 * deadlock with, someone leaving, deleting their account or clearing their figures.
 */
export async function householdBudgetSources(
  manager: EntityManager,
  viewerId: string,
): Promise<Array<HouseholdBudgetSourceMember> | null> {
  const household = parseRows(
    "household.budget.household",
    BudgetHouseholdRow,
    await manager.query(
      `SELECT h."id" AS "household_id"
       FROM "households" h
       JOIN "household_members" v ON v."household_id" = h."id"
       WHERE v."user_id" = $1`,
      [viewerId],
    ),
  )[0];
  if (!household) {
    return null;
  }
  const members = parseRows(
    "household.budget.members",
    BudgetMemberRow,
    await manager.query(
      `SELECT m."user_id", m."shares_housing_line"
       FROM "household_members" m
       WHERE m."household_id" = $1
       ORDER BY (m."user_id" = $2) DESC, m."slot"`,
      [household.household_id, viewerId],
    ),
  );
  const lines = parseRows(
    "household.budget.lines",
    SharedLineRow,
    await manager.query(
      `SELECT s."user_id", s."budget_entry_id"
       FROM "household_shared_budget_entries" s
       JOIN "budget_entries" b ON b."id" = s."budget_entry_id" AND b."user_id" = s."user_id"
       WHERE s."household_id" = $1 AND b."is_income" = false
         AND b."link_kind" IS DISTINCT FROM 'housing'`,
      [household.household_id],
    ),
  );
  const accounts = parseRows(
    "household.budget.accounts",
    SharedAccountRow,
    await manager.query(
      `SELECT s."user_id", s."account_id"
       FROM "household_shared_accounts" s
       JOIN "accounts" a ON a."id" = s."account_id" AND a."user_id" = s."user_id"
       WHERE s."household_id" = $1`,
      [household.household_id],
    ),
  );
  return members.map((m) => ({
    userId: m.user_id,
    addedBy: m.user_id === viewerId ? "you" : "other",
    lines: new Set([
      ...lines.flatMap((l) => (l.user_id === m.user_id ? [l.budget_entry_id] : [])),
      ...(m.shares_housing_line ? [HOUSEHOLD_HOUSING_LINE] : []),
    ]),
    accountIds: new Set(accounts.flatMap((a) => (a.user_id === m.user_id ? [a.account_id] : []))),
  }));
}

/** Row shapes of the check-in sources query, as `pg` returns them. */
const CheckInSourceRow = z.object({
  share_ref: z.string().nullable(),
  account_id: z.string().nullable(),
  name: z.string().nullable(),
  type: z.string().nullable(),
  balance: z.string().nullable(),
  matched: z.array(z.string()).nullable(),
});

/** One joint account the other member shares, the name still as stored (the caller decrypts it). */
export interface HouseholdCheckInSource {
  ref: string;
  /** The other member's account id: for reading its stored name only, never passed on. */
  accountId: string;
  name: string;
  type: string;
  /** What they recorded for the month, as stored, or null (never a calculated figure). */
  balance: number | null;
  /** The viewer's own joint accounts matched to it. */
  matchedAccountIds: Array<string>;
}

/**
 * What the viewer's check-in may read of the other member (E34 C5): the one place that decides it.
 * Null when the viewer is in no household. Otherwise the joint accounts the other member shares, of a
 * currency one of the viewer's own joint accounts has, with that month's recorded balance, and the
 * viewer's own matches to them. A calculated figure or the balance an account was added with is not
 * a recorded balance: saved by the viewer, an estimate would pass for one they had looked up. A
 * month from before the sharing began is left out unless its owner shares past balances, as in the
 * household view. A closed account of either person is left out, as no check-in asks about it; the
 * viewer's match is there again if they reopen theirs. One statement, so a share is counted only
 * while its sharer is a member of the viewer's household and still owns the account, and the
 * balance is read with it (G2, G3). The other member's matches are never read.
 */
export async function householdCheckInSources(
  manager: EntityManager,
  viewerId: string,
  month: { year: number; month: number },
): Promise<Array<HouseholdCheckInSource> | null> {
  const rows = parseRows(
    "household.check-in.sources",
    CheckInSourceRow,
    await manager.query(
      `SELECT s."share_ref", a."id" AS "account_id", a."name", a."type",
              (SELECT d."value"::text FROM "account_details" d
               WHERE d."account_id" = a."id" AND d."user_id" = a."user_id"
                 AND d."year" = $2 AND d."month" = $3
                 AND (s."includes_past" OR make_date(d."year", d."month", 1) >= s."shares_from")
                 AND d."source" NOT IN ('calculated', 'backfill')) AS "balance",
              (SELECT array_agg(x."account_id"::text ORDER BY x."account_id")
               FROM "household_account_matches" x
               JOIN "accounts" mine
                 ON mine."id" = x."account_id" AND mine."user_id" = x."user_id"
                   AND mine."ownership" = 'joint' AND mine."currency" = a."currency"
                   AND mine."closed_on" IS NULL
               WHERE x."share_ref" = s."share_ref" AND x."user_id" = v."user_id") AS "matched"
       FROM "household_members" v
       LEFT JOIN (
         "household_shared_accounts" s
         JOIN "household_members" m
           ON m."household_id" = s."household_id" AND m."user_id" = s."user_id"
         JOIN "accounts" a
           ON a."id" = s."account_id" AND a."user_id" = s."user_id" AND a."ownership" = 'joint'
             AND a."closed_on" IS NULL
       ) ON s."household_id" = v."household_id" AND s."user_id" <> v."user_id"
         AND EXISTS (SELECT 1 FROM "accounts" own
                     WHERE own."user_id" = v."user_id" AND own."ownership" = 'joint'
                       AND own."currency" = a."currency" AND own."closed_on" IS NULL)
       WHERE v."user_id" = $1
       ORDER BY s."share_ref"`,
      [viewerId, month.year, month.month],
    ),
  );
  if (rows.length === 0) {
    return null;
  }
  return rows.flatMap((r) =>
    r.share_ref !== null && r.account_id !== null
      ? [
          {
            ref: r.share_ref,
            accountId: r.account_id,
            name: r.name ?? "",
            type: r.type ?? "",
            balance: toNumberOrNull(r.balance),
            matchedAccountIds: r.matched ?? [],
          },
        ]
      : [],
  );
}
