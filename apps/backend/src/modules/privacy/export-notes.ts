import { getUkCalendarDate, moneyFormat } from "@flump/format";
import { withDisplayCurrency } from "@flump/format/server";
import { PRODUCT } from "@flump/product";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import { personCurrency } from "../../common/person-currency";
import { UserProfile } from "../../entities/user-profile.entity";
import { sharingNotes } from "./sharing-notes";

/** Plain-English notes written into every export. */
const EXPORT_NOTES: ReadonlyArray<string> = [
  `This file holds every record ${PRODUCT.name} stores about you, one section per table.`,
  "Money is a number in your own currency (the currency in your profile); dates are YYYY-MM-DD; times are ISO 8601 in UTC.",
  "Percentages are numbers where 5 means 5%. Pension contribution rates keep up to four decimal places, so a rate worked out from an amount a month is exact to the penny.",
  `Left out on purpose: secrets (bank access and refresh tokens, AI connection token hashes), browser retry keys and keyed hashes that mean nothing outside ${PRODUCT.name}.`,
  "Your login details, such as your email address, are held by our sign-in provider, WorkOS, and are not in this file.",
];

/** The notes every whole export starts with: what the file is, then what no section holds. */
export async function exportNotes(manager: EntityManager, userId: string): Promise<Array<string>> {
  return [
    ...EXPORT_NOTES,
    ...(await withDisplayCurrency(
      await personCurrency(manager.getRepository(UserProfile), userId),
      () => householdNotes(manager, userId),
    )),
    ...(await plusSharingNotes(manager, userId)),
    ...(await sharingNotes(manager, userId)),
  ];
}

/** Row shapes of the note queries below, as `pg` returns them (timestamps as Date). */
const HouseholdMemberRow = z.object({
  joined_at: z.date(),
  shares_retirement_estimate: z.boolean(),
  shares_income_comparison: z.boolean(),
  shares_housing_line: z.boolean(),
  retirement_estimate: z.unknown(),
  slot: z.number(),
  retirement_target_yearly_gbp: z.string().nullable(),
  income_comparison_higher_slot: z.number().nullable(),
  income_comparison_worked_out_at: z.date().nullable(),
});
const POUNDS = () => moneyFormat(2);
const HouseholdInvitationRow = z.object({ expires_at: z.date() });
const HouseholdSharedAccountRow = z.object({
  account_id: z.string(),
  shares_from: z.string(),
  includes_past: z.boolean(),
});
const HouseholdSharedBudgetEntryRow = z.object({ budget_entry_id: z.string() });
const HouseholdAccountMatchRow = z.object({ account_id: z.string() });

/**
 * Flump Plus for two (`plus_members`, `plus_invitations`) as notes, from the person's own side only:
 * never who the other person is.
 */
async function plusSharingNotes(manager: EntityManager, userId: string): Promise<Array<string>> {
  const places = parseRows(
    "export.plus-members",
    z.object({ pays: z.boolean(), joined_at: z.date(), ends_at: z.date().nullable() }),
    await manager.query(
      `SELECT "payer_user_id" = $1 AS "pays", "joined_at", "ends_at" FROM "plus_members"
       WHERE "payer_user_id" = $1 OR "member_user_id" = $1 ORDER BY 1`,
      [userId],
    ),
  );
  const links = parseRows(
    "export.plus-invitations",
    z.object({ expires_at: z.date() }),
    await manager.query(`SELECT "expires_at" FROM "plus_invitations" WHERE "payer_user_id" = $1`, [
      userId,
    ]),
  );
  return [
    ...places.map((p) => {
      const ends = p.ends_at ? ` That ends on ${getUkCalendarDate(p.ends_at)}.` : "";
      return p.pays
        ? `${PRODUCT.paidPlan.name} for two: a second person joined your plan on ${getUkCalendarDate(p.joined_at)}.${ends}`
        : `${PRODUCT.paidPlan.name} for two: you joined a plan somebody else pays for on ${getUkCalendarDate(p.joined_at)}.${ends}`;
    }),
    ...links.map(
      (l) =>
        `${PRODUCT.paidPlan.name} for two: your open link for a second person stops working on ${getUkCalendarDate(l.expires_at)}.`,
    ),
  ];
}

/**
 * The household tables (E34 C3, C4 and C6, USER_LINKED_TABLES) as notes: whether the person is in a
 * household, since when, their own sharing choices (their retirement estimate,
 * the income comparison for the Child Benefit charge, and the ids of their own accounts they
 * share), the household's retirement target (the household's own figure, set by either member, with
 * no word of who set it), the household's last answer to whose income is higher, from the person's
 * own side but with no date: the date it was worked out is often the day the other member opened
 * the pay rise page, so it would show the other person's activity (G4). And when their
 * open invitation link stops working. Never the other person's
 * id, name or items: only rows whose user_id is the person's own are read. Nothing is written for a
 * person with no row. Only the columns the registry lists for export are read.
 */
