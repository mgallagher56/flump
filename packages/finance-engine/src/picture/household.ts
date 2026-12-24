import { accountCategory, isLiabilityCategory } from "../account-category.js";
import type { FigureWorking } from "../figure-working.js";
import { resolveAccountOwnership, resolveAccountSharePercent } from "../joint-share.js";
import { DEFAULT_NET_WORTH_BASIS } from "../net-worth-basis.js";
import type { NetWorthBasis } from "../net-worth-basis.js";
import { PortfolioSnapshot } from "../portfolio.js";
import type { RawAccount } from "../portfolio.js";
import type { UkTaxYear } from "../types.js";
import { figureKnown, figureUnknown } from "./figure.js";
import type { Figure } from "./figure.js";
import type { MissingKey, ProfileFacts } from "./input.js";
import { selectDebtTotals, selectNetWorth } from "./selectors/portfolio-totals.js";
import type { DebtTotals, NetWorthTotals } from "./selectors/portfolio-totals.js";
import { selectTakeHome } from "./selectors/take-home.js";

/**
 * E34 C2: a household picture from two person pictures. Engine only: no route, screen or tool
 * reads it yet. The household itself (C3) is built behind an off-by-default switch that stays off
 * until the launch conditions in apps/backend/src/config/household-gate.ts are met,
 * and only the owner turns it on (DECISIONS, 25 November 2026, "Build it gated now").
 *
 * Rules this function keeps (E34 plan sections 2, 3 and 7):
 * - Tax is worked out per person with the existing engine (`selectTakeHome` on each person's own
 *   profile, region included) and the results are added. Income is never pooled for tax. UK
 *   income tax is charged on each person separately (independent taxation, Finance Act 1988,
 *   HMRC Capital Gains Manual CG22100, https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg22100,
 *   read 25 November 2026).
 * - A joint account counts once. The caller says which of one person's accounts is the same
 *   item as which of the other's (`jointAccounts`); the engine never guesses a match by name.
 * - The result holds totals only. No figure in it says which person holds, counts or pays in
 *   what (G3, and "a shared total never shows who paid in what"): swapping the two people gives
 *   the same result.
 * - The caller passes only rows each person chose to share (G2). This function reads nothing else.
 */

/** The saved rows one person shares into the household picture. */
export interface HouseholdMemberRows {
  profile: ProfileFacts;
  accounts: ReadonlyArray<RawAccount>;
}

/** One joint item as each person saved it: an account id from each person's own rows. */
export interface JointAccountLink {
  a: string;
  b: string;
}

export interface HouseholdPictureInput {
  a: HouseholdMemberRows;
  b: HouseholdMemberRows;
  jointAccounts?: ReadonlyArray<JointAccountLink>;
  /** The household's own net worth choices (plan section 5), not either person's. */
  netWorthBasis?: NetWorthBasis;
}

/** Take-home pay of the two people added together. Each person's tax is their own. */
export interface HouseholdTakeHome {
  monthly: number;
  annual: number;
  /** Income tax of both, added; null when either take-home was typed rather than worked out. */
  incomeTax: number | null;
  /** National Insurance of both, added; null on the same terms. */
  nationalInsurance: number | null;
}

/**
 * How the joint links were used. Counts only: none names a person or an item.
 * - `countedOnce`: linked items whose two copies agree, counted once in full.
 * - `sharesNotSummingTo100`: of those, items whose two shares do not add up to 100%. The whole is
 *   still counted once; the shares only split it for each person's own view.
 * - `copiesDiffer`: linked items whose two copies differ in a field a figure reads (the balance,
 *   monthly amount, rate, credit limit, name, type or subtype). Each person's share of their own
 *   copy is counted, as in their own picture, since picking either copy would be a guess.
 * - `notLinked`: joint accounts with no link. Counted at the share their owner gave.
 * - `ignoredLinks`: links that name a missing account, an account used by another link, an
 *   account that is not joint (ISAs and pensions never are), or two accounts of different kinds.
 */
export interface HouseholdJointItems {
  countedOnce: number;
  sharesNotSummingTo100: number;
  copiesDiffer: number;
  notLinked: number;
  ignoredLinks: number;
}

export interface HouseholdPicture {
  netWorth: NetWorthTotals;
  debt: DebtTotals;
  takeHome: Figure<HouseholdTakeHome>;
  jointItems: HouseholdJointItems;
}

