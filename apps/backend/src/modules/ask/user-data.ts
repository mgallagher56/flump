import { AskAnswer } from "../../entities/ask-answer.entity";
import { AskUsage } from "../../entities/ask-usage.entity";
import { GIVEN_ONCE, table } from "../../user-data/user-data";

export const ASK_ANSWERS = table({
  entity: AskAnswer,
  key: "askAnswers",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "questionId", "figuresHash", "answer", "createdAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    kind: "financial-clear",
    reason: "AI answers explain the person's figures, which the reset removes",
  },
  valueMap: {
    noUserFacts:
      "AI explanations of figures stored elsewhere: text and slot ids, never a figure or a name",
    columns: ["id", "userId", "questionId", "figuresHash", "answer", "createdAt"],
  },
});

export const ASK_USAGE = table({
  entity: AskUsage,
  key: "askUsage",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "questionId",
      "month",
      "inputTokens",
      "outputTokens",
      "cacheReadTokens",
      "costMicroUsd",
      "outcome",
      "reason",
      "createdAt",
    ],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "a usage log of AI questions (tokens, cost, outcome; no figures or text) that counts the monthly allowance; kept 13 months",
  },
  valueMap: {
    noUserFacts:
      "a usage log of AI questions: which question, tokens, cost and outcome, no figures or text",
    columns: [
      "id",
      "userId",
      "questionId",
      "month",
      "inputTokens",
      "outputTokens",
      "cacheReadTokens",
      "costMicroUsd",
      "outcome",
      "reason",
      "createdAt",
    ],
  },
});
