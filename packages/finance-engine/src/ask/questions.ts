/**
 * The preset questions behind "Ask about this page" (in-app AI questions, design 19 December
 * 2026, https://claude.ai/artifact/5BA9RE6wbtpza3nJziMfiS). Every question is one Flump wrote: the
 * person picks from this list and never types one. Each question names the page whose page help
 * shows it and the rollout area that must be on for the person to see it.
 */

export const ASK_QUESTION_IDS = [
  "budget-look-over",
  "tax-estimate",
  "mortgage-fix-end",
  "home-month-change",
  "pay-explained",
] as const;

export type AskQuestionId = (typeof ASK_QUESTION_IDS)[number];

/** The page help key (`PageHelp page=...`) each question sits under. */
export type AskPage = "budget" | "tax" | "mortgage" | "home" | "pay";

export interface AskQuestion {
  id: AskQuestionId;
  page: AskPage;
  /** The rollout area (`FEATURE_KEYS` in api-contract) the question needs on, beside `ask`. */
  area: "budget" | "selfAssessment" | "mortgage" | "netWorthHistory" | "pay";
  /** The question as the person reads it on the button. */
  label: string;
  /**
   * Words this question's answers must never use, on top of the advice lexicon and the judgement
   * list: the ways each topic slips into choosing for the person (advice boundary R2, R3).
   */
  forbidden: ReadonlyArray<RegExp>;
}

export const ASK_QUESTIONS: Readonly<Record<AskQuestionId, AskQuestion>> = {
  "budget-look-over": {
    id: "budget-look-over",
    page: "budget",
    area: "budget",
    label: "Look over my budget",
    forbidden: [
      /\bcut(s|ting)?\b/i,
      /\btrim(s|ming)?\b/i,
      /\bspend less\b/i,
      /\bstop (paying|spending)\b/i,
    ],
  },
  "tax-estimate": {
    id: "tax-estimate",
    page: "tax",
    area: "selfAssessment",
    label: "How was my estimate worked out?",
    forbidden: [
      /\byou (could|can|may|might) claim\b/i,
      /\b(reduce|lower|cut) (your|the) (tax|bill)\b/i,
      /\bsave (on )?tax\b/i,
      /\btax[- ]efficient\b/i,
      /\bsalary sacrifice\b/i,
    ],
  },
  "mortgage-fix-end": {
    id: "mortgage-fix-end",
    page: "mortgage",
    area: "mortgage",
    label: "What affects my rate when my fix ends?",
    forbidden: [
      /\bre-?mortgag(e|ing)\b/i,
      /\bswitch(ing)?\b/i,
      /\bfix (it )?for\b/i,
      /\boverpay(ing|ment|ments)?\b/i,
      /\b(lender|broker)s? (like|such as)\b/i,
      /\bproduct transfer\b/i,
    ],
  },
  "home-month-change": {
    id: "home-month-change",
    page: "home",
    area: "netWorthHistory",
    label: "What changed since my last check-in?",
    forbidden: [/\bon track\b/i, /\bwell done\b/i, /\bgreat\b/i],
  },
  "pay-explained": {
    id: "pay-explained",
    page: "pay",
    area: "pay",
    label: "Explain my take-home pay",
    forbidden: [/\bpay (more|less) in\b/i, /\bsalary sacrifice\b/i, /\bopt out\b/i],
  },
};

export function isAskQuestionId(value: unknown): value is AskQuestionId {
  return (ASK_QUESTION_IDS as ReadonlyArray<unknown>).includes(value);
}

/** The questions a page help shows, in catalogue order. */
export function askQuestionsForPage(page: AskPage): Array<AskQuestion> {
  return ASK_QUESTION_IDS.flatMap((id) =>
    ASK_QUESTIONS[id].page === page ? [ASK_QUESTIONS[id]] : [],
  );
}