export interface BuildHouseholdPictureOptions {
  taxYear?: UkTaxYear;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A stored number, or null when missing or unreadable (so two missing values agree). */
function storedNumber(value: unknown): number | null {
  // Number(null) and Number("") are 0, so both are caught first; undefined becomes NaN below.
  if (value === null || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function categoryOf(account: RawAccount) {
  return accountCategory({ type: String(account.type || "other"), childMoney: account.childMoney });
}

/** Text fields a household figure reads (the home estimate label, buy-to-let by name or subtype). */
const SAME_TEXT_FIELDS = [
  "name",
  "type",
  "accountSubtype",
  "currency",
  "promoZeroPercentUntil",
] as const;
/** Number fields a household figure reads, besides the balance. */
const SAME_NUMBER_FIELDS = ["monthlyContribution", "interestRate", "creditLimit"] as const;

const storedText = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

/**
 * Whether two copies of one joint item agree on every field a household figure reads, so either
 * copy gives the same figures and the result does not depend on whose copy is kept. The balance
 * of a liability or a student loan may be stored either sign (the snapshot counts its size); an
 * asset keeps its sign. The copies are of the same kind (checked by the caller).
 */
function copiesAgree(x: RawAccount, y: RawAccount): boolean {
  const category = categoryOf(x);
  const unsigned = isLiabilityCategory(category) || category === "studentLoans";
  const balance = (acc: RawAccount) => {
    const n = storedNumber(acc.balance);
    return n === null ? null : round2(unsigned ? Math.abs(n) : n);
  };
  return (
    balance(x) === balance(y) &&
    SAME_NUMBER_FIELDS.every((f) => storedNumber(x[f]) === storedNumber(y[f])) &&
    SAME_TEXT_FIELDS.every((f) => storedText(x[f]) === storedText(y[f]))
  );
}

/**
 * Ids are prefixed per person so two people's rows never collide. A link to a copy that was
 * dropped (`moved`) points at the copy that was kept instead.
 */
function prefixed(
  account: RawAccount,
  index: number,
  prefix: string,
  moved: ReadonlyMap<string, string> = new Map(),
): RawAccount {
  const id = `${prefix}${String(account.id || `acc_${index}`)}`;
  const target = storedText(account.linkedAccountId);
  const linked =
    target === null ? account.linkedAccountId : (moved.get(target) ?? `${prefix}${target}`);
  return { ...account, id, linkedAccountId: linked };
}

/** A saved account that counts as joint (a missing one, an ISA or a pension never does). */
function isJoint(account: RawAccount | undefined): account is RawAccount {
  return resolveAccountOwnership(account) === "joint";
}

function ownId(account: RawAccount, index: number): string {
  return String(account.id || `acc_${index}`);
}

/** The household's account rows, each joint item once where the links allow, and the counts. */
export function combineHouseholdAccounts(
  a: ReadonlyArray<RawAccount>,
  b: ReadonlyArray<RawAccount>,
  links: ReadonlyArray<JointAccountLink> = [],
): { accounts: Array<RawAccount>; jointItems: HouseholdJointItems } {
  const aById = new Map(a.map((acc, i) => [ownId(acc, i), acc]));
  const bById = new Map(b.map((acc, i) => [ownId(acc, i), acc]));
  const usedA = new Set<string>();
  const usedB = new Set<string>();
  /** A's row to count in full, by A id; B's copy is then dropped. */
  const wholeInA = new Map<string, RawAccount>();
  /** B's dropped copies, each with the id of A's copy that is kept. */
  const droppedB = new Map<string, string>();
  const jointItems: HouseholdJointItems = {
    countedOnce: 0,
    sharesNotSummingTo100: 0,
    copiesDiffer: 0,
    notLinked: 0,
    ignoredLinks: 0,
  };

  for (const link of links) {
    const x = aById.get(link.a);
    const y = bById.get(link.b);
    if (
      !isJoint(x) ||
      !isJoint(y) ||
      usedA.has(link.a) ||
      usedB.has(link.b) ||
      categoryOf(x) !== categoryOf(y)
    ) {
      jointItems.ignoredLinks += 1;
      continue;
    }
    usedA.add(link.a);
    usedB.add(link.b);
    if (!copiesAgree(x, y)) {
      jointItems.copiesDiffer += 1;
      continue;
    }
    jointItems.countedOnce += 1;
    // Each share as the person's own picture counts it (C1: 50% when none is saved).
    if (resolveAccountSharePercent(x) + resolveAccountSharePercent(y) !== 100) {
      jointItems.sharesNotSummingTo100 += 1;
    }
    // Counted at 100%: the whole, once.
    wholeInA.set(link.a, { ...x, sharePercent: 100 });
    droppedB.set(link.b, `a:${link.a}`);
  }

  for (const [id, acc] of aById) {
    if (!usedA.has(id) && isJoint(acc)) {
      jointItems.notLinked += 1;
    }
  }
  for (const [id, acc] of bById) {
    if (!usedB.has(id) && isJoint(acc)) {
      jointItems.notLinked += 1;
    }
  }

  const accounts = [
    ...a.map((acc, i) => prefixed(wholeInA.get(ownId(acc, i)) ?? acc, i, "a:")),
    ...b.flatMap((acc, i) =>
      droppedB.has(ownId(acc, i)) ? [] : [prefixed(acc, i, "b:", droppedB)],
    ),
  ];
  return { accounts, jointItems };
}

/**
 * Each person's take-home from their own profile, added. Unknown when either is unknown, naming
 * the missing facts without saying whose they are.
 */
export function selectHouseholdTakeHome(
  a: ProfileFacts,
  b: ProfileFacts,
  opts: BuildHouseholdPictureOptions = {},
): Figure<HouseholdTakeHome> {
  const x = selectTakeHome(a, { taxYear: opts.taxYear });
  const y = selectTakeHome(b, { taxYear: opts.taxYear });
  if (x.status !== "known" || y.status !== "known") {
    // One fixed order, so the result does not depend on whose figure it is: a refusal (with its
    // notice), then an unsupported year, then facts not set.
    const unknowns = [x, y].filter((f) => f.status === "unknown");
    const missing = [...new Set(unknowns.flatMap((f) => f.missing))].sort() as Array<MissingKey>;
    const first =
      unknowns.find((f) => f.notice !== undefined) ??
      unknowns.find((f) => f.reason === "unsupported-year") ??
      unknowns[0];
    return figureUnknown<HouseholdTakeHome>(missing, first?.reason, first?.notice);
  }
  const sumOrNull = (p: number | null, q: number | null) =>
    p === null || q === null ? null : round2(p + q);
  const value: HouseholdTakeHome = {
    monthly: round2(x.value.monthly + y.value.monthly),
    annual: round2(x.value.annual + y.value.annual),
    incomeTax: sumOrNull(x.value.incomeTax, y.value.incomeTax),
    nationalInsurance: sumOrNull(x.value.nationalInsurance, y.value.nationalInsurance),
  };
  // A sum the engine made, so "derived"; an assumption behind either part carries into it.
  const assumptions = [...new Set([...(x.assumptions ?? []), ...(y.assumptions ?? [])])];
  return figureKnown(value, assumptions.length > 0 ? "assumption" : "derived", assumptions);
}

/** True for a per-person part id ("a:..." or "b:..."), as `prefixed` writes them. */
export function isPersonKey(key: string): boolean {
  return key.startsWith("a:") || key.startsWith("b:");
}

/**
 * A working over the combined rows, made the same whichever person is first (G3): the parts are
 * put in one fixed order and their per-person ids ("a:", "b:") become plain item keys. The amounts
 * and the total are unchanged.
 */
function householdWorking<W extends FigureWorking | null>(working: W): W {
  if (working === null || working.kind !== "sum") {
    return working;
  }
  if (!working.parts.some((p) => isPersonKey(p.labelKey))) {
    return working;
  }
  const parts = [...working.parts]
    .sort(
      (x, y) =>
        (x.label ?? "").localeCompare(y.label ?? "", "en-GB") ||
        x.amount - y.amount ||
        x.sign.localeCompare(y.sign),
    )
    .map((p, i) => (isPersonKey(p.labelKey) ? { ...p, labelKey: `item-${i + 1}` } : p));
  return { ...working, parts };
}

/** The combined rows as one snapshot: the one place the household's account totals start from. */
function householdSnapshot(
  a: ReadonlyArray<RawAccount>,
  b: ReadonlyArray<RawAccount>,
  links: ReadonlyArray<JointAccountLink> | undefined,
) {
  const { accounts, jointItems } = combineHouseholdAccounts(a, b, links);
  return { snapshot: new PortfolioSnapshot(accounts), jointItems };
}

function householdNetWorth(snapshot: PortfolioSnapshot, basis: NetWorthBasis): NetWorthTotals {
  const netWorth = selectNetWorth(snapshot, basis);
  return {
    ...netWorth,
    workings: {
      netWorth: householdWorking(netWorth.workings.netWorth),
      totalAssets: householdWorking(netWorth.workings.totalAssets),
      totalLiabilities: householdWorking(netWorth.workings.totalLiabilities),
    },
  };
}

/** The household picture: totals of two people's shared rows, each joint item once. */
export function buildHouseholdPicture(
  input: HouseholdPictureInput,
  opts: BuildHouseholdPictureOptions = {},
): HouseholdPicture {
  const { snapshot, jointItems } = householdSnapshot(
    input.a.accounts,
    input.b.accounts,
    input.jointAccounts,
  );
  const debt = selectDebtTotals(snapshot);
  return {
    netWorth: householdNetWorth(snapshot, input.netWorthBasis ?? DEFAULT_NET_WORTH_BASIS),
    debt: { ...debt, consumerDebtWorking: householdWorking(debt.consumerDebtWorking) },
    takeHome: selectHouseholdTakeHome(input.a.profile, input.b.profile, opts),
    jointItems,
  };
}

/** One saved monthly value of a shared account, signed as stored. */
export interface HouseholdHistoryValue {
  year: number;
  month: number;
  value: number;
}

/** A shared account with its saved monthly values. */
export type HouseholdHistoryAccount = RawAccount & {
  history: ReadonlyArray<HouseholdHistoryValue>;
};

export interface HouseholdHistoryInput {
  a: ReadonlyArray<HouseholdHistoryAccount>;
  b: ReadonlyArray<HouseholdHistoryAccount>;
  jointAccounts?: ReadonlyArray<JointAccountLink>;
  netWorthBasis?: NetWorthBasis;
}

/** The household's totals in one month, worked out as `buildHouseholdPicture` works them out. */
export interface HouseholdNetWorthMonth {
  /** "YYYY-MM". */
  month: string;
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  /** No shared account has a saved value this month: every figure is carried forward. */
  allCarried: boolean;
}

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

/** One person's accounts with their saved values by month, and each one's latest value so far. */
interface HistorySide {
  accounts: ReadonlyArray<RawAccount>;
  values: ReadonlyArray<Map<string, number>>;
  latest: Map<number, number>;
}

function historySide(accounts: ReadonlyArray<HouseholdHistoryAccount>): HistorySide {
  const latest = new Map<number, number>();
  accounts.forEach((account, i) => {
    // An account held before it was added counts at its first saved value until that month, as in
    // the owner's own history (`selectNetWorthSeries`).
    const [first] = [...account.history].sort(
      (x, y) => x.year * 12 + x.month - (y.year * 12 + y.month),
    );
    if (account.heldBefore === true && first) {
      latest.set(i, first.value);
    }
  });
  return {
    accounts: accounts.map(({ history: _history, ...account }) => account),
    values: accounts.map((account) => {
      const byMonth = new Map<string, number>();
      for (const entry of account.history) {
        byMonth.set(monthKey(entry.year, entry.month), entry.value);
      }
      return byMonth;
    }),
    latest,
  };
}

/** The side's rows in a month, oldest month first: each at its latest saved value so far. */
function rowsAtMonth(side: HistorySide, month: string) {
  let recorded = false;
  const rows: Array<RawAccount> = [];
  side.accounts.forEach((account, i) => {
    const value = side.values[i]?.get(month);
    if (value !== undefined) {
      side.latest.set(i, value);
      recorded = true;
    }
    const balance = side.latest.get(i);
    if (balance !== undefined) {
      rows.push({ ...account, balance });
    }
  });
  return { rows, recorded };
}

/**
 * The household net worth for every month any shared account has a saved value, oldest first.
 * Each month, each account counts its latest saved value on or before that month in place of its
 * balance. An account with none yet counts at its first one when it was held before it was
 * added, and is left out otherwise. The rows then go through the same snapshot
 * and net worth as `buildHouseholdPicture`, so a liability saved either sign counts as owed, and
 * the basis leaves out what the picture leaves out.
 */
export function selectHouseholdNetWorthSeries(
  input: HouseholdHistoryInput,
): Array<HouseholdNetWorthMonth> {
  const basis = input.netWorthBasis ?? DEFAULT_NET_WORTH_BASIS;
  const aSide = historySide(input.a);
  const bSide = historySide(input.b);
  const months = [
    ...new Set([...aSide.values, ...bSide.values].flatMap((byMonth) => [...byMonth.keys()])),
  ].sort();
  return months.map((month) => {
    const a = rowsAtMonth(aSide, month);
    const b = rowsAtMonth(bSide, month);
    const { snapshot } = householdSnapshot(a.rows, b.rows, input.jointAccounts);
    const totals = selectNetWorth(snapshot, basis);
    return {
      month,
      netWorth: totals.netWorth,
      totalAssets: totals.totalAssets,
      totalLiabilities: totals.totalLiabilities,
      allCarried: !a.recorded && !b.recorded,
    };
  });
}
