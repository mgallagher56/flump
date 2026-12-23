import type { RawAccount } from "./portfolio.js";

/**
 * Closed accounts (owner, 22 Dec 2026): an account the person closed is kept with its recorded
 * months, so past net worth stays as it was. Its balance is £0 from the day it closed, so no total
 * of today is wrong with it in; it is left out of every list and form of today's accounts, and
 * only the pages that look back read it.
 */

export interface ClosableAccount {
  id?: string | null;
  /** The day it was closed, "YYYY-MM-DD"; null or absent while it is open. */
  closedOn?: string | null;
}

export function isClosedAccount(account: ClosableAccount): boolean {
  return typeof account.closedOn === "string" && account.closedOn !== "";
}

/** The month an account was closed, "YYYY-MM", or null while it is open. */
export function closedMonthOf(account: ClosableAccount): string | null {
  return isClosedAccount(account) ? String(account.closedOn).slice(0, 7) : null;
}

/**
 * The accounts split into the open ones, for every page of today's figures, and the closed ones,
 * for the pages that look back. An open mortgage linked to a closed property is given with no
 * link, as when the property was deleted: the saved link stays, for a property opened again.
 */
export function splitClosedAccounts<
  A extends ClosableAccount & { linkedAccountId?: string | null | undefined },
>(accounts: ReadonlyArray<A>): { open: Array<A>; closed: Array<A> } {
  const closed = accounts.filter(isClosedAccount);
  if (closed.length === 0) {
    return { open: [...accounts], closed };
  }
  const closedIds = new Set(closed.map((a) => a.id));
  const open = accounts.flatMap((a) => {
    if (isClosedAccount(a)) {
      return [];
    }
    return a.linkedAccountId && closedIds.has(a.linkedAccountId)
      ? [{ ...a, linkedAccountId: null }]
      : [a];
  });
  return { open, closed };
}

/** Every account, the open ones then the closed: what a page that looks back reads. */
export function withClosedAccounts(rows: {
  accounts?: ReadonlyArray<RawAccount> | null;
  closedAccounts?: ReadonlyArray<RawAccount> | null;
}): Array<RawAccount> {
  return [...(rows.accounts ?? []), ...(rows.closedAccounts ?? [])];
}
