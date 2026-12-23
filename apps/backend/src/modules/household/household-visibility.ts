import { usesUkRules } from "@flump/api-contract";
import { DEFAULT_CURRENCY } from "@flump/format";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";

/** Row shape of the members query, as `pg` returns it. */
const SourceMemberRow = z.object({
  household_id: z.string(),
  user_id: z.string(),
  shares_joint_summary: z.boolean(),
});

/** One household member whose joint accounts the viewer may see in the summary. */
export interface JointSummarySourceMember {
  userId: string;
  addedBy: "you" | "other";
}

/**
 * Who the household joint summary may read from (E34 C3): the one place that decides it. Null when
 * the viewer is in no household. Otherwise the members of the viewer's own household who chose to
 * share their joint accounts, the viewer included when they share. Nobody outside the viewer's
 * household, and nobody who has not shared (CD1, G2, G3).
 */
export async function jointSummarySourceUserIds(
  manager: EntityManager,
  viewerId: string,
): Promise<{ householdId: string; members: Array<JointSummarySourceMember> } | null> {
  const rows = parseRows(
    "household.joint-summary.sources",
    SourceMemberRow,
    await manager.query(
      `SELECT m."household_id", m."user_id", m."shares_joint_summary"
       FROM "household_members" m
       WHERE m."household_id" = (
         SELECT v."household_id" FROM "household_members" v WHERE v."user_id" = $1
       )`,
      [viewerId],
    ),
  );
  const first = rows[0];
  if (!first) {
    return null;
  }
  return {
    householdId: first.household_id,
    members: rows.flatMap((r) =>
      r.shares_joint_summary === true
        ? [{ userId: r.user_id, addedBy: r.user_id === viewerId ? "you" : "other" }]
        : [],
    ),
  };
}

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
 * person's account, is never read. Nothing is filtered by household alone (G2, G3).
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
              a."balance", a."interest_rate", a."monthly_contribution", a."credit_limit",
              to_char(a."promo_zero_percent_until", 'YYYY-MM-DD') AS "promo_zero_percent_until",
              a."term_months", to_char(a."fixed_rate_end_date", 'YYYY-MM-DD') AS "fixed_rate_end_date",
              a."is_current", a."currency", a."ownership", a."share_percent",
              a."linked_account_id", a."repayment_type",
              (SELECT json_agg(json_build_object('year', d."year", 'month', d."month", 'value', d."value")
                               ORDER BY d."year", d."month")
               FROM "account_details" d
               WHERE d."account_id" = a."id" AND d."user_id" = a."user_id") AS "history"
       FROM "household_members" v
       LEFT JOIN "user_profiles" vp ON vp."user_id" = v."user_id"
       LEFT JOIN (
         "household_shared_accounts" s
         JOIN "household_members" m
           ON m."household_id" = s."household_id" AND m."user_id" = s."user_id"
         JOIN "accounts" a
           ON a."id" = s."account_id" AND a."user_id" = s."user_id"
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
const RetirementSharerRow = z.object({ user_id: z.string(), country: z.string().nullable() });

/** One household member whose retirement estimate the viewer may see. */
export interface RetirementSourceMember {
  userId: string;
  addedBy: "you" | "other";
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
      `SELECT m."user_id", p."country"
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
        ? [{ userId: r.user_id, addedBy: r.user_id === viewerId ? "you" : "other" }]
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
