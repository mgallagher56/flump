import {
  combineHouseholdBudget,
  HOUSEHOLD_HOUSING_LINE,
  householdOwnBudgetLines,
} from "@flump/finance-engine";
import type {
  HouseholdBudget,
  HouseholdBudgetMember,
  HouseholdOwnBudgetLine,
  RawAccount,
} from "@flump/finance-engine";
import { IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import type { HouseholdBudgetSourceMember } from "./household-visibility";

/** The profile facts the housing line reads, and nothing else of the profile: no pay. */
const PROFILE_COLUMNS = { housingStatus: true, monthlyHousingCost: true } as const;

/**
 * One member's own spending lines and accounts, worked out from their own saved rows as their
 * Budget page works them out, read in the caller's transaction and filtered by that member's id in
 * SQL. A line's amount can come from an account that is not shared (a linked line), so every row is
 * read here and nothing leaves this file until the shared ones are picked.
 */
async function loadOwnBudget(
  manager: EntityManager,
  userId: string,
  asOf: Date,
): Promise<{ lines: Array<HouseholdOwnBudgetLine>; accounts: Array<RawAccount> }> {
  const profile = await manager
    .getRepository(UserProfile)
    .findOne({ where: { userId }, select: PROFILE_COLUMNS });
  // Open ones only, as the person's own Budget counts them.
  const accounts = await manager
    .getRepository(Account)
    .find({ where: { userId, closedOn: IsNull() }, order: { createdAt: "ASC" } });
  // Every line, income too: Budget adds the housing line only once a budget has a line of any kind.
  // householdOwnBudgetLines drops the income lines, so none gets past it.
  const budgetEntries = await manager
    .getRepository(BudgetEntry)
    .find({ where: { userId }, order: { createdAt: "ASC" } });
  // Only the columns read above; an unanswered one stays unanswered (the engine never invents one).
  const housing = {
    housingStatus: profile?.housingStatus ?? undefined,
    monthlyHousingCost: profile?.monthlyHousingCost ?? undefined,
  };
  return {
    lines: householdOwnBudgetLines({ profile: housing, accounts, budgetEntries }, asOf),
    accounts,
  };
}

/** The accounts a member shares. A link to an account they do not share is dropped, as in C4. */
const sharedAccounts = (
  accounts: ReadonlyArray<RawAccount>,
  sharedIds: ReadonlySet<string>,
): Array<RawAccount> =>
  accounts.flatMap((a) =>
    a.id !== undefined && sharedIds.has(a.id)
      ? [
          {
            ...a,
            linkedAccountId:
              a.linkedAccountId && sharedIds.has(a.linkedAccountId) ? a.linkedAccountId : null,
          },
        ]
      : [],
  );

/** A share of the housing line with no such line now: listed so the person can still stop it. */
const HOUSING_NOT_IN_BUDGET: HouseholdOwnBudgetLine = {
  line: HOUSEHOLD_HOUSING_LINE,
  name: "Housing",
  category: "housing",
  joint: false,
  monthly: null,
  ended: false,
  row: null,
};

const hasHousingLine = (lines: ReadonlyArray<HouseholdOwnBudgetLine>) =>
  lines.some((l) => l.line === HOUSEHOLD_HOUSING_LINE);

/**
 * The household budget over what each member shares, and the caller's own lines with their
 * switches. A member who shares nothing is not read at all, except the caller, whose own lines are
 * theirs to see. Called only with the members householdBudgetSources allows.
 */
export async function computeHouseholdBudget(
  manager: EntityManager,
  sources: ReadonlyArray<HouseholdBudgetSourceMember>,
  asOf: Date,
): Promise<{
  budget: HouseholdBudget;
  yours: Array<HouseholdOwnBudgetLine & { shared: boolean }>;
}> {
  const members: Array<HouseholdBudgetMember> = [];
  let yours: Array<HouseholdOwnBudgetLine & { shared: boolean }> = [];
  for (const source of sources) {
    const sharesNothing = source.lines.size === 0 && source.accountIds.size === 0;
    if (source.addedBy === "other" && sharesNothing) {
      continue;
    }
    const own = await loadOwnBudget(manager, source.userId, asOf);
    if (source.addedBy === "you") {
      const listed =
        source.lines.has(HOUSEHOLD_HOUSING_LINE) && !hasHousingLine(own.lines)
          ? [HOUSING_NOT_IN_BUDGET, ...own.lines]
          : own.lines;
      yours = listed
        .map((l) => ({ ...l, shared: source.lines.has(l.line) }))
        // A line that has ended counts nowhere again: listed only while there is a share to stop.
        .filter((l) => l.shared || !l.ended);
    }
    members.push({
      addedBy: source.addedBy,
      lines: own.lines.filter((l) => source.lines.has(l.line)),
      accounts: sharedAccounts(own.accounts, source.accountIds),
    });
  }
  return { budget: combineHouseholdBudget(members), yours };
}
