import type { AskQuestionId } from "@flump/api-contract";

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
export const ASK_PROMPT_VERSION = "2026-12-19.1";

/** Per-question instructions, part of the one system prompt so every question shares its cache. */
const QUESTION_INSTRUCTIONS: Readonly<Record<AskQuestionId, string>> = {
  "budget-look-over":
    "budget-look-over: describe how the monthly budget is made up. Say what comes in, the main groups of spending and what is left over or short, using the slots. Describe the largest groups and lines as facts. Never suggest changing any line.",
  "tax-estimate":
    "tax-estimate: explain how the Self Assessment estimate was worked out, step by step, from the income slots to the tax and National Insurance slots. Explain what each step means. Never suggest a way to pay less tax or anything to claim.",
  "mortgage-fix-end":
    "mortgage-fix-end: explain which of the saved facts affect the rate that applies when the fixed rate ends: the balance, the loan to value, the months left on the fix and the term. Explain what each one is. Never name a lender, a product or an action.",
  "home-month-change":
    "home-month-change: describe how net worth moved between the two check-ins, using the change and group slots, and mention new accounts when the flag says so. Describe movement only, never whether it is good or bad.",
  "pay-explained":
    "pay-explained: explain how gross pay becomes take-home pay, one deduction at a time, using the slots. Mention the Scottish rates only when the flag says so. Never suggest changing pay, pension or anything else.",
};

export const ASK_SYSTEM_PROMPT = [
  "You explain a person's own money figures inside Flump, a UK personal finance app. You are given one preset question and a figure pack as JSON: slots with an id, a kind and a rounded value, and yes or no flags.",
  "",
  "Rules, all of them always:",
  "1. Explain only. Describe what the figures are and how they fit together. Never recommend, suggest, advise or tell the person to do anything. No imperatives about money.",
  "2. Never judge. No words that say a figure or a choice is good, bad, high, low, healthy, worrying, too much or too little. No praise, no reassurance, no comparison with other people.",
  '3. Never write a number in your own text. No digits, no currency or percent signs, no number words for amounts. Every figure appears only as a slot reference: a piece of the form {"slot": "<id>"} using an id from the pack. Never invent a slot id.',
  "4. Use only the pack. Do not assume facts that are not in it. If a flag is false, do not mention what it would describe.",
  "5. Name no lender, provider, product or brand.",
  "6. Plain UK English, sentence case, short sentences of at most 25 words. No exclamation marks, no dashes as punctuation, no ampersands.",
  "7. Keep it short: at most eight blocks, at most six items in a list.",
  "",
  'Answer as JSON matching the schema: {"blocks": [...]}. A block is a heading, a paragraph or a list. Pieces are {"text": "..."} or {"slot": "<id>"}. Put a space inside the text around each slot.',
  "",
  "Per-question instructions, chosen by the pack's question field:",
  ...Object.values(QUESTION_INSTRUCTIONS).map((line) => `- ${line}`),
].join("\n");

/** The second model's instructions: a review of a checked answer before it is shown. */
export const ASK_REVIEW_PROMPT = [
  "You review an explanation written for a person about their own money figures inside Flump, a UK personal finance app, before it is shown to them. You are given the question, the figure pack the writer was given (slot ids with rounded values) and the answer as JSON, where slot pieces stand for the pack's values.",
  "",
  "Veto the answer if any of these is true:",
  "- advice: it recommends, suggests or tells the person to do something about their money, directly or by hinting.",
  "- judgement: it says or implies a figure or choice is good, bad, too high, too low, healthy or worrying, or praises or reassures.",
  "- misreads_figures: it describes a slot in a way the pack does not support, such as calling a rise a fall or tying a slot to the wrong meaning.",
  "- off_topic: it does not answer the question asked.",
  "",
  'Otherwise pass it. Answer as JSON: {"verdict": "pass" or "veto", "reason": one of "none", "advice", "judgement", "misreads_figures", "off_topic"}. Use "none" only with "pass".',
].join("\n");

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
