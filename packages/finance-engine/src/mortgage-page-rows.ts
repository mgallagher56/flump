/**
 * The Mortgage page read from the saved rows. In its own file, apart from `mortgage-page.ts`, so the
 * pages that use only that file's wording and figures (Accounts) do not load this on first view.
 */
import {
  firstResidentialFigures,
  mortgageAccountFigures,
  mortgageKinds,
  selectMortgagePage,
} from "./mortgage-page.js";
import type { MortgageCategory, MortgagePage } from "./mortgage-page.js";
import { selectFixedRateEnds } from "./picture/selectors/housing-cost.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";

/** The saved rows the mobile app reads, as the API returns them. */
export interface MortgagePageRows {
  accounts?: ReadonlyArray<RawAccount> | null;
  details?: ReadonlyArray<RawAccountDetail> | null;
  profile?: {
    hasMortgage?: boolean | null;
    housingStatus?: string | null;
    mortgageBalance?: number | null;
    updatedAt?: string | null;
  } | null;
  /** The day fix-end dates are measured from. */
  today: Date;
  /** The tab and mortgage the person picked on the page, or null for the opening view. */
  choice?: MortgageChoice | null;
  /** The last save made on the page, and the mortgage it was for. */
  lastSave?: { accountId: string | null; at: string } | null;
}

/** What the person picked on the page. Held by the page, never stored. */
export interface MortgageChoice {
  category: MortgageCategory;
  accountId: string | null;
}

/** The Mortgage page from the saved rows: the mortgage shown and its figures. */
export interface MortgagePageFromRows extends MortgagePage {
  category: MortgageCategory;
  selectedAccountId: string | null;
  loanAmount: number;
  interestRate: number;
  remainingTerm: number;
}

/**
 * The mortgage to show, read from the rows each time, so a choice never outlives its mortgage: one
 * deleted, closed or changed to the other kind gives way to the first of the shown kind. Only one
 * kind on record is always the one shown.
 */
function shownMortgage(rows: MortgagePageRows): MortgageChoice {
  const accounts = rows.accounts ?? [];
  const kinds = mortgageKinds(accounts, rows.profile);
  const only: MortgageCategory = kinds.hasResidential || !kinds.hasBtl ? "residential" : "btl";
  const onlyBtlAccounts =
    kinds.mortgageAccounts.length === 0 && kinds.btlMortgageAccounts.length > 0;
  const opening: MortgageCategory = onlyBtlAccounts ? "btl" : only;
  const category =
    rows.choice && kinds.hasResidential && kinds.hasBtl ? rows.choice.category : opening;
  const ofKind = category === "btl" ? kinds.btlMortgageAccounts : kinds.mortgageAccounts;
  const withId = ofKind.filter((row) => !!row.id);
  const row = withId.find((r) => r.id === rows.choice?.accountId) ?? withId[0];
  return { category, accountId: row?.id ?? null };
}

/**
 * The one call the Mortgage page makes, on web and on the phone. Every figure is read from the
 * rows, so what was removed or changed elsewhere shows as soon as the rows are read again. An
 * unsaved figure is 0; only the first residential mortgage's balance falls back to the profile's.
 */
export function selectMortgagePageFromRows(rows: MortgagePageRows): MortgagePageFromRows {
  const accounts = [...(rows.accounts ?? [])];
  const details = [...(rows.details ?? [])];
  const profile = rows.profile ?? {};
  const { category, accountId } = shownMortgage(rows);
  const first = firstResidentialFigures(accounts, details, profile.mortgageBalance ?? 0);
  const figures = accountId
    ? mortgageAccountFigures(accounts, details, accountId)
    : { balance: 0, rate: 0, term: 0 };
  const shown = {
    category,
    selectedAccountId: accountId,
    loanAmount:
      category === "residential" && accountId === first.accountId
        ? first.loanAmount
        : figures.balance,
    interestRate: figures.rate,
    remainingTerm: figures.term,
  };
  return {
    ...selectMortgagePage({
      accounts,
      details,
      profile,
      fixedRateEnds: selectFixedRateEnds(accounts, rows.today),
      savedAt: rows.lastSave?.accountId === accountId ? rows.lastSave.at : null,
      ...shown,
    }),
    ...shown,
  };
}
