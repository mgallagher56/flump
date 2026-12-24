import { calculatedMortgageInterest, calculatedSavingsInterest } from "./calculated-tax-figures.js";
import type { MonthlyBalance } from "./calculated-tax-figures.js";
import { isClosedAccount } from "./closed-accounts.js";
import { isIsaAccount, resolveAccountSharePercent } from "./joint-share.js";
import type { MortgageRatePeriod } from "./mortgage-rate-periods.js";
import { isPersonalPensionRecord, isRecordActiveInTaxYear } from "./tax-calculator.js";
import type { TaxRecordFields, TaxSource } from "./tax-calculator.js";

/**
 * The account fields the Self Assessment pages read: which accounts a record can be linked to,
 * the share of each rental property (owner decision 6) and the "Calculated" interest figures
 * (owner decision 5). Loader accounts carry their monthly history in `details`.
 */
export interface TaxAccount {
  id?: string | null;
  name?: string | null;
  type?: string | null;
  accountSubtype?: string | null;
  ownership?: string | null;
  sharePercent?: number | string | null;
  /** A child's money, whose interest is not offered as the person's own. */
  childMoney?: boolean | null;
  linkedAccountId?: string | null;
  interestRate?: number | string | null;
  balance?: number | string | null;
  currency?: string | null;
  details?: ReadonlyArray<MonthlyBalance> | null;
  /** Mortgage accounts: the rates it charged between dates (owner, 20 Dec 2026). */
  ratePeriods?: ReadonlyArray<MortgageRatePeriod> | null;
  /** The account's saved version, sent with a change so a newer one is never overwritten. */
  updatedAt?: string | null;
  /** The day it was closed; null while it is open. */
  closedOn?: string | null;
}

type WithId = TaxAccount & { id: string };

const hasId = (a: TaxAccount): a is WithId => typeof a.id === "string" && a.id !== "";

const isRentalProperty = (a: TaxAccount) => a.type === "Property" && a.accountSubtype === "rental";

/**
 * The accounts a record from this source can be linked to: rent and its costs to a rental
 * Property or a Mortgage, savings income to a Saving or Investment account, and a payment into
 * the person's own pension to a Pension account. Self-employed and PAYE records are never linked.
 */
export function linkableAccountsFor(
  source: TaxSource,
  accounts: ReadonlyArray<TaxAccount>,
  category = "",
): Array<WithId> {
  const withIds = accounts.filter(hasId);
  if (isPersonalPensionRecord({ source, category })) {
    return withIds.filter((a) => a.type === "Pension");
  }
  if (source === "rental") {
    return withIds.filter((a) => isRentalProperty(a) || a.type === "Mortgage");
  }
  if (source === "savings") {
    return withIds.filter((a) => a.type === "Saving" || a.type === "Investment");
  }
  return [];
}

/** True when the account is one a record from this source can be linked to. */
export function linkFits(
  source: TaxSource,
  accountId: string | null | undefined,
  accounts: ReadonlyArray<TaxAccount>,
  category?: string,
): boolean {
  if (!accountId) {
    return false;
  }
  return linkableAccountsFor(source, accounts, category).some((a) => a.id === accountId);
}

/**
 * A buy-to-let mortgage, by the engine's rule for the rental share (`rentalSharesFromAccounts`):
 * the `btl_mortgage` subtype, or a Mortgage linked to a rental Property.
 */
function isBtlMortgage(account: TaxAccount, rentalIds: ReadonlySet<string>): boolean {
  if (account.type !== "Mortgage") {
    return false;
  }
  if (account.accountSubtype === "btl_mortgage") {
    return true;
  }
  return !!account.linkedAccountId && rentalIds.has(account.linkedAccountId);
}

export interface CalculatedInterestOffer {
  kind: "mortgage_interest" | "savings_interest";
  accountId: string;
  accountName: string;
  ratePct: number;
  /** Pounds, to the penny. Mortgage: the whole loan's interest. Savings: the person's share. */
  amount: number;
  /** The person's share of the account, 0 to 100. */
  sharePercent: number;
  /** Mortgage only: the rate periods saved on the account, earliest first (empty when none). */
  ratePeriods: ReadonlyArray<MortgageRatePeriod>;
  /** Mortgage only: true when a saved rate period covers a counted day of this tax year. */
  usesRatePeriods: boolean;
  /** True when a counted day took the account's own rate (no period covered it). */
  usesAccountRate: boolean;
  /** The account's own rate, or null when it has none (a mortgage covered by its periods). */
  accountRatePct: number | null;
  /** The account's saved version, for a change to its rate periods. */
  accountVersion: string | null;
  /** The mortgage was closed since: it takes no changes, so no rate dates. */
  closed?: boolean;
}

/** A buy-to-let mortgage whose rate dates can be set: what the rate dates dialog needs. */
export interface RateDatesTarget {
  accountId: string;
  accountName: string;
  /** The mortgage's own rate, used on days no period covers; null when it has none. */
  accountRatePct: number | null;
  ratePeriods: ReadonlyArray<MortgageRatePeriod>;
  accountVersion: string | null;
}

