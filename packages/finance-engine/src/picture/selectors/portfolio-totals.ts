import type { FigureWorking, FigureWorkingPart } from "../../figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "../../figure-workings-switch.js";
import {
  countsTowardNetWorth,
  joinNetWorthLeftOut,
  resolveNetWorthScope,
} from "../../net-worth-basis.js";
import type { NetWorthBasis, NetWorthLeftOut } from "../../net-worth-basis.js";
import type { PortfolioSnapshot } from "../../portfolio.js";

export interface NetWorthWorkings {
  netWorth: FigureWorking;
  totalAssets: FigureWorking;
  totalLiabilities: FigureWorking;
}

const OMITTED_NET_WORTH_WORKINGS: NetWorthWorkings = {
  netWorth: OMITTED_FIGURE_WORKING,
  totalAssets: OMITTED_FIGURE_WORKING,
  totalLiabilities: OMITTED_FIGURE_WORKING,
};

export interface NetWorthTotals {
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  liquidCash: number;
  investments: number;
  pensions: number;
  /** Property account rows (the onboarding home estimate is one of them). */
  property: number;
  /**
   * Of `property`, the account rows labelled HOME_ESTIMATE_LABEL that onboarding seeds from the
   * user's own home estimate (D3), so pages can label it. Already inside `property`,
   * `totalAssets` and `netWorth`; never added on top. 0 when there is none.
   */
  homeEstimate: number;
  /**
   * Income-contingent, so never in debt payoff (decision D-5-B). Inside net worth and
   * `totalLiabilities` only when the basis counts student loans.
   */
  studentLoans: number;
  /** The basis these figures were computed under. */
  basis: NetWorthBasis;
  /** What the figure leaves out, in display order (see NetWorthLeftOut). */
  leftOut: Array<NetWorthLeftOut>;
  /** Explained-figure workings built from the same snapshot calculation. */
  workings: NetWorthWorkings;
}

export interface DebtTotals {
  /** Cards, loans and overdrawn current accounts: the payoff set. */
  consumerDebt: number;
  mortgage: number;
  studentLoans: number;
  debtCount: number;
  monthlyMinimums: number;
  minimumsEstimated: boolean;
  consumerDebtWorking: FigureWorking | null;
}

/**
 * The name onboarding gives the Property account it seeds from the user's home estimate, and the
 * label pages show beside it (owner decision D3, option a). That account is the single source of
 * the home's value: the profile never carries one into net worth.
 */
export const HOME_ESTIMATE_LABEL = "Home (your estimate)";

/** Property account rows that carry the onboarding home estimate. */
export function selectHomeEstimate(snapshot: PortfolioSnapshot): number {
  return snapshot
    .getAccountsByCategory("property")
    .filter((a) => a.name === HOME_ESTIMATE_LABEL)
    .reduce((sum, a) => sum + a.nominalBalance, 0);
}

/** The scope of a snapshot's own accounts under the basis. */
export function resolveSnapshotNetWorthScope(snapshot: PortfolioSnapshot, basis: NetWorthBasis) {
  return resolveNetWorthScope(
    snapshot
      .getResolvedAccounts()
      .map((a) => ({ id: a.id, name: a.name, type: a.rawType, balance: a.nominalBalance })),
    basis,
  );
}

function leftOutAccountNote(leftOut: ReadonlyArray<NetWorthLeftOut>): string | null {
  const joined = joinNetWorthLeftOut(leftOut);
  return joined ? `Accounts you have chosen not to count (${joined}) are left out.` : null;
}

/**
 * Net worth and its parts under the user's basis, from account rows only. Never unknown: no
 * accounts is a real £0. The category parts (`property`, `studentLoans` and so on) are always the
 * full saved amounts, whatever the basis.
 */
export function selectNetWorth(snapshot: PortfolioSnapshot, basis: NetWorthBasis): NetWorthTotals {
  const scope = resolveSnapshotNetWorthScope(snapshot, basis);
  const netWorth = snapshot.getTotalNetWorth(basis);
  const totalAssets = snapshot.getTotalAssets(basis);
  const totalLiabilities = snapshot.getTotalLiabilities(basis);

  return {
    netWorth,
    totalAssets,
    totalLiabilities,
    liquidCash: snapshot.getTotalLiquidCash(),
    investments: snapshot.getTotalInvestments(),
    pensions: snapshot.getTotalPensions(),
    property: snapshot.getTotalProperty(),
    homeEstimate: selectHomeEstimate(snapshot),
    studentLoans: snapshot.getTotalStudentLoans(),
    basis: scope.basis,
    leftOut: scope.leftOut,
    workings: FIGURE_WORKINGS_BUILT
      ? netWorthWorkings(snapshot, basis, scope, { netWorth, totalAssets, totalLiabilities })
      : OMITTED_NET_WORTH_WORKINGS,
  };
}

/**
 * What a consumer debt total leaves out. Outside the UK student loans are not an account type, so
 * they are named only while one saved before a move is still there.
 */
export const consumerDebtLeavesOut = (snapshot: PortfolioSnapshot, ukRules: boolean): string =>
  ukRules || snapshot.getTotalStudentLoans() > 0
    ? "Student loans and mortgages are left out."
    : "Mortgages are left out.";

