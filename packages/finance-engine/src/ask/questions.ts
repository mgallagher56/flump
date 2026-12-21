/**
 * The preset questions behind "Ask about this page" (in-app AI questions, design 19 December
 * 2026, https://claude.ai/artifact/5BA9RE6wbtpza3nJziMfiS). Every question is one Flump wrote: the
 * person picks from this list and never types one. Each question names the page whose page help
 * shows it and the rollout area that must be on for the person to see it. Since the owner's choice
 * of 20 December 2026 ("ideas questions only") the list is two budget ideas questions: what is
 * already worked out on a page is explained by its own working, not by AI.
 */

export const ASK_QUESTION_IDS = ["budget-improve", "budget-keep-to"] as const;

export type AskQuestionId = (typeof ASK_QUESTION_IDS)[number];

/** The page help key (`PageHelp page=...`) each question sits under. */
export type AskPage = "budget";

export interface AskQuestion {
  id: AskQuestionId;
  page: AskPage;
  /** The rollout area (`FEATURE_KEYS` in api-contract) the question needs on, beside `ask`. */
  area: "budget";
  /** The question as the person reads it on the button. */
  label: string;
  /**
   * Words this question's answers must never use, on top of the advice lexicon and the judgement
   * list. Checked on the model's own text only, never on the labels in slots, so a category the
   * person named "Debt" is not refused.
   */
  forbidden: ReadonlyArray<RegExp>;
}

/**
 * The words neither ideas question may use (Fable ruling, 20 December 2026). Ideas stay general
 * budgeting ideas: no fenced topic (tax, pensions, ISAs, investing, savings products or rates,
 * debt, credit, borrowing, mortgages, state benefits, insurance, providers), no instruction to stop
 * paying something, and no framing that ranks, sets a target, promises a saving or compares the
 * person with others.
 *
 * Words with an everyday budgeting sense are refused only in their financial sense, so ordinary
 * ideas pass: "council tax" as a bill, "a weekly allowance", "one benefit of tracking", "a
 * holiday fund", "of interest". Every pattern is bounded by `\b`, so "pension" refuses "pensions"
 * but not "suspension". Model text never holds a typed name (labels are sent as neutral ones) or a
 * number (refused before these run), so "ISA" and "APR" are refused in any case.
 */
