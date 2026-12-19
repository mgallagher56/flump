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
import { askCallCostMicroUsd } from "./ask-cost";
import { ASK_MODEL_CLIENT, AskModelBusyError } from "./ask-model.client";
import type { AskModelCall, AskModelClient } from "./ask-model.client";
import { ASK_REVIEW_REASONS } from "./ask-prompts";
import { ASK_SOURCES } from "./ask-sources";
import type { AskSourcesReader } from "./ask-sources";
import { ASK_STORAGE } from "./ask.store";
import type { AskStorage, AskUsageResult, AskWindow } from "./ask.store";

/** Questions one person may send to the model in a London day, whatever their outcome. */
export const ASK_DAILY_CAP = 10;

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

/** SHA-256 of the pack exactly as the model sees it (keys already sorted by `askPackForModel`). */
function askFiguresHash(pack: AskModelPack): string {
  return createHash("sha256").update(JSON.stringify(pack)).digest("hex");
}

/** The day after the month's last day, `YYYY-MM-DD`. */
function resetsOn(window: { endDate: string }): string {
  const [year, month] = window.endDate.split("-").map(Number);
  const nextYear = month === 12 ? (year ?? 0) + 1 : (year ?? 0);
  const nextMonth = month === 12 ? 1 : (month ?? 0) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
}

/** Tokens and cost of every call one question made, summed. */
function totals(calls: ReadonlyArray<AskModelCall>): Omit<AskUsageResult, "outcome" | "reason"> {
  return calls.reduce(
    (sum, c) => ({
      // Input logged is what was read at or above the full price: uncached and cache writes.
      inputTokens: sum.inputTokens + c.usage.inputTokens + c.usage.cacheWriteTokens,
      outputTokens: sum.outputTokens + c.usage.outputTokens,
      cacheReadTokens: sum.cacheReadTokens + c.usage.cacheReadTokens,
      costMicroUsd: sum.costMicroUsd + askCallCostMicroUsd(c.model, c.usage),
    }),
    { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, costMicroUsd: 0 },
  );
}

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
    @Inject(ASK_MODEL_CLIENT) private readonly model: AskModelClient | null,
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

    const saved = await this.savedAnswer(userId, questionId, hash, pack);
    if (saved) {
      const used = await this.store.monthUsed(userId, window);
      return {
        status: "answer",
        questionId,
        blocks: fillAskAnswer(saved, pack),
        saved: true,
        remaining: Math.max(0, limit - used),
      };
    }

    const model = this.model;
    if (!model) {
      // No key: the area reports itself off (ask.config.ts), so this is only reached in a race.
      return { status: "fallback", questionId, reason: "error" };
    }
    const reservation = await this.store.reserve(userId, questionId, window, {
      monthly: limit,
      daily: ASK_DAILY_CAP,
      spendMicroUsd: askDailySpendCapMicroUsd(process.env),
    });
    switch (reservation.kind) {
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

    const calls: Array<AskModelCall> = [];
    const ended = await this.askModel(model, pack, forModel, calls);
    await this.store.finish(reservation.id, {
      ...totals(calls),
      outcome: ended.outcome,
      reason: ended.outcome === "shown" ? null : ended.reason,
    });
    if (ended.outcome !== "shown") {
      // Codes only: never the model's text.
      this.logger.log(`ask ${questionId} ${ended.outcome} ${ended.reason}`);
      return { status: "fallback", questionId, reason: ended.show };
    }
    await this.store.saveAnswer(userId, questionId, hash, ended.answer);
    return {
      status: "answer",
      questionId,
      blocks: fillAskAnswer(ended.answer, pack),
      saved: false,
      remaining: Math.max(0, limit - reservation.used - 1),
    };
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
    calls: Array<AskModelCall>,
  ): Promise<Ended> {
    try {
      const written = await model.answer(forModel);
      calls.push(written);
      if (written.kind === "refused") {
        return { outcome: "refused", reason: "refusal", show: "refused" };
      }
      if (written.kind === "max_tokens") {
        return { outcome: "fallback", reason: "max_tokens", show: "error" };
      }
      const answer = AskSavedAnswer.safeParse(written.value);
      if (!answer.success) {
        return { outcome: "check_failed", reason: "shape", show: "check_failed" };
      }
      const check = checkAskAnswer(answer.data, pack);
      if (!check.ok) {
        return { outcome: "check_failed", reason: check.reason, show: "check_failed" };
      }
      const reviewed = await model.review(forModel, answer.data);
      calls.push(reviewed);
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
        return { outcome: "fallback", reason: "busy", show: "busy" };
      }
      // The error's name only: an API error message can quote the request.
      const name = error instanceof Error ? error.name : "error";
      return { outcome: "fallback", reason: name.slice(0, 32), show: "error" };
    }
  }
}
