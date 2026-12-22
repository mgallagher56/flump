import { ACCOUNT } from "@flump/copy/accounts";

/** The pages other than Accounts whose lists open an account's page. */
export type AccountListPage = "savings" | "debt" | "pension";

const WAY_BACK: Record<AccountListPage, { to: string; label: string }> = {
  savings: { to: "/app/savings", label: ACCOUNT.backToSavings },
  debt: { to: "/app/debt", label: ACCOUNT.backToDebts },
  pension: { to: "/app/pension", label: ACCOUNT.backToPension },
};

const isListPage = (value: unknown): value is AccountListPage =>
  typeof value === "string" && Object.hasOwn(WAY_BACK, value);

/** The state a row's link carries, kept by the browser with the page through a reload. */
export const accountLinkState = (from: AccountListPage | undefined) =>
  from === undefined ? undefined : { accountListPage: from };

/** The list an account's page was opened from, read back from its link's state. */
export const accountListPageOf = (state: unknown): AccountListPage | undefined => {
  const from =
    typeof state === "object" && state !== null && "accountListPage" in state
      ? state.accountListPage
      : undefined;
  return isListPage(from) ? from : undefined;
};

/** Where an account's page leads back to: the list it was opened from, else Accounts. */
export const accountWayBack = (state: unknown): { to: string; label: string } => {
  const from = accountListPageOf(state);
  return from ? WAY_BACK[from] : { to: "/app/accounts", label: ACCOUNT.backToAccounts };
};
