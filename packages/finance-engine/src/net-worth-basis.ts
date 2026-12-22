import { accountCategory, categorizeAccountType } from "./account-category.js";
import type { AccountCategory } from "./account-category.js";
import { hasSavedPropertyKind, isBuyToLetAccount } from "./buy-to-let.js";

/**
 * The user's three choices about what net worth counts (owner ruling, net worth choices). Every
 * net worth, total assets, total liabilities and history figure is computed under one of these;
 * there is no basis-free net worth.
 *
 * - `countProperty`: every Property account value and every Mortgage balance count (equity).
 *   Off: neither counts. Never one side alone.
 * - `countStudentLoan`: student loans count as a debt in net worth and total liabilities. They
 *   never enter consumer debt or debt payoff, whatever the choice.
 * - `countPension`: pension accounts count as an asset in net worth and total assets. Off by
 *   default (owner, 19 December 2026: "allow the option to add pension in net worth, but don't
 *   include by default"). Retirement and pension pages always read pensions, whatever the choice.
 *
 * Other loans, including ones secured on a home (type "Loan"), always count.
 */
export interface NetWorthBasis {
  countProperty: boolean;
  countStudentLoan: boolean;
  countPension: boolean;
}

/**
 * The defaults: property counts, student loans do not (D-5-B), pensions do not (owner, 19 December
 * 2026).
 */
export const DEFAULT_NET_WORTH_BASIS: Readonly<NetWorthBasis> = Object.freeze({
  countProperty: true,
  countStudentLoan: false,
  countPension: false,
});

/**
 * The defaults with pensions counted, one constant for every basis that must count them: the
 * retirement pot series (it is about pensions), the marketing sample households (both keep the
 * same GBP 40,000 net worth, owner 16 December 2026) and the engine's test personas.
 */
export const NET_WORTH_BASIS_WITH_PENSION: Readonly<NetWorthBasis> = Object.freeze({
  ...DEFAULT_NET_WORTH_BASIS,
  countPension: true,
});

/** The profile fields the choices are stored in (user_profiles). */
export interface NetWorthBasisProfileFields {
  netWorthCountsProperty?: boolean | null;
  netWorthCountsStudentLoan?: boolean | null;
  netWorthCountsPension?: boolean | null;
}

/** The user's basis from their profile. A missing profile or field means the default. */
export function netWorthBasisFromProfile(
  profile: NetWorthBasisProfileFields | null | undefined,
): NetWorthBasis {
  const p = profile ?? {};
  return {
    countProperty:
      typeof p.netWorthCountsProperty === "boolean"
        ? p.netWorthCountsProperty
        : DEFAULT_NET_WORTH_BASIS.countProperty,
    countStudentLoan:
      typeof p.netWorthCountsStudentLoan === "boolean"
        ? p.netWorthCountsStudentLoan
        : DEFAULT_NET_WORTH_BASIS.countStudentLoan,
    countPension:
      typeof p.netWorthCountsPension === "boolean"
        ? p.netWorthCountsPension
        : DEFAULT_NET_WORTH_BASIS.countPension,
  };
}

/** Whether an account of this category counts towards net worth under the basis. */
export function countsTowardNetWorth(category: AccountCategory, basis: NetWorthBasis): boolean {
  if (category === "property" || category === "mortgages") {
    return basis.countProperty;
  }
  if (category === "studentLoans") {
    return basis.countStudentLoan;
  }
  if (category === "pensions") {
    return basis.countPension;
  }
  // A child's money is never the person's own, so no choice brings it in.
  return category !== "childSavings";
}

/**
 * What a net worth figure leaves out, in the fixed order surfaces list them. Only kinds the user
 * has accounts for appear.
 *
 * - `property`, `mortgage`, `studentLoan`, `pension`: accounts of that kind exist and the basis leaves them out.
 * - `childSavings`: accounts marked as a child's money, which never count.
 * - `homeValueMissing`: property counts and a mortgage with a balance has no Property value saved
 *   for it, main home and buy-to-let checked separately by the saved kind. A valued property with
 *   no kind saved may be the one the mortgage is on, so nothing is said to be missing while there
 *   is one to spare. The mortgage still counts; surfaces ask for the value instead of showing a
 *   leave-out line.
 */
export type NetWorthLeftOut =
  | "property"
  | "mortgage"
  | "studentLoan"
  | "pension"
  | "childSavings"
  | "homeValueMissing";

export const NET_WORTH_LEFT_OUT_ORDER: ReadonlyArray<NetWorthLeftOut> = [
  "property",
  "mortgage",
  "studentLoan",
  "pension",
  "childSavings",
  "homeValueMissing",
];

/** An account as any caller holds it: a raw row, an API DTO or a fixture. */
export interface NetWorthScopeAccount {
  id?: string | number | null;
  name?: string | null;
  type?: string | null;
  balance?: number | string | null;
  /** The saved kind: it, not the name, says whether a property or mortgage is buy to let. */
  accountSubtype?: string | null;
  childMoney?: boolean | null;
}

export interface NetWorthScope {
  basis: NetWorthBasis;
  /** Whether the account counts towards net worth. Unknown ids do not count. */
  counts(accountId: string): boolean;
  leftOut: Array<NetWorthLeftOut>;
}

