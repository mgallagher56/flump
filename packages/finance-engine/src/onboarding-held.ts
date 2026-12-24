import { accountCategory } from "./account-category.js";
import type { AccountCategoryInput } from "./account-category.js";
import { BUDGET_HOUSING_CATEGORY, BUDGET_SAVINGS_CATEGORY } from "./budget-entry-names.js";
import { isBuyToLetAccount } from "./buy-to-let.js";
import type { OnboardingSeedJob } from "./onboarding.js";

interface HeldAccount extends AccountCategoryInput {
  name?: string | null;
  accountSubtype?: string | null;
}

/** Whether an account is the person's own home, whatever it is called. A buy-to-let one is not. */
export function isHomeAccount(account: HeldAccount): boolean {
  return accountCategory(account) === "property" && !isBuyToLetAccount(account);
}

interface HeldEntry {
  name?: string | null;
  category: string;
  isIncome: boolean;
  oneOff?: boolean | null;
}

/** What an account stands in for, or null when set-up's question is about something else. */
function accountKind(account: HeldAccount): string | null {
  const category = accountCategory(account);
  if ((category === "mortgages" || category === "property") && isBuyToLetAccount(account)) {
    return null;
  }
  // Set-up asks for total savings, so money in investments is part of the same answer.
  return category === "investments" ? "savings" : category;
}

function entryKind(entry: HeldEntry): string | null {
  if (entry.isIncome) {
    return "income";
  }
  if (entry.category === BUDGET_SAVINGS_CATEGORY) {
    return null;
  }
  return entry.category === BUDGET_HOUSING_CATEGORY ? "housing" : "living";
}

/**
 * The keys of the jobs Finish must not run, because the person already holds what they would add.
 * One set-up saved before is known by its name. Any other row of the same kind came from an import,
 * or was added by hand after "Save and exit": it is the fuller record, and the figure typed in
 * set-up beside it would count the same money twice.
 */
export function heldSeedKeys(
  jobs: ReadonlyArray<OnboardingSeedJob>,
  accounts: ReadonlyArray<HeldAccount>,
  allEntries: ReadonlyArray<HeldEntry>,
): Array<string> {
  const entries = allEntries.filter((entry) => !entry.oneOff);
  const accountKeys = new Set(accounts.map((account) => `account:${account.name}`));
  const entryKeys = new Set(entries.map((entry) => `entry:${entry.name}`));
  const own = new Set(jobs.map((job) => job.key));
  const accountKinds = new Set(
    accounts.flatMap((account) => (own.has(`account:${account.name}`) ? [] : accountKind(account))),
  );
  const entryKinds = new Set(
    entries.flatMap((entry) => (own.has(`entry:${entry.name}`) ? [] : entryKind(entry))),
  );
  const isHeld = (job: OnboardingSeedJob): boolean => {
    if (job.endpoint === "/budget-entries") {
      return entryKeys.has(job.key) || entryKinds.has(entryKind(job.payload));
    }
    if (job.endpoint === "/accounts") {
      return accountKeys.has(job.key) || accountKinds.has(accountKind(job.payload));
    }
    return accountKeys.has(job.key) || accountKinds.has("mortgages");
  };
  return jobs.flatMap((job) => (isHeld(job) ? job.key : []));
}
