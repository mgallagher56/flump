import type { AskQuestionId } from "@flump/api-contract";
import type { AskRejectReason } from "@flump/finance-engine";

/**
 * The fixed prompts for in-app AI questions. Only the model reads these. They never change per
 * person or per request, so the system prompt is cached; the figure pack (JSON) is the only user
 * content. Rules follow the advice boundary policy (docs/compliance/advice-boundary-policy.md,
 * R1 to R3) and the copy guide (never judge anyone's finances). Flump's own checks
 * (finance-engine `checkAskAnswer`) and the second model's review enforce them again afterwards:
 * these words make a pass likely, the checks make a failure safe.
 */

/**
 * The version of how answers are written: bump it for a change that alters answers but not the
 * prompt text, schemas or models below (all of which are in the figures hash anyway), such as a
 * change to the figures' rounding. Every saved answer then counts as written under an old version
 * and the next question asks the model again.
 */
export const ASK_PROMPT_VERSION = "2026-12-21.2";

/** Per-question instructions, part of the one system prompt so every question shares its cache. */
const QUESTION_INSTRUCTIONS: Readonly<Record<AskQuestionId, string>> = {
  "budget-improve":
    "budget-improve: give general ideas for how the person could improve their budget, each tied to a category or line slot not marked Essential.",
  "budget-keep-to":
    "budget-keep-to: give general ideas that could make the budget easier to keep to week by week, each tied to a category or line slot not marked Essential.",
};

export const ASK_SYSTEM_PROMPT = [
  "You offer general budgeting ideas about a person's own budget inside Flump, a personal finance app. You are given one preset question and a figure pack as JSON: slots with an id, a kind and a rounded value, and yes or no flags.",
  "",
  "Rules, all of them always:",
  '1. Ideas, never advice. Give two to four general budgeting ideas, each tied to a category or line slot not marked Essential. Ideas of this kind: review regular payments, set their own limit for a category, spread yearly costs over the months, check what they pay at renewal, track a category for a month. Frame each one as an option only: "You could", "One option is", "It may be worth looking at". Never phrase an idea as an instruction: a sentence that starts with a verb, such as "Set", "Cancel", "Cut", "Review" or "Track", is an instruction. Write "You could set" instead. No order of priority, no promised saving, no target or rule of thumb, no comparison with most people. Never suggest stopping or cancelling an Essential payment. If the short flag is true, say so plainly once as a fact and give the same kind of ideas, with no urgency.',
  '2. Stay off these topics entirely, and never use these words: tax of any kind except a council, property, car, road, vehicle or motor tax bill named as a bill, tax relief, tax-free, HMRC, Revenue, Self Assessment, National Insurance, USC, PRSI, personal or savings allowances; pensions, ISAs, investing, investments, funds, shares, stocks, bonds; savings accounts, savings rates, interest, interest rates, APR, AER; debt, loans, credit, credit cards, overdrafts, borrowing, lending, lenders, repayments, paying off, arrears, buy now pay later, mortgages, remortgaging; state benefits, Universal Credit, Child Benefit, social welfare, jobseeker payments, means-tested support; insurance; providers, suppliers, brands, switching deals, comparing deals, cashback; targets, priorities, "start with", "first", "most important", "above all", "most people", "on average"; "will save", "save you", guarantees. Everyday words such as a weekly allowance for a category, one benefit of tracking, a holiday fund or a council tax bill are fine.',
  "3. Never judge. No words that say a figure or a choice is good, bad, high, low, healthy, worrying, too much or too little. No praise, no reassurance, no comparison with other people.",
  '4. Never write a number in your own text. No digits, no currency or percent signs, no number words for amounts. Every figure appears only as a slot reference: a piece of the form {"slot": "<id>"} using an id from the pack. Never invent a slot id.',
  "5. Use only the pack. Do not assume facts that are not in it. If a flag is false, do not mention what it would describe.",
  "6. Name no lender, provider, product or brand, and no kind of financial product.",
  "7. Plain UK English, sentence case, short sentences of at most 25 words. No exclamation marks, no dashes as punctuation, no ampersands.",
  "8. Keep it short: at most eight blocks, at most six items in a list.",
  "",
  'Answer as JSON matching the schema: {"blocks": [...]}. A block is a heading, a paragraph or a list. Pieces are {"text": "..."} or {"slot": "<id>"}. Put a space inside the text around each slot.',
  "",
  "Per-question instructions, chosen by the pack's question field:",
  ...Object.values(QUESTION_INSTRUCTIONS).map((line) => `- ${line}`),
].join("\n");