export const ASK_IDEAS_FORBIDDEN: ReadonlyArray<RegExp> = [
  // Instructions to stop a payment. Cancelling an Essential payment is left to the review model:
  // the text alone cannot tell which slot is Essential.
  /\bstop (paying|spending)\b/i,
  // Tax. "Council tax", "property tax", "car tax", "road tax", "vehicle tax" and "motor tax" are
  // bills and pass; any other tax (income tax, tax relief, tax-free, a tax return or code) is
  // refused, and so are a bill's bands, reductions, support, rebates, discounts, relief,
  // exemptions and deferrals. The list is one for every country, so it holds the Irish names too.
  /(?<!\b(council|property|car|road|vehicle|motor) )\btax\b/i,
  /\btax(es|ed|able|ation|payers?)\b/i,
  /\b(council|property|car|road|vehicle|motor) tax (bands?|reductions?|support|rebates?|discounts?|relief|exemptions?|deferrals?|refunds?|valuations?)\b/i,
  // Not council tax, which has no return: "council tax returns in April" is a bill coming back.
  /\b(property|car|road|vehicle|motor) tax returns?\b/i,
  /\bstamp duty\b/i,
  /\bHMRC\b/i,
  /\brevenue\b/i,
  /\b(USC|PRSI|PAYE|VAT|LPT)\b/i,
  /\buniversal social charge\b/i,
  /\bself[- ]assessment\b/i,
  /\bnational insurance\b/i,
  /\b(personal|savings|dividend|marriage) allowances?\b/i,
  // Pensions, ISAs and investing.
  /\bpension(s|ers?)?\b/i,
  /\b(SIPPs?|PRSAs?|AVCs?)\b/i,
  /\bannuit(y|ies)\b/i,
  /\bisas?\b/i,
  /\b(re)?invest(s|ed|ing|ments?|ors?)?\b/i,
  /\b(stocks|shares|stock market|shareholdings?)\b/i,
  /\bfunds\b/i,
  /\b(investment|index|tracker|managed) funds?\b/i,
  // Savings products and rates, and interest in its financial sense ("of interest" passes).
  /\bsavings (accounts?|rates?)\b/i,
  /\bbonds?\b/i,
  /\binterest[- ](rates?|free|charges?)\b/i,
  /\b(pa(y|ys|ying|id)|earn(s|ed|ing)?|charg(e|es|ed|ing))( \w+)? interest\b/i,
  /\b(APR|AER)\b/i,
  // Debt, credit and borrowing ("credit" refuses "Universal Credit" and "Pension Credit" too).
  /\bdebt(s|ors?)?\b/i,
  /\bloans?\b/i,
  /\bcredit(s|ors?)?\b/i,
  /\boverdrafts?\b/i,
  /\bborrow(s|ed|ing|ers?)?\b/i,
  /\blend(s|ing|ers?)?\b/i,
  /\brepa(y|ys|ying|id|yments?)\b/i,
  /\bpa(y|ys|ying|id) off\b/i,
  /\barrears\b/i,
  /\bMABS\b/i,
  /\bBNPL\b/i,
  /\bbuy now,? pay later\b/i,
  /\bconsolidat(e|es|ed|ing|ion)\b/i,
  /\bbalance transfers?\b/i,
  /\boverpay(s|ing|ments?)?\b/i,
  /\b(re)?mortgag(e|es|ed|ing)\b/i,
  // State benefits ("one benefit of tracking" passes).
  /\b(state|housing|disability) benefits?\b/i,
  /\bChild Benefit\b/i,
  /\bsocial (welfare|protection|insurance)\b/i,
  /\bjobseeker['\u2019]?s?\b/i,
  /\b(carer['\u2019]?s|carers['\u2019]|carers|disability|jobseeker['\u2019]?s) allowances?\b/i,
  /\b(child|children['\u2019]?s) allowances?\b/i,
  // "A weekly fuel allowance" is an ordinary idea, so the Fuel Allowance is refused by its own name
  // in capitals, and in any case where someone claims it, gets it or is paid it.
  /\bFuel Allowance\b/,
  /\b(get|gets|getting|claim|claims|claiming|receiv(e|es|ing)|(apply|applying|qualify|eligible) for|entitled to)( \w+)? fuel allowance\b/i,
  /\bfuel allowance( \w+)? (paid|from the (state|government))\b/i,
  /\b(illness|jobseeker['\u2019]?s) benefits?\b/i,
  /\bworking family payments?\b/i,
  /\brent supplements?\b/i,
  /\bhousing assistance payments?\b/i,
  /\bmedical card\b/i,
  /\bmeans[- ]tested\b/i,
  /\b(on|claim|claims|claiming) benefits\b/i,
  /\bbenefits? claims?\b/i,
  // Insurance.
  /\binsur(e|es|ed|ing|ance|ances|er|ers)\b/i,
  // Providers, brands and deals.
  /\b(providers?|suppliers?|cashback)\b/i,
  // "Own-brand" names no brand and passes.
  /(?<!\bown[- ])\bbrands?\b/i,
  /\bcompar(e|es|ed|ing)( \w+)? deals?\b/i,
  /\bswitch(es|ed|ing)?( \w+)? (tariffs?|deals?|banks?|accounts?)\b/i,
  // Framing: comparisons with others.
  /\bmost people\b/i,
  /\bpeople like you\b/i,
  /\bon average\b/i,
  // Framing: targets and rules of thumb.
  /\btarget(s|ed|ing)?\b/i,
  /\baim for\b/i,
  /\brule of thumb\b/i,
  // Framing: priority. "First" opening a sentence ranks what follows.
  /\bpriorit(y|ies|ise|ised|ising|ize|ized|izing)\b/i,
  /\bstart with\b/i,
  /\bmost important\b/i,
  /\babove all\b/i,
  /(^|[.!?:] *)first(ly)?\b/im,
  // Framing: promised savings.
  /\bsav(e|es|ing) you\b/i,
  /\byou['\u2019]ll save\b/i,
  /\bwill save\b/i,
  /\bguarantee(s|d)?\b/i,
];

export const ASK_QUESTIONS: Readonly<Record<AskQuestionId, AskQuestion>> = {
  "budget-improve": {
    id: "budget-improve",
    page: "budget",
    area: "budget",
    label: "How can I improve my budget?",
    forbidden: ASK_IDEAS_FORBIDDEN,
  },
  "budget-keep-to": {
    id: "budget-keep-to",
    page: "budget",
    area: "budget",
    label: "How could I make my budget easier to keep to?",
    forbidden: ASK_IDEAS_FORBIDDEN,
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
