import type { AskResponse, AskStatusResponse } from "@flump/api-contract";
import type { AskClient } from "../../data/ask";
import { ASK_ANSWER_BLOCKS } from "../AskAnswer/AskAnswer.states";
import type { AskSectionProps } from "./AskSection";

/** Open to this person, opted in, 1 of 3 asked this month: "2 of 3 left this month". */
export const ASK_STATUS: AskStatusResponse = {
  enabled: true,
  optedIn: true,
  used: 1,
  limit: 3,
  resetsOn: "2027-01-01",
};

/** A client that answers every status read with `status` and every question with `answer`. */
function askClientAnswering(
  status: AskStatusResponse,
  answer: AskResponse,
  consented: AskStatusResponse = { ...status, optedIn: true },
): AskClient {
  return {
    status: async () => status,
    ask: async () => answer,
    setConsent: async () => consented,
  };
}

export const ASK_ANSWER: Extract<AskResponse, { status: "answer" }> = {
  status: "answer",
  questionId: "budget-improve",
  blocks: [...ASK_ANSWER_BLOCKS],
  saved: false,
  remaining: 1,
};

/** The `ask` flag and the budget area open to this person. */
const OPEN = {
  onReport: () => {},
  page: "budget",
  features: ["ask", "budget"],
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const askSectionStates = {
  /** Opted in: the two Budget questions and the allowance. */
  questions: { ...OPEN, client: askClientAnswering(ASK_STATUS, ASK_ANSWER) },
  /** Not opted in yet: a press opens the consent step. */
  consent: {
    ...OPEN,
    client: askClientAnswering({ ...ASK_STATUS, optedIn: false, used: 0 }, ASK_ANSWER),
  },
  /** Every question this month used: the questions disabled and the reset day. */
  limit: { ...OPEN, client: askClientAnswering({ ...ASK_STATUS, used: 3 }, ASK_ANSWER) },
  /** The budget has no income yet: the line names it. */
  missing: {
    ...OPEN,
    client: askClientAnswering(ASK_STATUS, {
      status: "missing",
      questionId: "budget-improve",
      missing: ["budgetIncome"],
      notice: null,
    }),
  },
  /** No answer could be written: nothing was used. */
  fallback: {
    ...OPEN,
    client: askClientAnswering(ASK_STATUS, {
      status: "fallback",
      questionId: "budget-improve",
      reason: "check_failed",
    }),
  },
} satisfies Record<string, AskSectionProps>;
