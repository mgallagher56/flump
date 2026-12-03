import { categorizeAccountType, isBuyToLetAccount, pickHomeProperty } from "@flump/finance-engine";

interface AccountLike {
  id?: string | null;
  type?: string | null;
  name?: string | null;
  accountSubtype?: string | null;
  linkedAccountId?: string | null;
}

/**
 * The residential mortgage among a user's accounts: a Mortgage that is not buy to let (by its saved
 * kind first, `isBuyToLetAccount`), preferring the one linked to the home (`pickHomeProperty`).
 * With no link to the home, the first residential mortgage. Null when there is none, so a
 * buy-to-let mortgage's figures are never taken for the home's.
 */
/** A list check that keeps the element type (`Array.isArray` narrows a readonly list to any[]). */
const isList = <T>(value: ReadonlyArray<T> | null | undefined): value is ReadonlyArray<T> =>
  Array.isArray(value);

export function pickResidentialMortgage<T extends AccountLike>(
  accounts: ReadonlyArray<T> | null | undefined,
): T | null {
  if (!isList(accounts)) {
    return null;
  }
  const residential = accounts.filter(
    (a) => categorizeAccountType(a.type) === "mortgages" && !isBuyToLetAccount(a),
  );
  if (residential.length === 0) {
    return null;
  }
  const home = pickHomeProperty(accounts);
  const homeId = home.status === "one" ? home.account.id : null;
  const linked = homeId ? residential.find((a) => a.linkedAccountId === homeId) : undefined;
  return linked ?? residential[0] ?? null;
}
