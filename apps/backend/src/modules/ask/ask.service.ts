import { createHash } from "node:crypto";
import {
  AskConsentRequest,
  AskRequest,
  AskSavedAnswer,
  issuesFromZodError,
} from "@flump/api-contract";
import type {
  AiDataSet,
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
  ConflictException,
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
  aiDataAccessRequiredException,
  AiDataAccessService,
} from "../ai-data-access/ai-data-access.service";
import { ASK_ANSWER_MODEL, ASK_QUESTION_MAX_COST_MICRO_USD, ASK_REVIEW_MODEL } from "./ask-cost";
import { ASK_QUESTION_DATA_SETS, askDataSetsNeeded } from "./ask-data-sets";
import {
  ASK_ACCESS_CLOSED,
  ASK_ACCESS_UNREAD,
  AskCallStoppedError,
  askErrorName,
  askModelAndReview,
  askUsageReason,
} from "./ask-model-run";
import type { AskBilled } from "./ask-model-run";
import { ASK_MODEL_BUDGET_MS, ASK_MODEL_SOURCE } from "./ask-model.client";
import type { AskModelClient, AskModelSource } from "./ask-model.client";
import {
  ASK_ANSWER_SCHEMA,
  ASK_PROMPT_VERSION,
  ASK_REPAIR_NOTES,
  ASK_REVIEW_PROMPT,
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
 * What a saved answer was written under: the version, the two models, the prompts, the repair
 * notes and the schemas.
 * Part of the figures hash, so changing any of them asks the model again instead of serving an
 * answer written under the old ones.
 */
export const ASK_ANSWER_WRITER = JSON.stringify([
  ASK_PROMPT_VERSION,
  ASK_ANSWER_MODEL,
  ASK_REVIEW_MODEL,
  ASK_SYSTEM_PROMPT,
  ASK_REVIEW_PROMPT,
  ASK_REPAIR_NOTES,
  ASK_ANSWER_SCHEMA,
  ASK_REVIEW_SCHEMA,
]);

const askConsentRequiredException = () =>
  new ForbiddenException({
    code: "ask_consent_required",
    message: "Turn on AI answers to ask this question.",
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

/** Tokens and cost of every call one question made, summed. */
function totals(calls: ReadonlyArray<AskBilled>): Omit<AskUsageResult, "outcome" | "reason"> {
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

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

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
    @Inject(AiDataAccessService)
    private readonly aiDataAccess: Pick<AiDataAccessService, "enabledSets">,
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

  /**
   * Turning on needs the area on and at least one data set shared with AI (409
   * `ai_data_access_required` otherwise); turning off always works and deletes every saved answer.
   */
  async setConsent(userId: string, body: unknown, now: Date = new Date()) {
    const { enabled } = parseOrThrow(AskConsentRequest, body);
    if (enabled && !(await this.isAskOn(userId))) {
      throw featureDisabledException();
    }
    if (enabled && (await this.aiDataAccess.enabledSets(userId)).length === 0) {
      throw aiDataAccessRequiredException();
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
    // AI data access: the question's figures go to the model only while every set they come
    // from is shared (fail closed). Checked before any figure is read, then again below for the
    // sets this person's own budget lines read.
    await this.assertShared(userId, ASK_QUESTION_DATA_SETS[questionId]);

    const sources = await this.sources.read(userId, now);
    const needed = askDataSetsNeeded(questionId, sources.picture);
    await this.assertShared(userId, needed);
    const pack = buildAskFigurePack(questionId, sources);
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
        // It waited for another request, so the choice may have changed since.
        await this.assertShared(userId, needed);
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

    const calls: Array<AskBilled> = [];
    let settled = false;
    try {
      const ended = await askModelAndReview(
        this.whileShared(model, userId, needed),
        pack,
        forModel,
        calls,
      );
      if (ended.outcome === "shown" && !(await this.isShared(userId, needed))) {
        // Switched off during the last call: the answer is neither saved nor shown.
        await this.store.finish(
          reservation.id,
          { ...totals(calls), outcome: "fallback", reason: ASK_ACCESS_CLOSED },
          null,
        );
        settled = true;
        this.logger.log(`ask ${questionId} fallback ${ASK_ACCESS_CLOSED}`);
        throw aiDataAccessRequiredException();
      }
      const result: AskUsageResult = {
        ...totals(calls),
        outcome: ended.outcome,
        reason: askUsageReason(ended),
      };
      if (ended.repair !== null) {
        // Rule codes only: never the model's text.
        const first = ended.repair.kind === "tried" ? ended.repair.firstReason : "no time";
        this.logger.log(`ask ${questionId} repair ${ended.repair.kind} ${first} ${ended.outcome}`);
      }
      if (ended.outcome !== "shown") {
        await this.store.finish(reservation.id, result, null);
        settled = true;
        // Codes only: never the model's text.
        this.logger.log(`ask ${questionId} ${ended.outcome} ${ended.reason}`);
        if (ended.reason === ASK_ACCESS_CLOSED) {
          throw aiDataAccessRequiredException();
        }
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
      if (error instanceof ConflictException) {
        throw error;
      }
      // Saving or settling failed: no 500, and nothing shown that was not saved and logged.
      this.logger.warn(`ask ${questionId} not settled ${askErrorName(error)}`);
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
            this.logger.warn(`ask ${questionId} left pending ${askErrorName(error)}`);
          });
      }
    }
  }

  /** Whether the `ask` area is on for the caller (flag and server switch). */
  private isAskOn(userId: string): Promise<boolean> {
    return this.features.isEnabled("ask", userId);
  }

  /** Refuses with 409 `ai_data_access_required` unless every one of these sets is shared now. */
  private async assertShared(userId: string, needed: ReadonlyArray<AiDataSet>): Promise<void> {
    if (!(await this.isShared(userId, needed))) {
      throw aiDataAccessRequiredException();
    }
  }

  private async isShared(userId: string, needed: ReadonlyArray<AiDataSet>): Promise<boolean> {
    const shared = await this.aiDataAccess.enabledSets(userId);
    return needed.every((set) => shared.includes(set));
  }

  /**
   * The model, reading the person's choice again before every call. A question can wait for
   * another and be written twice, so a set switched off meanwhile stops the next call.
   */
  private whileShared(
    model: AskModelClient,
    userId: string,
    needed: ReadonlyArray<AiDataSet>,
  ): AskModelClient {
    const check = async () => {
      const shared = await this.isShared(userId, needed).catch(() => {
        throw new AskCallStoppedError(ASK_ACCESS_UNREAD);
      });
      if (!shared) {
        throw new AskCallStoppedError(ASK_ACCESS_CLOSED);
      }
    };
    return {
      answer: async (...args) => {
        await check();
        return model.answer(...args);
      },
      review: async (...args) => {
        await check();
        return model.review(...args);
      },
    };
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
}
