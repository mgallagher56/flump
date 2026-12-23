/**
 * An account's saved details on its own page, web's `AccountFacts` and the phone's account screen.
 * Its own file because only that page shows them: `accounts.ts` is loaded with the accounts list,
 * which is close to its weight limit.
 */
import { accountFieldSet } from "@flump/finance-engine/account-form";
import { resolveAccountSharePercent } from "@flump/finance-engine/accounts";
import { formatCurrency } from "@flump/format";
import { ACCOUNT, typeLabel } from "./accounts.js";

/** What an account's page reads its details from. */
export interface AccountFactsInput {
  type?: string | null;
  name?: string | null;
  accountSubtype?: string | null;
  interestRate?: number | string | null;
  monthlyContribution?: number | string | null;
  creditLimit?: number | string | null;
  ownership?: string | null;
  sharePercent?: number | null;
  /** Pensions: false for a past pot, which takes no monthly amount. */
  isCurrent?: boolean | null;
}

export interface AccountFact {
  id: "type" | "rate" | "monthly" | "overdraft" | "share";
  label: string;
  value: string;
}

/** The form's label as a detail's name: "Interest rate (APR) (optional)" is "Interest rate (APR)". */
const factLabel = (label: string) => label.replaceAll(/ \((optional|%)\)/g, "");

const savedNumber = (value: number | string | null | undefined): number | null =>
  value === null || value === undefined || value === "" || !Number.isFinite(Number(value))
    ? null
    : Number(value);

/** A saved amount as it was typed: whole pounds, or with its pence when it has any. */
const savedAmount = (value: number) =>
  formatCurrency(value, undefined, { fractionDigits: Number.isInteger(value) ? 0 : 2 });

const percent = (value: number) =>
  `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value)}%`;

/**
 * An account's saved details, named as its form names them: the type always, then the rate and the
 * monthly amount where the type has them ("Not set" when nothing is saved), and your share of a
 * joint account. A joint account's monthly amount is saved whole, so it says so. A current account
 * has neither: its overdraft shows once a limit or a rate is saved.
 */
export function accountFacts(account: AccountFactsInput): Array<AccountFact> {
  const fields = accountFieldSet(account);
  const rate = savedNumber(account.interestRate);
  const monthly = savedNumber(account.monthlyContribution);
  const limit = savedNumber(account.creditLimit);
  const joint = account.ownership === "joint";
  const type = account.type ?? "";
  const facts: Array<AccountFact> = [
    {
      id: "type",
      label: "Type",
      value: typeLabel({ type, accountSubtype: account.accountSubtype }) || ACCOUNT.titleFallback,
    },
  ];
  if (fields.interestRate) {
    facts.push({
      id: "rate",
      label: factLabel(fields.interestRate.label),
      value: rate === null ? ACCOUNT.notSet : percent(rate),
    });
  }
  if (fields.monthlyContribution && !(fields.potStatus && account.isCurrent === false)) {
    facts.push({
      id: "monthly",
      label: factLabel(fields.monthlyContribution.label),
      value:
        monthly === null
          ? ACCOUNT.notSet
          : `${savedAmount(monthly)}${joint ? " (whole amount)" : ""}`,
    });
  }
  if (fields.overdraft && (limit !== null || rate !== null)) {
    facts.push({
      id: "overdraft",
      label: "Overdraft",
      value: [
        limit === null ? null : savedAmount(limit),
        rate === null ? null : `${percent(rate)} interest`,
      ]
        .filter(Boolean)
        .join(", "),
    });
  }
  if (joint) {
    // With no share saved this is the half every total counts.
    facts.push({
      id: "share",
      label: "Your share",
      value: percent(resolveAccountSharePercent(account)),
    });
  }
  return facts;
}
