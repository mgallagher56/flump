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
import {
  ASK_ANSWER_TIMEOUT_MS,
  ASK_MODEL_BUDGET_MS,
  ASK_REVIEW_TIMEOUT_MS,
  AskModelBusyError,
} from "./ask-model.client";
import type { AskModelCall, AskModelClient } from "./ask-model.client";
import { ASK_REVIEW_REASONS } from "./ask-prompts";
import type { AskRepairRule } from "./ask-prompts";

/**
 * The model part of one question, shared by AskService and the on-demand eval
 * (`bun run eval:ask`, eval/ask-eval.main.ts), so the eval runs exactly what production runs:
 * the answer, the shape and `checkAskAnswer`, then the second model's veto, and one repair try
 * when the answer broke a rule.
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

/** The reason logged when a data set was switched off before a model call. */
export const ASK_ACCESS_CLOSED = "access_closed";

/** The reason logged when the person's choice could not be read before a model call. */
export const ASK_ACCESS_UNREAD = "access_unread";

/**
 * Thrown in place of a model call: a data set the question reads is no longer shared, or the
 * choice could not be read. Nothing was sent, so nothing was billed.
 */
export class AskCallStoppedError extends Error {
  override name = "AskCallStoppedError";

  constructor(readonly reason: typeof ASK_ACCESS_CLOSED | typeof ASK_ACCESS_UNREAD) {
    super(reason);
  }
}

/** An error's name only, cut to the reason column: an API error message can quote the request. */
export function askErrorName(error: unknown): string {
  return (error instanceof Error ? error.name : "error").slice(0, 32);
}

const ReviewVerdict = z.object({
  verdict: z.enum(["pass", "veto"]),
  reason: z.enum(ASK_REVIEW_REASONS),
});

/**
 * The one repair try. `tried`: the first answer broke `firstReason` (a check or a veto) and was
 * written again once; the question's outcome is the second try's. `skipped`: it broke a rule, but
 * too little of ASK_MODEL_BUDGET_MS was left for a second answer and its review. Null: nothing to
 * repair (shown at once, or ended some other way).
 */
type AskRepair = { kind: "tried"; firstReason: AskRepairRule } | { kind: "skipped" } | null;

/** How a model question ended: what is logged, and the fallback code if nothing is shown. */
export type AskModelEnded = ({ outcome: "shown"; answer: AskSavedAnswer } | AskModelStopped) & {
  repair: AskRepair;
};

/** A question that showed nothing: what is logged, and the fallback code shown instead. */
interface AskModelStopped {
  outcome: "fallback" | "refused" | "check_failed";
  reason: string;
  show: AskFallbackReason;
}

/**
 * A repair try's answer gets at least this long, after ASK_REPAIR_MIN_REVIEW_MS is set aside for
 * its review; with less of the budget left the question falls back without one. A whole answer
 * and review take up to about ten seconds (the eval's latency column).
 */
export const ASK_REPAIR_MIN_ANSWER_MS = 8000;
/**
 * A repair try's review gets at least this long: what is set aside for it when the repair's
 * answer is timed. A review alone takes one to two seconds (the eval's latency column), so a
 * repair runs when the first try took 18 seconds or less.
 */
export const ASK_REPAIR_MIN_REVIEW_MS = 4000;

/** One try's end: shown, broke a rule a repair may fix, or ended some other way. */
type AskTry =
  | { kind: "shown"; answer: AskSavedAnswer }
  | { kind: "broke"; rule: AskRepairRule }
  | { kind: "ended"; ended: AskModelStopped };

const checkFailed = (reason: string): AskModelStopped => ({
  outcome: "check_failed",
  reason,
  show: "check_failed",
});

/** The longest a reason code may be: the `ask_usage.reason` column. */
const ASK_REASON_MAX = 32;

/**
 * The code logged in `ask_usage.reason` for how a question ended, repair included: null when shown
 * at once, `repaired:<first rule>` when shown after a repair, `repair:<second reason>` when the
 * repair failed too, `no_repair:<rule>` when there was no time for one. Codes only, never text.
 */
export function askUsageReason(ended: AskModelEnded): string | null {
  const reason = ended.outcome === "shown" ? null : ended.reason;
  if (ended.repair?.kind === "tried") {
    return (reason === null ? `repaired:${ended.repair.firstReason}` : `repair:${reason}`).slice(
      0,
      ASK_REASON_MAX,
    );
  }
  if (ended.repair?.kind === "skipped" && reason !== null) {
    return `no_repair:${reason}`.slice(0, ASK_REASON_MAX);
  }
  return reason;
}

