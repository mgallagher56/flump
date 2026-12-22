/** The account categories every total is grouped by. */
export type AccountCategory =
  | "cash"
  | "savings"
  | "investments"
  | "pensions"
  | "debt"
  | "mortgages"
  | "property"
  | "studentLoans"
  | "childSavings"
  | "other";

export function categorizeAccountType(rawType?: string | null): AccountCategory {
  if (!rawType) {
    return "other";
  }
  const t = rawType.trim().toLowerCase();

  if (t === "current" || t === "checking") {
    return "cash";
  }
  if (t === "saving" || t === "savings") {
    return "savings";
  }
  if (t === "investment" || t === "investments" || t === "isa" || t === "gia") {
    return "investments";
  }
  if (t === "pension" || t === "pensions" || t === "sipp") {
    return "pensions";
  }
  if (t === "credit card" || t === "credit_card" || t === "loan") {
    return "debt";
  }
  // "Owed" is money someone owes the user (an IOU): an asset, not cash in hand and never a debt
  // to pay off. Web and mobile have always treated it so; the engine had it as debt (E23).
  if (t === "owed") {
    return "other";
  }
  if (t === "property") {
    return "property";
  }
  if (t === "student loan" || t === "student_loan") {
    return "studentLoans";
  }
  if (t === "mortgage" || t === "mortgages") {
    return "mortgages";
  }

  return "other";
}

/** What says whose money an account is: any row that may be a child's carries both fields. */
export interface AccountCategoryInput {
  type?: string | null;
  /** The person marked the account "This is a child's money". */
  childMoney?: boolean | null;
}

/**
 * The one rule for whose money an account is. A savings or investment account marked as a child's
 * money is `childSavings`, which no total of the person's own reads: not net worth or its history,
 * breathing room, savings, the ISA allowance or retirement. The mark means nothing on any other
 * type. Use this, not `categorizeAccountType`, wherever an account's figure is counted.
 */
export function accountCategory(account: AccountCategoryInput): AccountCategory {
  const category = categorizeAccountType(account.type);
  return account.childMoney === true && takesChildMoney(category) ? "childSavings" : category;
}

/** The categories an account can be in to be marked as a child's money. */
export function takesChildMoney(category: AccountCategory): boolean {
  return category === "savings" || category === "investments";
}

export function isLiabilityCategory(category: AccountCategory): boolean {
  return category === "debt" || category === "mortgages";
}

/**
 * Whether pensions count towards breathing room. They are left out because a pension usually
 * cannot be drawn on before pension age (owner, 4 December 2026). To count them, set this to true
 * and change the copy that states the rule: the working note in `months-of-cover.ts`, and
 * `BREATHING_ROOM_DETAIL` and the basis card's note on web (`utils/breathingRoom.ts`,
 * `BreathingRoomBasis.tsx`) and `@flump/copy/budget`.
 */
export const BREATHING_ROOM_COUNTS_PENSIONS = false;

/**
 * The one rule for the accounts breathing room draws on: current, savings and investment accounts
 * (owner, 4 December 2026: a stocks and shares ISA counts). Debts, mortgages, property and student
 * loans never do; pensions only when `BREATHING_ROOM_COUNTS_PENSIONS` is true.
 */
export function countsTowardBreathingRoom(category: AccountCategory): boolean {
  return (
    category === "cash" ||
    category === "savings" ||
    category === "investments" ||
    (BREATHING_ROOM_COUNTS_PENSIONS && category === "pensions")
  );
}
