import { createHash } from "node:crypto";
import {
  AskConsentRequest,
  AskRequest,
  AskSavedAnswer,
  issuesFromZodError,
} from "@flump/api-contract";
import type {
  AskFallbackReason,
  AskQuestionId,
  AskResponse,
  AskStatusResponse,
  ValidationIssue,
} from "@flump/api-contract";
import {
  ASK_QUESTIONS,
  askPackForModel,
  buildAskFigurePack,
  checkAskAnswer,
  fillAskAnswer,
} from "@flump/finance-engine";
import type { AskFigurePack, AskModelPack } from "@flump/finance-engine";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from "@nestjs/common";
import { z } from "zod";
import { londonDayStart, londonMonthWindow } from "../../billing/plan-windows";
import { PlanService } from "../../billing/plan.service";
import { askDailySpendCapMicroUsd } from "../../config/ask.config";
import { featureDisabledException } from "../../features/feature-gate.interceptor";
import { FeatureStatesService } from "../../features/feature-states.service";
import {
  ASK_ANSWER_MODEL,
  ASK_QUESTION_MAX_COST_MICRO_USD,
  ASK_REVIEW_MODEL,
  ASK_WORST_CALL_USAGE,
  askCallCostMicroUsd,
} from "./ask-cost";
import type { AskModelId, AskTokenUsage } from "./ask-cost";
import { ASK_MODEL_BUDGET_MS, ASK_MODEL_SOURCE, AskModelBusyError } from "./ask-model.client";
import type { AskModelCall, AskModelClient, AskModelSource } from "./ask-model.client";
import {
  ASK_ANSWER_SCHEMA,
  ASK_PROMPT_VERSION,
  ASK_REVIEW_PROMPT,
  ASK_REVIEW_REASONS,
  ASK_REVIEW_SCHEMA,
  ASK_SYSTEM_PROMPT,
} from "./ask-prompts";
import { ASK_SOURCES } from "./ask-sources";
import type { AskSourcesReader } from "./ask-sources";
import { ASK_STORAGE } from "./ask.store";
import type { AskReservation, AskStorage, AskUsageResult, AskWindow } from "./ask.store";

/** Questions one person may send to the model in a London day, whatever their outcome. */
export const ASK_DAILY_CAP = 10;

/**
 * A second click on a question already being answered waits for the first, then takes its saved
 * answer at no cost. It checks every ASK_IN_FLIGHT_POLL_MS, for at most the model budget and a
 * margin for settling; past that it answers `busy` (and is not charged).
 */
const ASK_IN_FLIGHT_POLL_MS = 250;
export const ASK_IN_FLIGHT_WAIT_MS = ASK_MODEL_BUDGET_MS + 5000;
/** Reserve, wait, look again: at most this many reservations for one question. */
const ASK_RESERVE_ATTEMPTS = 3;

/**
 * What a saved answer was written under: the version, the two models, the prompts and schemas.
 * Part of the figures hash, so changing any of them asks the model again instead of serving an
 * answer written under the old ones.
 */
export const ASK_ANSWER_WRITER = JSON.stringify([
  ASK_PROMPT_VERSION,
  ASK_ANSWER_MODEL,
  ASK_REVIEW_MODEL,
  ASK_SYSTEM_PROMPT,
  ASK_REVIEW_PROMPT,
  ASK_ANSWER_SCHEMA,
  ASK_REVIEW_SCHEMA,
]);

const askConsentRequiredException = () =>
  new ForbiddenException({
    code: "ask_consent_required",
    message: "Turn on AI answers to ask this question.",
  });

const ReviewVerdict = z.object({
  verdict: z.enum(["pass", "veto"]),
  reason: z.enum(ASK_REVIEW_REASONS),
});

type ReadyPack = Extract<AskFigurePack, { status: "ready" }>;