/**
 * A buy-to-let mortgage with no estimate card this year, so its rate dates stay reachable:
 * `recorded` when an interest record is already linked to it in the year, `noEstimate` when its
 * interest cannot be worked out (no balance, or a day with no rate at all).
 */
export interface RateDatesOnly extends RateDatesTarget {
  reason: "recorded" | "noEstimate";
}

/** What the rate dates dialog starts from for a mortgage as it is saved now. */
export const rateDatesTargetFor = (account: TaxAccount & { id: string }): RateDatesTarget => ({
  accountId: account.id,
  accountName: mortgageName(account),
  accountRatePct: ownRate(account),
  ratePeriods: account.ratePeriods ?? [],
  accountVersion: account.updatedAt ?? null,
});

/** The account's own rate as a number, or null when none is saved. */
const ownRate = (account: TaxAccount): number | null => {
  const raw = account.interestRate;
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  const rate = Number(raw);
  return Number.isFinite(rate) ? rate : null;
};

const mortgageName = (account: TaxAccount) => account.name?.trim() || "Buy-to-let mortgage";

const hasLinkedRecord = (
  records: ReadonlyArray<TaxRecordFields>,
  accountId: string,
  category: string,
  taxYear: string,
) =>
  records.some(
    (r) =>
      r.accountId === accountId && r.category === category && isRecordActiveInTaxYear(r, taxYear),
  );

/**
 * The "Calculated" figures to offer for the tax year (owner decision 5): interest on each
 * buy-to-let mortgage, and taxable interest on each savings account that is not an ISA or a child's money,
 * worked out by the engine from the account's monthly balances and rate. An account already given a
 * record of that kind linked to it in the year, or whose figure cannot be worked out, is left out.
 */
export function calculatedInterestOffers({
  accounts,
  records,
  taxYear,
}: {
  accounts: ReadonlyArray<TaxAccount>;
  records: ReadonlyArray<TaxRecordFields>;
  taxYear: string;
}): Array<CalculatedInterestOffer> {
  const withIds = accounts.filter(hasId);
  const rentalIds = new Set(withIds.filter(isRentalProperty).map((a) => a.id));
  const offers: Array<CalculatedInterestOffer> = [];

  for (const account of withIds) {
    const balances = account.details ?? [];
    const ratePct = Number(account.interestRate);
    if (isBtlMortgage(account, rentalIds)) {
      if (hasLinkedRecord(records, account.id, "mortgage_interest", taxYear)) {
        continue;
      }
      const ratePeriods = account.ratePeriods ?? [];
      const figure = calculatedMortgageInterest({
        taxYear,
        ratePct: account.interestRate,
        balances,
        ratePeriods,
      });
      if (figure && figure.amount > 0) {
        offers.push({
          kind: "mortgage_interest",
          accountId: account.id,
          accountName: mortgageName(account),
          ratePct,
          amount: figure.amount,
          sharePercent: 100,
          ratePeriods,
          usesRatePeriods: figure.usesRatePeriods,
          usesAccountRate: figure.usesAccountRate,
          accountRatePct: ownRate(account),
          accountVersion: account.updatedAt ?? null,
          closed: isClosedAccount(account) || undefined,
        });
      }
    } else if (account.type === "Saving" && account.childMoney !== true && !isIsaAccount(account)) {
      if (hasLinkedRecord(records, account.id, "savings_interest", taxYear)) {
        continue;
      }
      const sharePercent = resolveAccountSharePercent(account);
      const figure = calculatedSavingsInterest({
        taxYear,
        aerPct: account.interestRate,
        balances,
        sharePercent,
      });
      if (figure && figure.amount > 0) {
        offers.push({
          kind: "savings_interest",
          accountId: account.id,
          accountName: account.name?.trim() || "Savings account",
          ratePct,
          amount: figure.amount,
          sharePercent,
          ratePeriods: [],
          usesRatePeriods: false,
          usesAccountRate: true,
          accountRatePct: ownRate(account),
          accountVersion: account.updatedAt ?? null,
        });
      }
    }
  }
  return offers;
}

/**
 * The buy-to-let mortgages with no estimate card this year (owner, 20 Dec 2026: rate start and
 * end dates), so their rate dates can still be set or changed: one with an interest record
 * already linked in the year, and one whose interest cannot be worked out yet. A mortgage with an
 * estimate card is left out, as its card has the button, and so is a closed one, which takes no
 * changes.
 */
export function rateDatesOnlyMortgages({
  accounts,
  records,
  taxYear,
}: {
  accounts: ReadonlyArray<TaxAccount>;
  records: ReadonlyArray<TaxRecordFields>;
  taxYear: string;
}): Array<RateDatesOnly> {
  const withIds = accounts.filter(hasId);
  const rentalIds = new Set(withIds.filter(isRentalProperty).map((a) => a.id));
  const offered = new Set(
    calculatedInterestOffers({ accounts, records, taxYear }).map((o) => o.accountId),
  );
  return withIds
    .filter((a) => isBtlMortgage(a, rentalIds) && !offered.has(a.id) && !isClosedAccount(a))
    .map((account) => ({
      ...rateDatesTargetFor(account),
      reason: hasLinkedRecord(records, account.id, "mortgage_interest", taxYear)
        ? ("recorded" as const)
        : ("noEstimate" as const),
    }));
}
