/**
 * Home equity: what a home is worth less what is still owed on its mortgage. The user types their
 * own estimate of the home's value and the mortgage balance; this works out the rest, so the web
 * holds no formula of its own.
 */
import { categorizeAccountType } from "./account-category.js";
import { isBuyToLetAccount } from "./buy-to-let.js";

export interface HomeEquityInput {
  /** The user's own estimate of what the whole home is worth. */
  homeValue: number | null | undefined;
  /** The user's share of the home, 1 to 100. `null` or missing means held solely (100). */
  homeSharePercent?: number | null;
  /** What is still owed on the whole mortgage, as a positive amount. Missing means no mortgage (0). */
  mortgageBalance?: number | null;
  /** The user's share of the mortgage, 1 to 100. `null` or missing means held solely (100). */
  mortgageSharePercent?: number | null;
}

export interface HomeEquity {
  /** The whole home's value less the whole amount owed. Negative when more is owed than it is worth. */
  whole: number;
  /**
   * The user's share of the home's value less the user's share of the mortgage, each at its own
   * share, the same way net worth counts them. Equals `whole` when both are held solely.
   */
  yours: number;
}

const toPennies = (value: number): number => Math.round(value * 100) / 100;

const toShare = (raw: number | null | undefined): number =>
  typeof raw === "number" && Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 100;

/**
 * Equity in a home, or `null` when no value above 0 is known (never a made-up 0). Negative equity
 * is returned as a negative number, not hidden or floored.
 */
export function estimateHomeEquity(input: HomeEquityInput): HomeEquity | null {
  const { homeValue } = input;
  if (typeof homeValue !== "number" || !Number.isFinite(homeValue) || !(homeValue > 0)) {
    return null;
  }
  const owedRaw = input.mortgageBalance;
  const owed =
    typeof owedRaw === "number" && Number.isFinite(owedRaw) ? Math.max(0, Math.abs(owedRaw)) : 0;
  const homeShare = toShare(input.homeSharePercent);
  const mortgageShare = toShare(input.mortgageSharePercent);
  return {
    whole: toPennies(homeValue - owed),
    yours: toPennies((homeValue * homeShare) / 100 - (owed * mortgageShare) / 100),
  };
}

/** A home at the user's share, split into what is owed on it and what is theirs. */
export interface HomeEquityParts {
  home: number;
  owed: number;
  equity: number;
  /** The owed part of the home, 0 to 1. */
  owedFraction: number;
}

/** Null unless something is owed and the home covers it: a bar can show nothing else. */
export function homeEquityParts(input: HomeEquityInput): HomeEquityParts | null {
  const equity = estimateHomeEquity(input)?.yours ?? -1;
  if (equity < 0) {
    return null;
  }
  const home = toPennies(((input.homeValue ?? 0) * toShare(input.homeSharePercent)) / 100);
  const owed = toPennies(home - equity);
  if (owed <= 0) {
    return null;
  }
  return { home, owed, equity, owedFraction: owed / home };
}

/**
 * True when an account is a residential home: a Property account that is not buy to let
 * (`isBuyToLetAccount`, the same rule loan to value uses). One check for every place that asks
 * "is there a home on Accounts already?", so the add-a-mortgage dialog and its action agree.
 */
export function isResidentialHomeAccount(account: {
  type?: string | null;
  name?: string | null;
  accountSubtype?: string | null;
}): boolean {
  return categorizeAccountType(account.type) === "property" && !isBuyToLetAccount(account);
}

/** Which account is the home: none, exactly one, or more than one that could each be it. */
export type HomeProperty<T> =
  | { status: "none" }
  | { status: "one"; account: T }
  | { status: "ambiguous"; accounts: Array<T> };

/**
 * Picks the home from a user's accounts. A property saved as the home (`account_subtype` `home`)
 * decides it: exactly one such property is the home, and two are ambiguous. Only when no property
 * is saved as the home does the older rule apply, for rows with no kind saved: the Property
 * accounts that are not buy to let by name (`isResidentialHomeAccount`). A rental is never the
 * home. When more than one could be it, the one a residential mortgage is linked to is the home:
 * that is the person's own answer to "which property?" (page review 4.3), so pass the mortgage rows
 * too. While another residential mortgage has no link the answer is only half given, because that
 * one may be on the other property, so it stays ambiguous. Callers leave home figures (loan to
 * value, home equity, the mortgage page's home value) out when the answer is ambiguous.
 *
 * With `forMortgageId` the question is which property that mortgage is on, so only its own link is
 * read: another mortgage's link never picks between two homes. The only home is taken for a
 * mortgage linked to a rental (the link is wrong, as a rental is never the home), unless another
 * mortgage is linked to that home: then it is that one's, and the answer is ambiguous.
 */
export function pickHomeProperty<
  T extends {
    id?: string | null;
    type?: string | null;
    name?: string | null;
    accountSubtype?: string | null;
    linkedAccountId?: string | null;
  },
>(accounts: ReadonlyArray<T>, options: { forMortgageId?: string | null } = {}): HomeProperty<T> {
  const saved = accounts.filter(
    (a) => categorizeAccountType(a.type) === "property" && a.accountSubtype === "home",
  );
  const homes = saved.length > 0 ? saved : accounts.filter(isResidentialHomeAccount);
  if (homes.length === 0) {
    return { status: "none" };
  }
  const residential = accounts.filter(
    (a) => categorizeAccountType(a.type) === "mortgages" && !isBuyToLetAccount(a),
  );
  const own = options.forMortgageId
    ? residential.find((a) => a.id === options.forMortgageId)
    : undefined;
  if (homes.length === 1) {
    const [home] = homes as [T];
    const onAnother = accounts.some(
      (a) =>
        a !== home &&
        !!a.id &&
        a.id === own?.linkedAccountId &&
        categorizeAccountType(a.type) === "property",
    );
    const taken = residential.some((a) => a !== own && !!home.id && a.linkedAccountId === home.id);
    return onAnother && taken
      ? { status: "ambiguous", accounts: homes }
      : { status: "one", account: home };
  }
  const mortgages = options.forMortgageId ? residential.filter((a) => a === own) : residential;
  const [mortgaged, another] = homes.filter((home) =>
    mortgages.some((mortgage) => !!home.id && mortgage.linkedAccountId === home.id),
  );
  if (mortgaged && !another && mortgages.every((mortgage) => !!mortgage.linkedAccountId)) {
    return { status: "one", account: mortgaged };
  }
  return { status: "ambiguous", accounts: homes };
}