/** The 400 the contract interceptor gives, also given here so it holds with enforcement off. */
function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }
  const issues: Array<ValidationIssue> = issuesFromZodError(result.error).map((issue) => ({
    ...issue,
    path: `body.${issue.path}`,
  }));
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues,
  });
}

/**
 * SHA-256 of what wrote the answer (ASK_ANSWER_WRITER), a newline and the pack exactly as the
 * model sees it (keys already sorted by `askPackForModel`).
 */
export function askFiguresHash(pack: AskModelPack, writer: string = ASK_ANSWER_WRITER): string {
  return createHash("sha256")
    .update(`${writer}\n${JSON.stringify(pack)}`)
    .digest("hex");
}

/** The day after the month's last day, `YYYY-MM-DD`. */
function resetsOn(window: { endDate: string }): string {
  const [year, month] = window.endDate.split("-").map(Number);
  const nextYear = month === 12 ? (year ?? 0) + 1 : (year ?? 0);
  const nextMonth = month === 12 ? 1 : (month ?? 0) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
}

/**
 * What one model call was billed: its tokens and cost. A call that failed without reporting its
 * usage (a timeout, a dropped connection) is logged at no tokens and the worst cost it could have
 * had (ASK_WORST_CALL_USAGE), since it may have been billed anyway.
 */
interface Billed {
  usage: AskTokenUsage;
  costMicroUsd: number;
}

const NO_TOKENS: AskTokenUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

const billed = (call: AskModelCall): Billed => ({
  usage: call.usage,
  costMicroUsd: askCallCostMicroUsd(call.model, call.usage),
});

const unreported = (model: AskModelId): Billed => ({
  usage: NO_TOKENS,
  costMicroUsd: askCallCostMicroUsd(model, ASK_WORST_CALL_USAGE[model]),
});

/** Tokens and cost of every call one question made, summed. */
function totals(calls: ReadonlyArray<Billed>): Omit<AskUsageResult, "outcome" | "reason"> {
  return calls.reduce(
    (sum, c) => ({
      // Input logged is what was read at or above the full price: uncached and cache writes.
      inputTokens: sum.inputTokens + c.usage.inputTokens + c.usage.cacheWriteTokens,
      outputTokens: sum.outputTokens + c.usage.outputTokens,
      cacheReadTokens: sum.cacheReadTokens + c.usage.cacheReadTokens,
      costMicroUsd: sum.costMicroUsd + c.costMicroUsd,
    }),
    { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, costMicroUsd: 0 },
  );
}

