import type { AiDataSet, AskQuestionId } from "@flump/api-contract";

/**
 * The AI data sets each in-app question reads (AI data access, owner 20 Dec 2026). A question is
 * asked only while every one of its sets is on (fail closed). Typed against the contract's
 * question list, so a new question cannot ship without its sets. Kept here, beside the Ask
 * service, so the question list can change in finance-engine without touching this.
 *
 * The salary is "Income and profile details" ("profile"), so a question that reads it needs that
 * set too, as the MCP tools null it. Both budget ideas questions read the salary only when the
 * budget has a take-home pay line, which `budgetReadsTakeHome` checks per request for every
 * question that reads the "budget" set.
 */
export const ASK_QUESTION_DATA_SETS: Readonly<Record<AskQuestionId, ReadonlyArray<AiDataSet>>> = {
  "budget-improve": ["budget"],
  "budget-keep-to": ["budget"],
};

/**
 * True when a budget's lines include the take-home pay line, which reads the saved salary or
 * take-home pay: the budget question then needs "profile" shared too.
 */
export function budgetReadsTakeHome(rows: ReadonlyArray<{ linked?: unknown }>): boolean {
  return rows.some((row) => row.linked === "take_home");
}
