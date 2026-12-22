import { DEFAULT_CURRENCY } from "@flump/format";
import { ConflictException } from "@nestjs/common";
import type { DataSource, EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import { isHouseholdEnabled } from "../../config/household-gate";

/**
 * One currency per household (owner, 22 December 2026). Household figures add both people's amounts
 * together and nothing converts, so two people whose profiles are in different currencies cannot
 * share one. It is refused where it would start: joining (HouseholdService) and a change of country
 * (updateProfileIn). A household that is mixed all the same gets no figures, only its state.
 */

const PersonCurrencyRow = z.object({ user_id: z.string(), currency: z.string().nullable() });
const OtherCurrencyRow = z.object({ currency: z.string().nullable() });
const DifferRow = z.object({ differ: z.boolean() });

/** Two people's currencies do not match: joining is refused, and a mixed household has no figures. */
export const householdCurrenciesDiffer = () =>
  new ConflictException({
    statusCode: 409,
    error: "household_currencies_differ",
    message: "The two people use different currencies. A household works in one currency.",
  });

/**
 * Whether two people use the same currency, for a write that puts them in one household. Both
 * profile rows are held (FOR SHARE, in id order) until the transaction ends. A change of country
 * locks its own row first and looks for a household after, so whichever of the two comes second
 * sees what the first one saved.
 */
export async function lockSameCurrency(
  em: EntityManager,
  userIds: readonly [string, string],
): Promise<boolean> {
  const rows = parseRows(
    "household-currency.lock",
    PersonCurrencyRow,
    await em.query(
      `SELECT p."user_id", p."currency" FROM "user_profiles" p
       WHERE p."user_id" = ANY($1::varchar[])
       ORDER BY p."user_id"
       FOR SHARE`,
      [[...userIds]],
    ),
  );
  const currencyOf = (userId: string) =>
    rows.find((r) => r.user_id === userId)?.currency || DEFAULT_CURRENCY;
  return currencyOf(userIds[0]) === currencyOf(userIds[1]);
}

/** Whether the viewer's household has people in different currencies. False when in none. */
export async function isMixedCurrencyHousehold(
  db: EntityManager | DataSource,
  viewerId: string,
): Promise<boolean> {
  const rows = parseRows(
    "household-currency.differ",
    DifferRow,
    await db.query(
      `SELECT count(DISTINCT COALESCE(NULLIF(p."currency", ''), $2)) > 1 AS "differ"
       FROM "household_members" m
       LEFT JOIN "user_profiles" p ON p."user_id" = m."user_id"
       WHERE m."household_id" = (
         SELECT v."household_id" FROM "household_members" v WHERE v."user_id" = $1
       )`,
      [viewerId, DEFAULT_CURRENCY],
    ),
  );
  return rows[0]?.differ === true;
}

/**
 * Whether taking this currency would leave the person's household in two: a yes or no and nothing
 * else, as the profile module asks it. Moving to the other person's currency is a no, since that
 * puts a mixed household right. Run it holding the person's
 * own profile row (see lockSameCurrency). With the household switch off nobody can leave, and no
 * household figure is shown, so the answer is no.
 */
export async function wouldSplitHouseholdCurrency(
  em: EntityManager,
  userId: string,
  currency: string,
): Promise<boolean> {
  if (!isHouseholdEnabled(process.env)) {
    return false;
  }
  const others = parseRows(
    "household-currency.other",
    OtherCurrencyRow,
    await em.query(
      `SELECT p."currency"
       FROM "household_members" v
       JOIN "household_members" o
         ON o."household_id" = v."household_id" AND o."user_id" <> v."user_id"
       LEFT JOIN "user_profiles" p ON p."user_id" = o."user_id"
       WHERE v."user_id" = $1`,
      [userId],
    ),
  );
  return others.some((o) => (o.currency || DEFAULT_CURRENCY) !== currency);
}
