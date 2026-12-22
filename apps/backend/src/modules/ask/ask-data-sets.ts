import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataSet, AskQuestionId } from "@flump/api-contract";
import type { BudgetEntryItem } from "@flump/finance-engine";
import { budgetLinkDataSets } from "@flump/mcp";
import type { HousingSource } from "@flump/mcp";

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
 * Every data set the figures of this question come from, for this person's budget, in settings
 * order. Each line counts, even one with no slot of its own, since the totals and what is left
 * over include it. A set that is off refuses the question: leaving the line out would send totals
 * that are not the person's own.
 */
export function askDataSetsNeeded(
  questionId: AskQuestionId,
  picture: {
    budgetRows: ReadonlyArray<LinkedLine>;
    housingPayment: HousingSource;
  },
): Array<AiDataSet> {
  const needed = new Set(ASK_QUESTION_DATA_SETS[questionId]);
  if (needed.has("budget")) {
    for (const line of picture.budgetRows) {
      for (const set of budgetLinkDataSets(line.linked, picture.housingPayment)) {
        needed.add(set);
      }
    }
  }
  return AI_DATA_SETS.filter((set) => needed.has(set));
}