function positiveAmount(value: number | string | null | undefined): number {
  const n = Math.abs(Number(value));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Which accounts count under the basis, and what the figure leaves out. Account ids default to
 * `acc_<index>` when missing, matching PortfolioSnapshot.
 */
export function resolveNetWorthScope(
  accounts: ReadonlyArray<NetWorthScopeAccount>,
  basis: NetWorthBasis,
): NetWorthScope {
  const counted = new Set<string>();
  const present = new Set<AccountCategory>();
  const groups = {
    home: { value: 0, mortgage: 0 },
    buyToLet: { value: 0, mortgage: 0 },
  };
  // Valued properties with no kind saved: a plain name puts them with the home, but that is only a
  // guess, so each may stand for either side.
  let unsortedProperties = 0;
  let sortedHomeValue = false;

  accounts.forEach((acc, index) => {
    const id = String(acc.id ?? `acc_${index}`);
    const category = accountCategory(acc);
    present.add(category);
    if (countsTowardNetWorth(category, basis)) {
      counted.add(id);
    }
    if (category === "property" || category === "mortgages") {
      const group = isBuyToLetAccount(acc) ? groups.buyToLet : groups.home;
      if (category === "property") {
        const value = positiveAmount(acc.balance);
        group.value += value;
        if (value > 0 && group === groups.home) {
          if (hasSavedPropertyKind(acc)) {
            sortedHomeValue = true;
          } else {
            unsortedProperties += 1;
          }
        }
      } else {
        group.mortgage += positiveAmount(acc.balance);
      }
    }
  });

  const leftOut: Array<NetWorthLeftOut> = [];
  if (!basis.countProperty && present.has("property")) {
    leftOut.push("property");
  }
  if (!basis.countProperty && present.has("mortgages")) {
    leftOut.push("mortgage");
  }
  if (!basis.countStudentLoan && present.has("studentLoans")) {
    leftOut.push("studentLoan");
  }
  if (!basis.countPension && present.has("pensions")) {
    leftOut.push("pension");
  }
  if (present.has("childSavings")) {
    leftOut.push("childSavings");
  }
  const homeMissing = groups.home.mortgage > 0 && groups.home.value <= 0;
  // The home's own mortgage takes one unsorted property unless a property is saved as the home.
  const spareProperties =
    unsortedProperties - (groups.home.mortgage > 0 && !sortedHomeValue ? 1 : 0);
  const rentalMissing =
    groups.buyToLet.mortgage > 0 && groups.buyToLet.value <= 0 && spareProperties <= 0;
  if (basis.countProperty && (homeMissing || rentalMissing)) {
    leftOut.push("homeValueMissing");
  }

  return {
    basis: { ...basis },
    counts: (accountId: string) => counted.has(accountId),
    leftOut,
  };
}

const LEFT_OUT_WORDS: Record<Exclude<NetWorthLeftOut, "homeValueMissing">, string> = {
  property: "property",
  mortgage: "mortgage",
  studentLoan: "student loan",
  pension: "pension",
  childSavings: "children's savings",
};

/** Which of the net worth choices apply to a user: only those they hold an account for. */
export interface NetWorthChoicesAvailable {
  /** The user has a property or a mortgage account, so the property choice changes a figure. */
  property: boolean;
  /** The user has a student loan account, so the student loan choice changes a figure. */
  studentLoan: boolean;
  /** The user has a pension account, so the pension choice changes a figure. */
  pension: boolean;
}

/**
 * Which net worth choices to offer (owner ruling 2026-11-15): the property choice once the user
 * has a property or mortgage account, the student loan choice once they have a student loan
 * account, the pension choice once they have a pension account. This only decides what is offered; the saved choices are never changed by it.
 */
export function netWorthChoicesAvailable(
  accounts: ReadonlyArray<{ type?: string | null }>,
): NetWorthChoicesAvailable {
  const present = new Set(accounts.map((acc) => categorizeAccountType(acc.type ?? "other")));
  return {
    property: present.has("property") || present.has("mortgages"),
    studentLoan: present.has("studentLoans"),
    pension: present.has("pensions"),
  };
}

/** True when Settings offers at least one net worth choice, so "Change what counts" has somewhere to go. */
export function offersAnyNetWorthChoice(choices: NetWorthChoicesAvailable): boolean {
  return choices.property || choices.studentLoan || choices.pension;
}

/**
 * "property, mortgage, student loan or pension": the leave-out items in their fixed order, joined by
 * commas and "or". Empty when nothing is left out.
 */
export function joinNetWorthLeftOut(leftOut: ReadonlyArray<NetWorthLeftOut>): string {
  const words = leftOut.flatMap((k) => (k === "homeValueMissing" ? [] : [LEFT_OUT_WORDS[k]]));
  if (words.length <= 1) {
    return words.join("");
  }
  return `${words.slice(0, -1).join(", ")} or ${words.slice(-1).join("")}`;
}

/**
 * What a net worth figure's working says it leaves out, or null when nothing is. A child's money is
 * said apart, since the account's own mark leaves it out and no net worth choice does.
 */
export function netWorthLeftOutNote(leftOut: ReadonlyArray<NetWorthLeftOut>): string | null {
  const chosen = joinNetWorthLeftOut(leftOut.flatMap((k) => (k === "childSavings" ? [] : [k])));
  const notes = [
    ...(chosen ? [`Accounts you have chosen not to count (${chosen}) are left out.`] : []),
    ...(leftOut.includes("childSavings") ? ["Children's savings are not included."] : []),
  ];
  return notes.length > 0 ? notes.join(" ") : null;
}
