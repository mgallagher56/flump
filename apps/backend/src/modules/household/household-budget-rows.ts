import {
  combineHouseholdBudget,
  convertBudgetRows,
  currenciesToConvert,
  HOUSEHOLD_HOUSING_LINE,
  householdBudgetCurrencies,
  householdOwnBudgetLines,
} from "@flump/finance-engine";
import type {
  HouseholdBudget,
  HouseholdBudgetMember,
  HouseholdBudgetRows,
  HouseholdOwnBudgetLine,
  HouseholdRates,
  OriginalAmount,
  RawAccount,
} from "@flump/finance-engine";
import { DEFAULT_CURRENCY } from "@flump/format";
import { IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { householdRatesUnavailable } from "./household-currency";
import type { HouseholdBudgetSourceMember } from "./household-visibility";

/** The profile facts the housing line reads and the person's currency, and nothing else: no pay. */
const PROFILE_COLUMNS = { housingStatus: true, monthlyHousingCost: true, currency: true } as const;

/**
 * One member's own saved rows, read in the caller's transaction and filtered by that member's id in
 * SQL. A line's amount can come from an account that is not shared (a linked line), so every row is
 * read here, and nothing but the shared ones is given in an answer.
 */
async function loadOwnRows(
  manager: EntityManager,
  userId: string,
): Promise<{ rows: HouseholdBudgetRows; currency: string }> {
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
    rows: { profile: housing, accounts, budgetEntries },
    currency: profile?.currency || DEFAULT_CURRENCY,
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
  keptIn: [],
};

const hasHousingLine = (lines: ReadonlyArray<HouseholdOwnBudgetLine>) =>
  lines.some((l) => l.line === HOUSEHOLD_HOUSING_LINE);

/** One member's saved rows and which of them they share. Never leaves this module's functions. */
interface BudgetMemberRead {
  addedBy: "you" | "other";
  /** The member's own currency: what they typed is in it. */
  currency: string;
  rows: HouseholdBudgetRows;
  /** Their lines as they keep them, in their own currency or a linked account's. */
  lines: ReadonlyArray<HouseholdOwnBudgetLine>;
  sharedLines: ReadonlySet<string>;
  sharedAccountIds: ReadonlySet<string>;
}

/** What `readHouseholdBudget` found, for `householdBudgetIn` to add up in the caller's currency. */
export interface HouseholdBudgetRead {
  members: ReadonlyArray<BudgetMemberRead>;
  viewerCurrency: string;
  /** The currencies the shared items are kept in, where a figure counts them. */
  kept: ReadonlyArray<string>;
  /**
   * The caller's own lines with their switches, each in the currency it is kept in, so they can be
   * read, and sharing stopped, with no exchange rate to hand. Housing kept in several currencies
   * has no amount here: adding them would need a rate.
   */
  yours: Array<
    HouseholdOwnBudgetLine & { shared: boolean; currency: string; severalCurrencies: boolean }
  >;
}

/** The caller's own line as they keep it, with no amount when it would add two currencies. */
const asKeptByOwner = (line: HouseholdOwnBudgetLine, currency: string) => {
  const severalCurrencies = line.monthly !== null && line.keptIn.length > 1;
  return {
    ...line,
    monthly: severalCurrencies ? null : line.monthly,
    currency: (line.keptIn.length === 1 ? line.keptIn[0] : undefined) ?? currency,
    severalCurrencies,
  };
};

/**
 * Reads what each member shares, and the caller's own lines with their switches. A member who
 * shares nothing is not read at all, except the caller, whose own lines are theirs to see. Called
 * only with the members householdBudgetSources allows, in the same snapshot.
 */
export async function readHouseholdBudget(
  manager: EntityManager,
  sources: ReadonlyArray<HouseholdBudgetSourceMember>,
  asOf: Date,
): Promise<HouseholdBudgetRead> {
  const members: Array<BudgetMemberRead> = [];
  let yours: HouseholdBudgetRead["yours"] = [];
  let viewerCurrency: string = DEFAULT_CURRENCY;
  for (const source of sources) {
    const sharesNothing = source.lines.size === 0 && source.accountIds.size === 0;
    if (source.addedBy === "other" && sharesNothing) {
      continue;
    }
    const { rows, currency } = await loadOwnRows(manager, source.userId);
    const lines = householdOwnBudgetLines(rows, asOf, currency);
    if (source.addedBy === "you") {
      viewerCurrency = currency;
      const listed =
        source.lines.has(HOUSEHOLD_HOUSING_LINE) && !hasHousingLine(lines)
          ? [HOUSING_NOT_IN_BUDGET, ...lines]
          : lines;
      yours = listed
        .map((l) => ({ ...asKeptByOwner(l, currency), shared: source.lines.has(l.line) }))
        // A line that has ended counts nowhere again: listed only while there is a share to stop.
        .filter((l) => l.shared || !l.ended);
    }
    members.push({
      addedBy: source.addedBy,
      currency,
      rows,
      lines,
      sharedLines: source.lines,
      sharedAccountIds: source.accountIds,
    });
  }
  return {
    members,
    viewerCurrency,
    kept: householdBudgetCurrencies(
      members.map((m) => ({
        addedBy: m.addedBy,
        currency: m.currency,
        lines: m.lines.filter((l) => m.sharedLines.has(l.line)),
        accounts: sharedAccounts(m.rows.accounts ?? [], m.sharedAccountIds),
      })),
    ),
    yours,
  };
}

/**
 * The household budget over what each member shares, in the caller's currency. Each member's rows
 * are converted before their lines are worked out, then only the shared ones are kept, each with
 * what it comes to as its owner keeps it. Throws when a counted amount has no rate: it would be
 * added unconverted.
 */
export function householdBudgetIn(
  { members, viewerCurrency, kept }: HouseholdBudgetRead,
  rates: HouseholdRates,
  asOf: Date,
): HouseholdBudget {
  if (currenciesToConvert(kept, viewerCurrency).some((code) => !rates.perUnit.has(code))) {
    throw householdRatesUnavailable();
  }
  return combineHouseholdBudget(
    members.map((m): HouseholdBudgetMember => {
      const rows = convertBudgetRows(m.rows, m.currency, rates);
      const asKept = new Map(m.lines.map((l) => [l.line, l]));
      return {
        addedBy: m.addedBy,
        lines: householdOwnBudgetLines(rows, asOf, viewerCurrency)
          .filter((l) => m.sharedLines.has(l.line))
          .map((l) => ({ ...l, original: originalOf(asKept.get(l.line), viewerCurrency) })),
        accounts: sharedAccounts(rows.accounts ?? [], m.sharedAccountIds),
      };
    }),
  );
}

/** What a converted line comes to as its owner keeps it; null when it was not converted. */
function originalOf(
  line: HouseholdOwnBudgetLine | undefined,
  viewerCurrency: string,
): OriginalAmount | null {
  const [currency, ...others] = line?.keptIn ?? [];
  // Housing that adds mortgages in two currencies has no one original amount.
  return line && line.monthly !== null && currency && others.length === 0
    ? currency === viewerCurrency
      ? null
      : { amount: line.monthly, currency }
    : null;
}