/** An error's name only, cut to the reason column: an API error message can quote the request. */
function errorName(error: unknown): string {
  return (error instanceof Error ? error.name : "error").slice(0, 32);
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** How a model question ended: what is logged, and the fallback code if nothing is shown. */
type Ended =
  | { outcome: "shown"; answer: AskSavedAnswer }
  | { outcome: "fallback" | "refused" | "check_failed"; reason: string; show: AskFallbackReason };

/**
 * In-app AI questions (design 19 Dec 2026). Builds the figure pack from the person's saved data,
 * reuses a saved answer for the same figures, else asks the model, checks the answer
 * (finance-engine `checkAskAnswer`), has a second model review it and fills in Flump's own values.
 * Anything that goes wrong answers a fallback code; no model text ever leaves the server.
 */
@Injectable()
export class AskService {
  private readonly logger = new Logger(AskService.name);

  constructor(
    @Inject(ASK_STORAGE) private readonly store: AskStorage,
    @Inject(ASK_SOURCES) private readonly sources: AskSourcesReader,
    @Inject(ASK_MODEL_SOURCE) private readonly models: AskModelSource,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
    @Inject(PlanService) private readonly plans: Pick<PlanService, "allowance">,
  ) {}

  async status(userId: string, now: Date = new Date()): Promise<AskStatusResponse> {
    const month = londonMonthWindow(now);
    const [enabled, optedIn, used, limit] = await Promise.all([
      this.isAskOn(userId),
      this.store.isOptedIn(userId),
      this.store.monthUsed(userId, this.window(now)),
      this.plans.allowance(userId, "ai_questions_per_month", now),
    ]);
    return { enabled, optedIn, used, limit, resetsOn: resetsOn(month) };
  }

  /** Turning on needs the area on; turning off always works and deletes every saved answer. */
  async setConsent(userId: string, body: unknown, now: Date = new Date()) {
    const { enabled } = parseOrThrow(AskConsentRequest, body);
    if (enabled && !(await this.isAskOn(userId))) {
      throw featureDisabledException();
    }
    await this.store.setOptedIn(userId, enabled);
    return this.status(userId, now);
  }

  async ask(userId: string, body: unknown, now: Date = new Date()): Promise<AskResponse> {
    const { questionId } = parseOrThrow(AskRequest, body);
    // The route's own flag is checked by FeatureGateInterceptor; checked again here with the
    // question's own area, so a question never shows for an area that is off.
    const area = ASK_QUESTIONS[questionId].area;
    const [askOn, areaOn] = await Promise.all([
      this.isAskOn(userId),
      this.features.isEnabled(area, userId),
    ]);
    if (!askOn || !areaOn) {
      throw featureDisabledException();
    }
    if (!(await this.store.isOptedIn(userId))) {
      throw askConsentRequiredException();
    }

    const pack = buildAskFigurePack(questionId, await this.sources.read(userId, now));
    if (pack.status === "missing") {
      return { status: "missing", questionId, missing: pack.missing, notice: pack.notice ?? null };
    }
    const forModel = askPackForModel(pack);
    const hash = askFiguresHash(forModel);
    const window = this.window(now);
    const limit = await this.plans.allowance(userId, "ai_questions_per_month", now);

    const answered = (answer: AskSavedAnswer, used: number): AskResponse => ({
      status: "answer",
      questionId,
      blocks: fillAskAnswer(answer, pack),
      saved: true,
      remaining: Math.max(0, limit - used),
    });

    const saved = await this.savedAnswer(userId, questionId, hash, pack);
    if (saved) {
      return answered(saved, await this.store.monthUsed(userId, window));
    }

    // The `ask` switch (isAskEnvEnabled) and this source both read anthropicApiKey(process.env),
    // per question, so this is null only if the key was removed since the switch was checked.
    const model = this.models.current();
    if (!model) {
      return { status: "fallback", questionId, reason: "error" };
    }
    const reservation = await this.reserveOrWait(userId, questionId, hash, pack, window, limit);
    switch (reservation.kind) {
      case "saved":
        return answered(reservation.answer, await this.store.monthUsed(userId, window));
      case "in_flight":
      case "answered":
        return { status: "fallback", questionId, reason: "busy" };
      case "monthly_limit":
        return {
          status: "limit_reached",
          questionId,
          resetsOn: resetsOn(londonMonthWindow(now)),
        };
      case "daily_cap":
        return { status: "fallback", questionId, reason: "limit" };
      case "spend_cap":
        return { status: "fallback", questionId, reason: "busy" };
      case "reserved":
        break;
    }

    const calls: Array<Billed> = [];
    let settled = false;
    try {
      const ended = await this.askModel(model, pack, forModel, calls);
      const result: AskUsageResult = {
        ...totals(calls),
        outcome: ended.outcome,
        reason: ended.outcome === "shown" ? null : ended.reason,
      };
      if (ended.outcome !== "shown") {
        await this.store.finish(reservation.id, result, null);
        settled = true;
        // Codes only: never the model's text.
        this.logger.log(`ask ${questionId} ${ended.outcome} ${ended.reason}`);
        return { status: "fallback", questionId, reason: ended.show };
      }
      const blocks = fillAskAnswer(ended.answer, pack);
      await this.store.finish(reservation.id, result, {
        userId,
        questionId,
        hash,
        answer: ended.answer,
      });
      settled = true;
      return {
        status: "answer",
        questionId,
        blocks,
        saved: false,
        remaining: Math.max(0, limit - reservation.used - 1),
      };
    } catch (error) {
      // Saving or settling failed: no 500, and nothing shown that was not saved and logged.
      this.logger.warn(`ask ${questionId} not settled ${errorName(error)}`);
      return { status: "fallback", questionId, reason: "error" };
    } finally {
      if (!settled) {
        // Try once more without the answer; if that fails too, the row goes stale and stops
        // counting (ASK_PENDING_STALE_MINUTES), keeping its hold in the spend breaker.
        await this.store
          .finish(
            reservation.id,
            { ...totals(calls), outcome: "fallback", reason: "unsettled" },
            null,
          )
          .catch((error: unknown) => {
            this.logger.warn(`ask ${questionId} left pending ${errorName(error)}`);
          });
      }
    }
  }

  /** Whether the `ask` area is on for the caller (flag and server switch). */
  private isAskOn(userId: string): Promise<boolean> {
    return this.features.isEnabled("ask", userId);
  }

  private window(now: Date): AskWindow {
    const month = londonMonthWindow(now);
    return { monthKey: month.monthKey, dayStart: londonDayStart(now) };
  }

  /**
   * Holds a place for the question. When the same person is already asking it (a second click),
   * waits for that one and takes its saved answer at no cost; if it saved none (it fell back, or
   * the figures differ), reserves again.
   */
  private async reserveOrWait(
    userId: string,
    questionId: AskQuestionId,
    hash: string,
    pack: ReadyPack,
    window: AskWindow,
    limit: number,
  ): Promise<AskReservation | { kind: "saved"; answer: AskSavedAnswer }> {
    let reservation: AskReservation = { kind: "in_flight" };
    for (let attempt = 0; attempt < ASK_RESERVE_ATTEMPTS; attempt++) {
      reservation = await this.store.reserve(userId, questionId, hash, window, {
        monthly: limit,
        daily: ASK_DAILY_CAP,
        spendMicroUsd: askDailySpendCapMicroUsd(process.env),
        holdMicroUsd: ASK_QUESTION_MAX_COST_MICRO_USD,
      });
      if (reservation.kind !== "in_flight" && reservation.kind !== "answered") {
        return reservation;
      }
      if (reservation.kind === "in_flight") {
        await this.waitWhileInFlight(userId, questionId);
      }
      const saved = await this.savedAnswer(userId, questionId, hash, pack);
      if (saved) {
        return { kind: "saved", answer: saved };
      }
    }
    return reservation;
  }

  /** Waits until the person's question in flight finishes, at most ASK_IN_FLIGHT_WAIT_MS. */
  private async waitWhileInFlight(userId: string, questionId: AskQuestionId): Promise<void> {
    const deadline = Date.now() + ASK_IN_FLIGHT_WAIT_MS;
    while (Date.now() < deadline) {
      await sleep(ASK_IN_FLIGHT_POLL_MS);
      if (!(await this.store.inFlight(userId, questionId))) {
        return;
      }
    }
  }

  /**
   * A saved answer for these figures, checked again (the checks may have grown since it was
   * saved). One that no longer passes is deleted, and the question goes to the model.
   */
  private async savedAnswer(
    userId: string,
    questionId: AskQuestionId,
    hash: string,
    pack: ReadyPack,
  ): Promise<AskSavedAnswer | null> {
    const found = await this.store.findAnswer(userId, questionId, hash);
    if (found === null) {
      return null;
    }
    if (found !== "unreadable" && checkAskAnswer(found, pack).ok) {
      return found;
    }
    await this.store.deleteAnswer(userId, questionId, hash);
    return null;
  }

  /** The two model calls and the checks between them. Every call made is pushed to `calls`. */
  private async askModel(
    model: AskModelClient,
    pack: ReadyPack,
    forModel: AskModelPack,
    calls: Array<Billed>,
  ): Promise<Ended> {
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
      return { outcome: "fallback", reason: errorName(error), show: "error" };
    }
  }
}