/** Working for Home and Debt "What you owe" (consumer debt plus overdrawn current accounts). */
export function buildConsumerDebtWorking(
  snapshot: PortfolioSnapshot,
  { ukRules = true }: { ukRules?: boolean } = {},
): FigureWorking | null {
  const resolved = snapshot.getResolvedAccounts();
  const entries = resolved
    .map((a) => {
      if (a.category === "debt" && a.nominalBalance > 0) {
        return { account: a, amount: a.nominalBalance, label: a.name };
      }
      if (a.category === "cash" && a.overdrawnAmount > 0) {
        return { account: a, amount: a.overdrawnAmount, label: `${a.name} (overdrawn)` };
      }
      return null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  const total = snapshot.getTotalConsumerDebt();
  if (total <= 0 || entries.length === 0) {
    return null;
  }
  const hasJoint = entries.some((entry) => entry.account.sharePercent < 100);
  return {
    kind: "sum",
    figureLabel: "what you owe",
    parts: entries.map((entry) => ({
      labelKey: entry.account.id,
      label: entry.label,
      sign: "+",
      amount: entry.amount,
    })),
    total,
    resultLabel: "you owe in total",
    notes: [
      consumerDebtLeavesOut(snapshot, ukRules),
      ...(hasJoint ? ["Joint accounts count your share only."] : []),
    ],
  };
}

/**
 * What the person owes on cards, loans and overdrawn Current accounts, or null
 * when that is £0 or less. Home's "What you owe" reads it, with or without a debt account (ruled
 * by `fable-decider`, 27 November 2026: an overdrawn current account alone is owed). A savings,
 * investment, pension or property balance below zero is not counted: it is a balance to check,
 * not borrowing (`getTotalConsumerDebt`). The Debt page's summary keeps its own rule that no debt
 * account means no summary (`selectDebtSummary`).
 */
export function selectConsumerDebtTotal(snapshot: PortfolioSnapshot): number | null {
  const totalDebt = snapshot.getTotalConsumerDebt();
  return totalDebt <= 0 ? null : totalDebt;
}

/** Debt totals. Consumer debt is the one "total debt" figure every page shows. */
export function selectDebtTotals(
  snapshot: PortfolioSnapshot,
  { ukRules = true }: { ukRules?: boolean } = {},
): DebtTotals {
  const debts = snapshot.toDebtItems();
  return {
    consumerDebt: snapshot.getTotalConsumerDebt(),
    mortgage: snapshot.getTotalMortgageBalance(),
    studentLoans: snapshot.getTotalStudentLoans(),
    debtCount: debts.length,
    monthlyMinimums: Math.round(debts.reduce((s, d) => s + (d.minimumPayment ?? 0), 0) * 100) / 100,
    minimumsEstimated: debts.some((d) => d.minimumPaymentEstimated === true),
    consumerDebtWorking: FIGURE_WORKINGS_BUILT
      ? buildConsumerDebtWorking(snapshot, { ukRules })
      : null,
  };
}

/** The three net worth workings, from the totals `selectNetWorth` has worked out. */
function netWorthWorkings(
  snapshot: PortfolioSnapshot,
  basis: NetWorthBasis,
  scope: ReturnType<typeof resolveSnapshotNetWorthScope>,
  {
    netWorth,
    totalAssets,
    totalLiabilities,
  }: Pick<NetWorthTotals, "netWorth" | "totalAssets" | "totalLiabilities">,
): NetWorthWorkings {
  const resolved = snapshot.getResolvedAccounts();

  const leftOutNote = leftOutAccountNote(scope.leftOut);
  const ownAccounts = resolved.filter(
    (a) => a.isAsset && countsTowardNetWorth(a.category, basis) && a.nominalBalance > 0,
  );
  const ownParts: Array<FigureWorkingPart> = ownAccounts.map((a) => ({
    labelKey: a.id,
    label: a.name,
    sign: "+",
    amount: a.nominalBalance,
  }));
  const ownHasJoint = ownAccounts.some((a) => a.sharePercent < 100);

  const oweEntries = resolved
    .filter((a) => countsTowardNetWorth(a.category, basis))
    .map((a) => {
      const amount =
        a.isLiability || a.category === "studentLoans" ? a.nominalBalance : a.overdrawnAmount;
      const label =
        !a.isLiability && a.category !== "studentLoans" && a.overdrawnAmount > 0
          ? `${a.name} (overdrawn)`
          : a.name;
      return { account: a, amount, label };
    })
    .filter((entry) => entry.amount !== 0);
  const oweParts: Array<FigureWorkingPart> = oweEntries.map((entry) => ({
    labelKey: entry.account.id,
    label: entry.label,
    sign: "+",
    amount: entry.amount,
  }));
  const oweHasJoint = oweEntries.some((entry) => entry.account.sharePercent < 100);

  return {
    netWorth: {
      kind: "sum",
      figureLabel: "net worth",
      parts: [
        { labelKey: "own", label: "what you own", sign: "+", amount: totalAssets },
        { labelKey: "owe", label: "what you owe", sign: "-", amount: totalLiabilities },
      ],
      total: netWorth,
      notes: leftOutNote ? [leftOutNote] : undefined,
    },
    totalAssets: {
      kind: "sum",
      figureLabel: "total you own",
      parts: ownParts,
      total: totalAssets,
      resultLabel: "you own in total",
      notes: ownHasJoint ? ["Joint accounts count your share only."] : undefined,
    },
    totalLiabilities: {
      kind: "sum",
      figureLabel: "total you owe",
      parts: oweParts,
      total: totalLiabilities,
      resultLabel: "you owe in total",
      notes: [
        ...(leftOutNote ? [leftOutNote] : []),
        ...(oweHasJoint ? ["Joint accounts count your share only."] : []),
      ],
    },
  };
}