async function householdNotes(manager: EntityManager, userId: string): Promise<Array<string>> {
  const notes: Array<string> = [];
  const members = parseRows(
    "export.household-members",
    HouseholdMemberRow,
    await manager.query(
      `SELECT m."joined_at", m."shares_retirement_estimate", m."shares_income_comparison",
              m."shares_housing_line", m."retirement_estimate", m."slot", h."retirement_target_yearly_gbp",
              h."income_comparison_higher_slot", h."income_comparison_worked_out_at"
       FROM "household_members" m
       JOIN "households" h ON h."id" = m."household_id"
       WHERE m."user_id" = $1`,
      [userId],
    ),
  );
  for (const m of members) {
    notes.push(
      `Household: you joined a household on ${getUkCalendarDate(m.joined_at)}.`,
      m.shares_retirement_estimate
        ? "Household retirement: you share your retirement estimate with your household."
        : "Household retirement: you do not share your retirement estimate with your household.",
      m.shares_income_comparison
        ? "Household Child Benefit charge: you let your household compare your income with the other member's."
        : "Household Child Benefit charge: you do not let your household compare your income.",
      m.shares_housing_line
        ? "Household budget: you share the housing line Budget adds from your saved rent or mortgage."
        : "Household budget: you do not share the housing line Budget adds from your saved rent or mortgage.",
    );
    // The figures alone, never when they were worked out (G4), as with the answer below.
    if (m.retirement_estimate) {
      notes.push(
        `Household retirement figures: the figures of yours kept for the household view are ${JSON.stringify(m.retirement_estimate)}.`,
      );
    }
    // Whether an answer is stored, never when: the date would show the other member's activity (G4).
    if (m.income_comparison_worked_out_at !== null) {
      const higher = m.income_comparison_higher_slot;
      notes.push(
        higher === null
          ? `Household Child Benefit charge answer: ${PRODUCT.name}'s last answer was that your incomes were equal.`
          : higher === m.slot
            ? `Household Child Benefit charge answer: ${PRODUCT.name}'s last answer was that your income was the higher one.`
            : `Household Child Benefit charge answer: ${PRODUCT.name}'s last answer was that the other member's income was the higher one.`,
      );
    }
    if (m.retirement_target_yearly_gbp !== null) {
      notes.push(
        `Household retirement target: your household's yearly retirement income target is ${POUNDS().format(Number(m.retirement_target_yearly_gbp))}.`,
      );
    }
  }
  const invitations = parseRows(
    "export.household-invitations",
    HouseholdInvitationRow,
    await manager.query(
      `SELECT "expires_at" FROM "household_invitations" WHERE "inviter_user_id" = $1`,
      [userId],
    ),
  );
  for (const i of invitations) {
    notes.push(
      `Household invitation link: you have an open link that stops working on ${getUkCalendarDate(i.expires_at)}.`,
    );
  }
  const shared = parseRows(
    "export.household-shared-accounts",
    HouseholdSharedAccountRow,
    await manager.query(
      `SELECT "account_id", to_char("shares_from", 'YYYY-MM') AS "shares_from", "includes_past"
       FROM "household_shared_accounts" WHERE "user_id" = $1 ORDER BY "account_id"`,
      [userId],
    ),
  );
  if (shared.length > 0) {
    notes.push(
      `Household sharing: you share these accounts of yours with your household, by account id: ${shared
        .map(
          (s) =>
            `${s.account_id} (${s.includes_past ? "past balances included" : `balances from ${s.shares_from}`})`,
        )
        .join(", ")}.`,
    );
  }
  const lines = parseRows(
    "export.household-shared-budget-entries",
    HouseholdSharedBudgetEntryRow,
    await manager.query(
      `SELECT "budget_entry_id" FROM "household_shared_budget_entries"
       WHERE "user_id" = $1 ORDER BY "budget_entry_id"`,
      [userId],
    ),
  );
  if (lines.length > 0) {
    notes.push(
      `Household budget: you share these budget lines of yours with your household, by line id: ${lines.map((l) => l.budget_entry_id).join(", ")}.`,
    );
  }
  const matches = parseRows(
    "export.household-account-matches",
    HouseholdAccountMatchRow,
    await manager.query(
      `SELECT "account_id" FROM "household_account_matches"
       WHERE "user_id" = $1 ORDER BY "account_id"`,
      [userId],
    ),
  );
  if (matches.length > 0) {
    notes.push(
      `Household check-in: you matched these accounts of yours to one shared in your household, by account id: ${matches.map((x) => x.account_id).join(", ")}.`,
    );
  }
  return notes;
}