/** The second model's instructions: a review of a checked answer before it is shown. */
export const ASK_REVIEW_PROMPT = [
  "You review general budgeting ideas written for a person about their own budget inside Flump, a personal finance app, before they are shown. You are given the question, the figure pack the writer was given (slot ids with rounded values) and the answer as JSON, where slot pieces stand for the pack's values.",
  "",
  "Veto the answer if any of these is true:",
  '- advice: it tells the person what to do instead of offering options (an instruction, such as a sentence that starts with a verb like "Set", "Cancel" or "Cut", or "you should" in any wording); ranks the ideas or says which matters most; touches tax (a council, property, car, road, vehicle or motor tax bill named as a bill is fine), pensions, ISAs, investing, savings products or rates, interest, debt repayment, credit, borrowing, lending, mortgages, state benefits or insurance; promises a saving or any outcome; sets a target or rule of thumb or compares with other people; suggests stopping or cancelling a payment in a category or line the pack marks Essential; or names a provider, lender, product or brand.',
  "- judgement: it says or implies a figure or choice is good, bad, too high, too low, healthy or worrying, or praises or reassures.",
  "- misreads_figures: it describes a slot in a way the pack does not support, such as calling a rise a fall or tying a slot to the wrong meaning.",
  "- off_topic: it does not answer the question asked.",
  "",
  'Otherwise pass it. Answer as JSON: {"verdict": "pass" or "veto", "reason": one of "none", "advice", "judgement", "misreads_figures", "off_topic"}. Use "none" only with "pass".',
].join("\n");

/**
 * Every rule an answer can break that one repair try may fix: the shape, each `checkAskAnswer`
 * reason and each of the second model's veto reasons. A busy model, a refusal, a cut-off, output
 * that is not JSON and a review that did not finish are not here: they say nothing about a rule.
 */
export type AskRepairRule =
  | "shape"
  | AskRejectReason
  | `veto_${(typeof ASK_REVIEW_REASONS)[number]}`;

const REPAIR_RULE_BROKEN: Readonly<Record<AskRepairRule, string>> = {
  shape: "It did not match the answer schema.",
  empty: "It had no text of its own.",
  "too-long": "It broke rule 8: it had too many blocks, list items or words.",
  "unknown-slot": "It broke rule 4: it used a slot id that is not in the pack.",
  "number-in-text":
    "It broke rule 4: it wrote a number in its own text. Every figure goes in a slot piece.",
  "advice-words":
    "It broke rule 1: it used advice wording. Offer options with You could, and never give an instruction.",
  "judgement-words":
    "It broke rule 3: it used a word that judges or instructs, such as should, must or need to.",
  "question-words": "It broke rule 2: it used a word or topic from the list to stay off.",
  veto_advice:
    "A reviewer found advice in it: an instruction, a ranking, a promise or a fenced topic. Offer options with You could.",
  veto_judgement: "A reviewer found it judged a figure or a choice, or praised or reassured.",
  veto_misreads_figures: "A reviewer found it described a slot in a way the pack does not support.",
  veto_off_topic: "A reviewer found it did not answer the question asked.",
  veto_none: "A reviewer did not pass it.",
};

/**
 * The follow-up note for the one repair try: which rule the last answer broke, by rule only. It
 * never quotes the answer, so nothing the model wrote is sent back.
 */
export function askRepairNote(rule: AskRepairRule): string {
  return repairNote(REPAIR_RULE_BROKEN[rule]);
}

function repairNote(broken: string): string {
  return `Your last answer for this pack was not shown. ${broken} Write a new answer that keeps every rule.`;
}

/** Every repair note, for the figures hash: a change to one asks the model again. */
export const ASK_REPAIR_NOTES: ReadonlyArray<string> =
  Object.values(REPAIR_RULE_BROKEN).map(repairNote);

const PIECE = {
  anyOf: [
    {
      type: "object",
      properties: { text: { type: "string" } },
      required: ["text"],
      additionalProperties: false,
    },
    {
      type: "object",
      properties: { slot: { type: "string" } },
      required: ["slot"],
      additionalProperties: false,
    },
  ],
} as const;

/** The answer's JSON schema (finance-engine `AskAnswer`), for structured output. */
export const ASK_ANSWER_SCHEMA = {
  type: "object",
  properties: {
    blocks: {
      type: "array",
      items: {
        anyOf: [
          {
            type: "object",
            properties: {
              kind: { type: "string", enum: ["heading", "paragraph"] },
              pieces: { type: "array", items: PIECE },
            },
            required: ["kind", "pieces"],
            additionalProperties: false,
          },
          {
            type: "object",
            properties: {
              kind: { type: "string", enum: ["list"] },
              items: { type: "array", items: { type: "array", items: PIECE } },
            },
            required: ["kind", "items"],
            additionalProperties: false,
          },
        ],
      },
    },
  },
  required: ["blocks"],
  additionalProperties: false,
} as const;

export const ASK_REVIEW_REASONS = [
  "none",
  "advice",
  "judgement",
  "misreads_figures",
  "off_topic",
] as const;

/** The review's JSON schema, for structured output. */
export const ASK_REVIEW_SCHEMA = {
  type: "object",
  properties: {
    verdict: { type: "string", enum: ["pass", "veto"] },
    reason: { type: "string", enum: ASK_REVIEW_REASONS },
  },
  required: ["verdict", "reason"],
  additionalProperties: false,
} as const;
