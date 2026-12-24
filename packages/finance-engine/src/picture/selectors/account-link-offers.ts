import type { BudgetEntryItem } from "../../ai-context-pack.js";
import { budgetLinesInMonth } from "../../budget-dates.js";
import type { BudgetMonth } from "../../budget-dates.js";
import type { PortfolioSnapshot } from "../../portfolio.js";
import { budgetRowMonthly, DEBT_CATEGORY, SAVINGS_CATEGORY } from "./budget-totals.js";
import { accountFitsBudgetLink, budgetLinkAccountMonthly } from "./linked-budget-rows.js";
import type { BudgetAccountLink } from "./linked-budget-rows.js";

/**
 * A budget row that looks like a copy of one account's monthly amount, so the page offers to link
 * it ("Link this line to Easy access ISA"). Nothing is linked until the person taps: a typed plan
 * figure is theirs (system audit decision 1, no automatic re-linking).
 */
export interface BudgetAccountLinkOffer {
  rowId: string;
  rowName: string;
  rowCategory: string;
  link: BudgetAccountLink;
  accountId: string;
  accountName: string;
  /** The row's monthly figure and the account's monthly amount at share, pounds (they are equal). */
  monthly: number;
}

const pence = (n: number): number => Math.round(n * 100);

/** Lower-case words of letters and digits, so "Car loan (HSBC)" is ["car", "loan", "hsbc"]. */
function words(text: string): Array<string> {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Words a payment row may carry besides the account's name. Anything else is a different thing. */
const PAYMENT_WORDS = new Set([
  "payment",
  "payments",
  "repayment",
  "repayments",
  "minimum",
  "min",
  "monthly",
  "bill",
  "direct",
  "debit",
  "dd",
  "my",
  "the",
  "for",
  "to",
  "into",
  "saving",
  "savings",
]);

/**
 * True when `needle` appears in `haystack` as a run of whole words and every other word is a
 * payment word. So "Car loan payment" names the account "Car loan", and "Car insurance" does not
 * name an account called "Car".
 */
function namesAccount(haystack: ReadonlyArray<string>, needle: ReadonlyArray<string>): boolean {
  if (needle.length === 0 || needle.length > haystack.length) {
    return false;
  }
  for (let start = 0; start + needle.length <= haystack.length; start++) {
    if (!needle.every((word, i) => haystack[start + i] === word)) {
      continue;
    }
    const rest = [...haystack.slice(0, start), ...haystack.slice(start + needle.length)];
    if (rest.every((word) => PAYMENT_WORDS.has(word))) {
      return true;
    }
  }
  return false;
}

/** Words that say a row is a payment on something owed. */
const REPAYING_WORDS = new Set([
  "payment",
  "payments",
  "repayment",
  "repayments",
  "minimum",
  "min",
]);

/** Words in an account's name that already say it is a debt, so the bare name is its payment. */
const DEBT_WORDS = new Set(["card", "cards", "loan", "loans", "finance", "pcp"]);

/**
 * What people call a payment on each kind of debt when they do not name the account, matched to
 * the account's stored type. "Card" and "Loan" alone say too little, so they need a word like
 * "payment" beside them.
 */
const DEBT_KIND_NAMES: ReadonlyArray<{
  type: string;
  names: ReadonlyArray<ReadonlyArray<string>>;
}> = [
  { type: "card", names: [["credit", "card"], ["credit", "cards"], ["store", "card"], ["card"]] },
  {
    type: "loan",
    names: [["car", "loan"], ["personal", "loan"], ["bank", "loan"], ["car", "finance"], ["loan"]],
  },
];

/**
 * A row's words with the "debit" of "direct debit" taken out, or null when they name a different thing: a debit
 * card is not a debt, and a saving is not a repayment.
 */
function repaymentWords(name: string): Array<string> | null {
  const all = words(name);
  const kept = all.filter((word, i) => !(word === "debit" && all[i - 1] === "direct"));
  return kept.some((word) => ["debit", "saving", "savings", "into"].includes(word)) ? null : kept;
}

/** The fields of a budget row that say whether it pays a debt, and how much it is. */
type DebtPaymentRow = Pick<BudgetEntryItem, "name" | "category" | "isIncome" | "linked"> &
  Parameters<typeof budgetRowMonthly>[0];

/**
 * The debts a row may pay: one account's id, several when it fits more than one, or none when the
 * row does not say which.
 */
export interface DebtPaymentMatch {
  accountIds: ReadonlyArray<string>;
}

/**
 * Which debt a budget row pays, or null when it is not a debt payment. Every row in the "debt"
 * category, or linked to a debt, is one. The account already brings its own payment into the
 * commitments, so a payment saved anywhere else must be known too, or it is taken off twice (page
 * review 4.1, 22 Dec 2026). That is a guess from the row's name, and a wrong guess would make money
 * look free to spend, so it is kept narrow. The row must be made only of payment words and
 *
 * - the account's name, with the account's own saved amount to the penny, or a word like
 *   "payment", or an account name that says it is a debt ("Car loan"). So £400 of "Tesco" food is
 *   not the payment on a card called "Tesco"; or
 * - the kind of debt ("Credit card payment"), with the saved amount of a debt of that kind to the
 *   penny. So "Car finance" for a car with no account stays a cost of its own.
 *
 * A row that fits several debts (two cards with one name) gives them all: which one it pays is
 * never guessed.
 */
export function debtPaymentMatcher(
  snapshot: Pick<PortfolioSnapshot, "getResolvedAccounts">,
): (row: DebtPaymentRow) => DebtPaymentMatch | null {
  const debts = snapshot
    .getResolvedAccounts()
    .filter((account) => accountFitsBudgetLink("debt", account.rawType))
    .map((account) => ({
      id: account.id,
      words: words(account.name),
      rawType: account.rawType.toLowerCase(),
      monthly: budgetLinkAccountMonthly(account),
    }));
  return (row) => {
    if (row.isIncome || row.category === SAVINGS_CATEGORY) {
      return null;
    }
    if (row.category === DEBT_CATEGORY || row.linked === "debt") {
      return { accountIds: [] };
    }
    // A line linked to something else (rent, a mortgage payment) reads that fact, not a debt.
    const rowWords = row.linked ? null : repaymentWords(row.name);
    if (!rowWords) {
      return null;
    }
    const repaying = rowWords.some((word) => REPAYING_WORDS.has(word));
    const monthly = pence(budgetRowMonthly(row));
    const sameAmount = (debt: (typeof debts)[number]) =>
      debt.monthly !== null && monthly > 0 && pence(debt.monthly) === monthly;
    const named = debts.filter(
      (debt) =>
        namesAccount(rowWords, debt.words) &&
        (repaying || sameAmount(debt) || debt.words.some((word) => DEBT_WORDS.has(word))),
    );
    const fits =
      named.length > 0
        ? named
        : debts.filter(
            (debt) =>
              sameAmount(debt) &&
              DEBT_KIND_NAMES.some(
                (kind) =>
                  debt.rawType.includes(kind.type) &&
                  kind.names.some(
                    (name) => namesAccount(rowWords, name) && (repaying || name.length > 1),
                  ),
              ),
          );
    return fits.length > 0 ? { accountIds: fits.map((debt) => debt.id) } : null;
  };
}

/** Whether a budget row pays a debt (`debtPaymentMatcher`). */
export function debtPaymentRowTest(
  snapshot: Pick<PortfolioSnapshot, "getResolvedAccounts">,
): (row: DebtPaymentRow) => boolean {
  const match = debtPaymentMatcher(snapshot);
  return (row) => match(row) !== null;
}

/** The words a plain savings row may be made of ("Savings", "My monthly saving"): no other pot. */
const PLAIN_SAVING_WORDS = new Set([
  "savings",
  "saving",
  "monthly",
  "my",
  "the",
  "into",
  "to",
  "for",
]);

interface Candidate {
  id: string;
  name: string;
  words: Array<string>;
  link: BudgetAccountLink;
  monthly: number;
}

/**
 * Rows the Budget page offers to link to an account, one offer per row and per account, in budget
 * order. It only reports offers: it changes no figure. A row is offered when
 *
 * - it is not income and not already linked to anything;
 * - its monthly figure at the person's share equals the account's saved monthly amount at the
 *   person's share to the penny (an account with no saved amount, or £0, is never offered); and
 * - it sits where a linked line of that kind would: a savings account matches a row in the
 *   "savings" category whose name is the account's name or only general words ("Savings",
 *   "Monthly saving"), so a "Holiday fund" row is never offered for an ISA; a debt account
 *   matches a row in the "debt" category. A debt account also matches
 *   a row in another spending category (not savings) whose name is the account's name and nothing
 *   but payment words ("Car loan payment"), the copy safe to spend would otherwise count twice.
 *
 * When two accounts match one row, the one the row names wins; with no single winner the row is
 * not offered. An account already linked to a line, or taken by an earlier row, is not offered
 * again. Linking moves the row into the kind's category, so the figures count it once.
 */
export function findBudgetAccountLinkOffers(
  budget: ReadonlyArray<BudgetEntryItem>,
  snapshot: Pick<PortfolioSnapshot, "getResolvedAccounts">,
  /** Every saved row: a line yet to start, or ended, still holds its account. */
  saved: ReadonlyArray<BudgetEntryItem> = budget,
): Array<BudgetAccountLinkOffer> {
  const linkedAccountIds = new Set(
    saved.flatMap((row) => (typeof row.linkAccountId === "string" ? [row.linkAccountId] : [])),
  );
  const candidates: Array<Candidate> = [];
  for (const account of snapshot.getResolvedAccounts()) {
    if (linkedAccountIds.has(account.id)) {
      continue;
    }
    const link: BudgetAccountLink | null = accountFitsBudgetLink("savings", account.rawType)
      ? "savings"
      : accountFitsBudgetLink("debt", account.rawType)
        ? "debt"
        : null;
    const monthly = budgetLinkAccountMonthly(account);
    if (!link || monthly === null || !(monthly > 0)) {
      continue;
    }
    candidates.push({
      id: account.id,
      name: account.name,
      words: words(account.name),
      link,
      monthly,
    });
  }

  const taken = new Set<string>();
  const offers: Array<BudgetAccountLinkOffer> = [];
  for (const row of budget) {
    if (row.isIncome || row.linked || row.linkKind || row.oneOff) {
      continue;
    }
    const monthly = budgetRowMonthly(row);
    if (!(monthly > 0)) {
      continue;
    }
    const rowWords = words(row.name);
    const matches = candidates.filter((c) => {
      if (taken.has(c.id) || pence(c.monthly) !== pence(monthly)) {
        return false;
      }
      // A savings row must name the account, or be a plain "Savings" or "Monthly saving" row:
      // "Holiday fund" at the ISA's £100 is a different pot, never offered.
      if (c.link === "savings") {
        return (
          row.category === SAVINGS_CATEGORY &&
          (namesAccount(rowWords, c.words) ||
            (rowWords.length > 0 && rowWords.every((word) => PLAIN_SAVING_WORDS.has(word))))
        );
      }
      if (row.category === DEBT_CATEGORY) {
        return true;
      }
      return row.category !== SAVINGS_CATEGORY && namesAccount(rowWords, c.words);
    });
    const named =
      matches.length > 1 ? matches.filter((c) => namesAccount(rowWords, c.words)) : matches;
    const account = named.length === 1 ? named[0] : undefined;
    if (!account) {
      continue;
    }
    taken.add(account.id);
    offers.push({
      rowId: row.id,
      rowName: row.name,
      rowCategory: row.category,
      link: account.link,
      accountId: account.id,
      accountName: account.name,
      monthly: Math.round(monthly * 100) / 100,
    });
  }
  return offers;
}

/**
 * The offers for one month's budget, from every saved row: the one assembly web's picture and the
 * phone's Budget page share. A line with later amounts of its own cannot be linked, so it is not
 * offered.
 */
export function selectBudgetAccountLinkOffers(
  saved: ReadonlyArray<BudgetEntryItem>,
  snapshot: Pick<PortfolioSnapshot, "getResolvedAccounts">,
  month: BudgetMonth,
): Array<BudgetAccountLinkOffer> {
  return findBudgetAccountLinkOffers(
    budgetLinesInMonth(
      saved.filter((row) => !row.amountChanges?.length),
      month,
    ),
    snapshot,
    saved,
  );
}
