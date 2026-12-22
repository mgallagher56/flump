import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataSet, AskQuestionId } from "@flump/api-contract";
import type { BudgetEntryItem, HousingPayment } from "@flump/finance-engine";

/**
 * The AI data sets each in-app question reads (AI data access, owner 20 Dec 2026). A question is
 * asked only while every one of its sets is on (fail closed). Typed against the contract's
 * question list, so a new question cannot ship without its sets. Kept here, beside the Ask
 * service, so the question list can change in finance-engine without touching this.
 *
 * These are the sets every asking needs. A budget line can also read a figure from another set
 * (take-home pay, housing, a linked account or debt), and `askDataSetsNeeded` adds those per request.
 */
export const ASK_QUESTION_DATA_SETS: Readonly<Record<AskQuestionId, ReadonlyArray<AiDataSet>>> = {
  "budget-improve": ["budget"],
  "budget-keep-to": ["budget"],
};

type LinkedLine = Pick<BudgetEntryItem, "linked">;

/**
 * The sets a budget line's figure is read from, beyond the budget itself:
 * - take-home pay reads the saved salary or take-home pay ("Income and profile details");
 * - housing reads the mortgage accounts, or the rent or household contribution saved in the
 *   profile. With no source known, both are needed (fail closed);
 * - a savings line reads its account's monthly saving;
 * - a debt line reads its debt's monthly payment.
 */
function lineDataSets(
  line: LinkedLine,
  housing: Pick<HousingPayment, "source"> | null,
): ReadonlyArray<AiDataSet> {
  switch (line.linked) {
    case undefined:
      return [];
    case "take_home":
      return ["profile"];
    case "housing":
      return housing?.source ? [housing.source] : ["accounts", "profile"];
    case "savings":
      return ["accounts"];
    case "debt":
      return ["debt"];
  }
}

/**
 * Every data set the figures of this question come from, for this person's budget, in settings
 * order. Each line counts, even one with no slot of its own, since the totals and what is left
 * over include it. A set that is off refuses the question: leaving the line out would send totals
 * that are not the person's own.
 */
export function askDataSetsNeeded(
  questionId: AskQuestionId,
  picture: {
    budgetRows: ReadonlyArray<LinkedLine>;
    housingPayment: Pick<HousingPayment, "source"> | null;
  },
): Array<AiDataSet> {
  const needed = new Set(ASK_QUESTION_DATA_SETS[questionId]);
  if (needed.has("budget")) {
    for (const line of picture.budgetRows) {
      for (const set of lineDataSets(line, picture.housingPayment)) {
        needed.add(set);
      }
    }
  }
  return AI_DATA_SETS.filter((set) => needed.has(set));
}