/**
 * The model calls and the checks between them. Every call made is pushed to `calls`. An answer
 * that fails the shape, `checkAskAnswer` or the review's veto is written once more, with a note
 * naming the rule it broke, and checked and reviewed again in full; if that fails too the question
 * ends as the first try did. Never more than one repair. A busy model, a refusal, a cut-off, a
 * timeout or any other error ends the question at once. Every call is given the least of its own
 * timeout and what is left of ASK_MODEL_BUDGET_MS, read on `clock` (milliseconds).
 */
export async function askModelAndReview(
  model: AskModelClient,
  pack: Extract<AskFigurePack, { status: "ready" }>,
  forModel: AskModelPack,
  calls: Array<AskBilled>,
  clock: () => number = Date.now,
): Promise<AskModelEnded> {
  const deadline = clock() + ASK_MODEL_BUDGET_MS;
  const first = await tryOnce(model, pack, forModel, calls, clock, deadline, null);
  if (first.kind === "shown") {
    return { outcome: "shown", answer: first.answer, repair: null };
  }
  if (first.kind === "ended") {
    return { ...first.ended, repair: null };
  }
  if (deadline - clock() - ASK_REPAIR_MIN_REVIEW_MS < ASK_REPAIR_MIN_ANSWER_MS) {
    return { ...checkFailed(first.rule), repair: { kind: "skipped" } };
  }
  const repair: AskRepair = { kind: "tried", firstReason: first.rule };
  const second = await tryOnce(model, pack, forModel, calls, clock, deadline, first.rule);
  if (second.kind === "shown") {
    return { outcome: "shown", answer: second.answer, repair };
  }
  if (second.kind === "ended" && second.ended.outcome !== "check_failed") {
    // Busy, refused or cut off: the repair's own outcome and display code, as a first call's.
    return { ...second.ended, repair };
  }
  // Shown as the first try ended (check_failed), logged by the repair's own reason.
  return {
    ...checkFailed(second.kind === "broke" ? second.rule : second.ended.reason),
    repair,
  };
}

/** One answer, its shape and checks, then its review. */
async function tryOnce(
  model: AskModelClient,
  pack: Extract<AskFigurePack, { status: "ready" }>,
  forModel: AskModelPack,
  calls: Array<AskBilled>,
  clock: () => number,
  deadline: number,
  repair: AskRepairRule | null,
): Promise<AskTry> {
  let calling: AskModelId = ASK_ANSWER_MODEL;
  const reviewReserveMs = repair === null ? ASK_REVIEW_TIMEOUT_MS : ASK_REPAIR_MIN_REVIEW_MS;
  try {
    const written = await model.answer(forModel, {
      // The review's time stays free after the answer's: its full timeout, or on a repair the least it needs.
      timeoutMs: Math.min(ASK_ANSWER_TIMEOUT_MS, deadline - clock() - reviewReserveMs),
      repair,
    });
    calls.push(billed(written));
    if (written.kind === "refused") {
      return { kind: "ended", ended: { outcome: "refused", reason: "refusal", show: "refused" } };
    }
    if (written.kind !== "ok") {
      // Cut off at max tokens, or output that is not JSON.
      return { kind: "ended", ended: { outcome: "fallback", reason: written.kind, show: "error" } };
    }
    const answer = AskSavedAnswer.safeParse(written.value);
    if (!answer.success) {
      return { kind: "broke", rule: "shape" };
    }
    const check = checkAskAnswer(answer.data, pack);
    if (!check.ok) {
      // The rule only: `check.detail` quotes the model's text.
      return { kind: "broke", rule: check.reason };
    }
    calling = ASK_REVIEW_MODEL;
    const reviewed = await model.review(forModel, answer.data, {
      timeoutMs: Math.max(1, Math.min(ASK_REVIEW_TIMEOUT_MS, deadline - clock())),
    });
    calls.push(billed(reviewed));
    if (reviewed.kind !== "ok") {
      // Never shown unreviewed.
      return { kind: "ended", ended: checkFailed(`review_${reviewed.kind}`) };
    }
    const verdict = ReviewVerdict.safeParse(reviewed.value);
    if (!verdict.success) {
      return { kind: "ended", ended: checkFailed("review_shape") };
    }
    if (verdict.data.verdict === "veto") {
      return { kind: "broke", rule: `veto_${verdict.data.reason}` };
    }
    return { kind: "shown", answer: answer.data };
  } catch (error) {
    if (error instanceof AskModelBusyError) {
      // Overloaded or rate limited: refused before the model ran, so not billed.
      return { kind: "ended", ended: { outcome: "fallback", reason: "busy", show: "busy" } };
    }
    if (error instanceof AskCallStoppedError) {
      // Stopped before the call: nothing was sent, so nothing was billed.
      return {
        kind: "ended",
        ended: { outcome: "fallback", reason: error.reason, show: "error" },
      };
    }
    calls.push(unreported(calling));
    return {
      kind: "ended",
      ended: { outcome: "fallback", reason: askErrorName(error), show: "error" },
    };
  }
}
