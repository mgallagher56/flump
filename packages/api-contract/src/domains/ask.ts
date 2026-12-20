import { z } from "zod";
import { IsoDate } from "../primitives.js";

/**
 * In-app AI questions ("Ask about this page", design 19 December 2026). The person picks one of
 * Flump's own preset questions (two budget ideas questions since 20 December 2026); the backend
 * builds the figures from their saved data, asks the model for general ideas that point at those
 * figures, checks it and fills in Flump's own
 * values. Behind the `ask` rollout flag (default off) and the ASK_ENABLED switch, and only for a
 * person who has turned AI answers on.
 */

/**
 * The preset questions. The same list as `ASK_QUESTION_IDS` in finance-engine
 * (`ask/questions.ts`), which the contract cannot import at runtime; ask.test.ts keeps them equal.
 */
export const ASK_QUESTION_IDS = ["budget-improve", "budget-keep-to"] as const;
export const AskQuestionId = z.enum(ASK_QUESTION_IDS);
export type AskQuestionId = z.infer<typeof AskQuestionId>;

/** POST /v1/ask: the question picked. Never any figures: the backend reads them itself. */
export const AskRequest = z.strictObject({ questionId: AskQuestionId });
export type AskRequest = z.infer<typeof AskRequest>;

/** How the apps format a filled slot (finance-engine `AskSlotKind`). */
export const AskSlotKind = z.enum(["money", "percent", "months", "label"]);
export type AskSlotKind = z.infer<typeof AskSlotKind>;

/**
 * One piece of a shown answer: the model's own words, or a slot filled with Flump's exact value
 * (an amount, a percent, a count of months or the person's own label), which the apps format and
 * mask like any other figure. `sent` is the slot's value as the model was given it (amounts
 * rounded, labels Flump's neutral ones), for "What was sent"; null from a backend that does not
 * send it yet, when the apps leave that figure out of "What was sent" rather than show the exact
 * value as if it had been sent.
 */
const AskSlotValue = z.union([z.number(), z.string()]);
export const AskShownPiece = z.union([
  z.strictObject({ text: z.string() }),
  z.strictObject({
    slot: z.string(),
    kind: AskSlotKind,
    value: AskSlotValue,
    sent: AskSlotValue.nullable().default(null),
  }),
]);
export type AskShownPiece = z.infer<typeof AskShownPiece>;

export const AskShownBlock = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("heading"), pieces: z.array(AskShownPiece) }),
  z.strictObject({ kind: z.literal("paragraph"), pieces: z.array(AskShownPiece) }),
  z.strictObject({ kind: z.literal("list"), items: z.array(z.array(AskShownPiece)) }),
]);
export type AskShownBlock = z.infer<typeof AskShownBlock>;

/**
 * Why no answer was shown, as a code only (the model's text never leaves the server):
 * - `busy`: the model is overloaded, or today's spend across Flump reached its cap.
 * - `limit`: the person has asked the most questions allowed in one day.
 * - `check_failed`: the answer failed Flump's checks or the second model's review.
 * - `refused`: the model declined to answer.
 * - `error`: a timeout, a cut-off answer or any other failure.
 */
export const ASK_FALLBACK_REASONS = ["busy", "limit", "check_failed", "refused", "error"] as const;
export const AskFallbackReason = z.enum(ASK_FALLBACK_REASONS);
export type AskFallbackReason = z.infer<typeof AskFallbackReason>;

/** POST /v1/ask answer, by `status`. */
export const AskResponse = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("answer"),
    questionId: AskQuestionId,
    blocks: z.array(AskShownBlock),
    /** True when the same figures were answered before: the saved answer, at no cost. */
    saved: z.boolean(),
    /** Questions left this month after this one. */
    remaining: z.number().int().min(0),
  }),
  z.strictObject({
    status: z.literal("missing"),
    questionId: AskQuestionId,
    /** The facts the question needs that are not saved yet (finance-engine `AskMissing` keys). */
    missing: z.array(z.string()),
    /** A line to show instead, when the figure gives one (rates not published). */
    notice: z.string().nullable(),
  }),
  z.strictObject({
    status: z.literal("fallback"),
    questionId: AskQuestionId,
    reason: AskFallbackReason,
  }),
  z.strictObject({
    status: z.literal("limit_reached"),
    questionId: AskQuestionId,
    /** The first day of next month (Europe/London), when the allowance starts again. */
    resetsOn: IsoDate,
  }),
]);
export type AskResponse = z.infer<typeof AskResponse>;

/**
 * An answer as the model writes it and as Flump saves it (finance-engine `AskAnswer`): text pieces
 * and slot ids, never a figure. Its slots are filled from the person's figures when shown.
 */
const AskAnswerPiece = z.union([
  z.strictObject({ text: z.string() }),
  z.strictObject({ slot: z.string() }),
]);
export const AskSavedAnswer = z.strictObject({
  blocks: z.array(
    z.discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("heading"), pieces: z.array(AskAnswerPiece) }),
      z.strictObject({ kind: z.literal("paragraph"), pieces: z.array(AskAnswerPiece) }),
      z.strictObject({ kind: z.literal("list"), items: z.array(z.array(AskAnswerPiece)) }),
    ]),
  ),
});
export type AskSavedAnswer = z.infer<typeof AskSavedAnswer>;

/** GET /v1/ask/status and PUT /v1/me/ask-consent. */
export const AskStatusResponse = z.strictObject({
  /** Whether AI questions are open to this person (the `ask` flag and the server switch). */
  enabled: z.boolean(),
  /** Whether the person has turned AI answers on. */
  optedIn: z.boolean(),
  /** Questions answered this month (saved answers and missing-figure stops not counted). */
  used: z.number().int().min(0),
  /** Questions allowed this month. */
  limit: z.number().int().min(0),
  /** The first day of next month (Europe/London), when `used` starts again from 0. */
  resetsOn: IsoDate,
});
export type AskStatusResponse = z.infer<typeof AskStatusResponse>;

/** PUT /v1/me/ask-consent: turn AI answers on or off. Off deletes every saved answer. */
export const AskConsentRequest = z.strictObject({ enabled: z.boolean() });
export type AskConsentRequest = z.infer<typeof AskConsentRequest>;
