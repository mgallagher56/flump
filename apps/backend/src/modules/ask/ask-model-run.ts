import { AskSavedAnswer } from "@flump/api-contract";
import type { AskFallbackReason } from "@flump/api-contract";
import { checkAskAnswer } from "@flump/finance-engine";
import type { AskFigurePack, AskModelPack } from "@flump/finance-engine";
import { z } from "zod";
import {
  ASK_ANSWER_MODEL,
  ASK_REVIEW_MODEL,
  ASK_WORST_CALL_USAGE,
  askCallCostMicroUsd,
} from "./ask-cost";
import type { AskModelId, AskTokenUsage } from "./ask-cost";
import { AskModelBusyError } from "./ask-model.client";
import type { AskModelCall, AskModelClient } from "./ask-model.client";
import { ASK_REVIEW_REASONS } from "./ask-prompts";

/**
 * The model part of one question, shared by AskService and the on-demand eval
 * (`bun run eval:ask`, eval/ask-eval.main.ts), so the eval runs exactly what production runs:
 * the answer, the shape and `checkAskAnswer`, then the second model's veto.
 */

/**
 * What one model call was billed: its tokens and cost. A call that failed without reporting its
 * usage (a timeout, a dropped connection) is logged at no tokens and the worst cost it could have
 * had (ASK_WORST_CALL_USAGE), since it may have been billed anyway.
 */
export interface AskBilled {
  usage: AskTokenUsage;
  costMicroUsd: number;
}

const NO_TOKENS: AskTokenUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

const billed = (call: AskModelCall): AskBilled => ({
  usage: call.usage,
  costMicroUsd: askCallCostMicroUsd(call.model, call.usage),
});

const unreported = (model: AskModelId): AskBilled => ({
  usage: NO_TOKENS,
  costMicroUsd: askCallCostMicroUsd(model, ASK_WORST_CALL_USAGE[model]),
});

/** An error's name only, cut to the reason column: an API error message can quote the request. */
export function askErrorName(error: unknown): string {
  return (error instanceof Error ? error.name : "error").slice(0, 32);
}

const ReviewVerdict = z.object({
  verdict: z.enum(["pass", "veto"]),
  reason: z.enum(ASK_REVIEW_REASONS),
});

/** How a model question ended: what is logged, and the fallback code if nothing is shown. */
export type AskModelEnded =
  | { outcome: "shown"; answer: AskSavedAnswer }
  | { outcome: "fallback" | "refused" | "check_failed"; reason: string; show: AskFallbackReason };

/** The two model calls and the checks between them. Every call made is pushed to `calls`. */
export async function askModelAndReview(
  model: AskModelClient,
  pack: Extract<AskFigurePack, { status: "ready" }>,
  forModel: AskModelPack,
  calls: Array<AskBilled>,
): Promise<AskModelEnded> {
  let calling: AskModelId = ASK_ANSWER_MODEL;
  try {
    const written = await model.answer(forModel);
    calls.push(billed(written));
    if (written.kind === "refused") {
      return { outcome: "refused", reason: "refusal", show: "refused" };
    }
    if (written.kind !== "ok") {
      // Cut off at max tokens, or output that is not JSON.
      return { outcome: "fallback", reason: written.kind, show: "error" };
    }
    const answer = AskSavedAnswer.safeParse(written.value);
    if (!answer.success) {
      return { outcome: "check_failed", reason: "shape", show: "check_failed" };
    }
    const check = checkAskAnswer(answer.data, pack);
    if (!check.ok) {
      return { outcome: "check_failed", reason: check.reason, show: "check_failed" };
    }
    calling = ASK_REVIEW_MODEL;
    const reviewed = await model.review(forModel, answer.data);
    calls.push(billed(reviewed));
    if (reviewed.kind !== "ok") {
      // Never shown unreviewed.
      return { outcome: "check_failed", reason: `review_${reviewed.kind}`, show: "check_failed" };
    }
    const verdict = ReviewVerdict.safeParse(reviewed.value);
    if (!verdict.success) {
      return { outcome: "check_failed", reason: "review_shape", show: "check_failed" };
    }
    if (verdict.data.verdict === "veto") {
      return {
        outcome: "check_failed",
        reason: `veto_${verdict.data.reason}`,
        show: "check_failed",
      };
    }
    return { outcome: "shown", answer: answer.data };
  } catch (error) {
    if (error instanceof AskModelBusyError) {
      // Overloaded or rate limited: refused before the model ran, so not billed.
      return { outcome: "fallback", reason: "busy", show: "busy" };
    }
    calls.push(unreported(calling));
    return { outcome: "fallback", reason: askErrorName(error), show: "error" };
  }
}
