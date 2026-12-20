import type { AiDataSet, AskQuestionId } from "@flump/api-contract";

/**
 * The AI data set each in-app question reads (AI data access, owner 20 Dec 2026). A question is
 * asked only while its set is on. Typed against the contract's question list, so a new question
 * cannot ship without a set. Kept here, beside the Ask service, so the question list can change
 * in finance-engine without touching this.
 */
export const ASK_QUESTION_DATA_SET: Readonly<Record<AskQuestionId, AiDataSet>> = {
  "budget-improve": "budget",
  "budget-keep-to": "budget",
};
