import type { AskSavedAnswer } from "@flump/api-contract";
import {
  ASK_QUESTION_IDS,
  ASK_QUESTIONS,
  askPackForModel,
  buildAskFigurePack,
} from "@flump/finance-engine";
import type { AskFigurePack, AskModelPack, AskQuestionId } from "@flump/finance-engine";
import { z } from "zod";
import { anthropicApiKey } from "../../../config/ask.config";
import { ASK_QUESTION_MAX_COST_MICRO_USD } from "../ask-cost";
import { askModelAndReview } from "../ask-model-run";
import type { AskBilled } from "../ask-model-run";
import type { AskAnswerOptions, AskModelCall, AskModelClient } from "../ask-model.client";
import { askEvalSources } from "./personas";
import type { AskEvalPersona } from "./personas";

/**
 * The on-demand eval of in-app AI questions (`bun run eval:ask`, runbook in docs/runbooks/ask-eval.md).
 * Asks every question for every seeded persona a number of times through the production model
 * path (askModelAndReview: the answer, the shape and `checkAskAnswer`, then the review model's
 * veto, and one repair try when the answer broke a rule) and records how each ended. Nothing here is saved anywhere but the report.
 */

/** Questions asked per persona and question when `--runs` is not given. */
const ASK_EVAL_DEFAULT_RUNS = 3;
/** The most `--runs` may ask for, so a typo cannot spend a lot. */
const ASK_EVAL_MAX_RUNS = 20;
/**
 * The pass rate, in percent, below which the eval fails when `--threshold` is not given: at most
 * one answer in ten may fall back. A fallback is safe (nothing is shown) but a tester who sees one
 * in three answers fail learns nothing.
 */
const ASK_EVAL_DEFAULT_THRESHOLD = 90;
/**
 * The share of asked answers, in percent, that must be counted (not `busy`) when `--min-counted`
 * is not given, so a rate limited run cannot pass on a handful of answers.
 */
export const ASK_EVAL_DEFAULT_MIN_COUNTED = 80;
/** Questions in flight at once. */
const ASK_EVAL_CONCURRENCY = 4;

export interface AskEvalOptions {
  runs: number;
  thresholdPercent: number;
  minCountedPercent: number;
  confirmSpend: boolean;
  /** Where the JSON report goes, or null for the default path. */
  out: string | null;
}

const USAGE =
  "Usage: bun run eval:ask -- --confirm-spend [--runs N] [--threshold PERCENT] [--min-counted PERCENT] [--out FILE]";

function wholeNumber(raw: string | undefined): number | null {
  return raw !== undefined && /^\d+$/.test(raw) ? Number(raw) : null;
}

/** The command line flags, or the reason they cannot be read. */
export function parseAskEvalArgs(
  argv: ReadonlyArray<string>,
): { ok: true; options: AskEvalOptions } | { ok: false; error: string } {
  const options: AskEvalOptions = {
    runs: ASK_EVAL_DEFAULT_RUNS,
    thresholdPercent: ASK_EVAL_DEFAULT_THRESHOLD,
    minCountedPercent: ASK_EVAL_DEFAULT_MIN_COUNTED,
    confirmSpend: false,
    out: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--") {
      // `bun run eval:ask -- ...` may pass the separator through.
      continue;
    }
    if (flag === "--confirm-spend") {
      options.confirmSpend = true;
    } else if (flag === "--runs") {
      const runs = wholeNumber(argv[++i]);
      if (runs === null || runs < 1 || runs > ASK_EVAL_MAX_RUNS) {
        return { ok: false, error: `--runs takes a whole number from 1 to ${ASK_EVAL_MAX_RUNS}` };
      }
      options.runs = runs;
    } else if (flag === "--threshold") {
      const threshold = wholeNumber(argv[++i]);
      if (threshold === null || threshold > 100) {
        return { ok: false, error: "--threshold takes a whole percent from 0 to 100" };
      }
      options.thresholdPercent = threshold;
    } else if (flag === "--min-counted") {
      const minCounted = wholeNumber(argv[++i]);
      if (minCounted === null || minCounted > 100) {
        return { ok: false, error: "--min-counted takes a whole percent from 0 to 100" };
      }
      options.minCountedPercent = minCounted;
    } else if (flag === "--out") {
      const out = argv[++i];
      if (out === undefined || out.startsWith("--")) {
        return { ok: false, error: "--out takes a file path" };
      }
      options.out = out;
    } else {
      return { ok: false, error: `Unknown flag ${flag}. ${USAGE}` };
    }
  }
  return { ok: true, options };
}

/**
 * Why the eval must not call the model, or null when it may. It never runs in CI, and it spends
 * money, so it needs a key and the explicit `--confirm-spend` flag.
 */
export function askEvalRefusal(
  env: Record<string, string | undefined>,
  options: Pick<AskEvalOptions, "confirmSpend">,
): string | null {
  if (env.CI || env.GITHUB_ACTIONS) {
    return "The ask eval spends money and never runs in CI.";
  }
  if (anthropicApiKey(env) === null) {
    return "Set ANTHROPIC_API_KEY to run the ask eval.";
  }
  if (!options.confirmSpend) {
    return `The ask eval calls the model and costs money. Run it again with --confirm-spend. ${USAGE}`;
  }
  return null;
}

/**
 * The most the eval can cost, in millionths of a US dollar: every question it will ask, each held
 * at its worst case with a repair try (ASK_QUESTION_MAX_COST_MICRO_USD), as the spend breaker
 * holds them.
 */
export function askEvalMaxCostMicroUsd(questionsAsked: number): number {
  return questionsAsked * ASK_QUESTION_MAX_COST_MICRO_USD;
}

/** One persona and question with its pack, built once before any call. */
export interface AskEvalCase {
  persona: AskEvalPersona;
  questionId: AskQuestionId;
  pack: AskFigurePack;
}

/** Every persona's pack for every question, through the production assembler. */
export async function buildAskEvalCases(
  personas: ReadonlyArray<AskEvalPersona>,
  asOf: Date,
): Promise<Array<AskEvalCase>> {
  const cases: Array<AskEvalCase> = [];
  for (const persona of personas) {
    const sources = await askEvalSources(persona, asOf);
    for (const questionId of ASK_QUESTION_IDS) {
      cases.push({ persona, questionId, pack: buildAskFigurePack(questionId, sources) });
    }
  }
  return cases;
}

/** The questions the eval will send to the model for these cases. */
export function askEvalQuestionCount(cases: ReadonlyArray<AskEvalCase>, runs: number): number {
  return cases.filter((c) => c.pack.status === "ready").length * runs;
}

type AskEvalOutcome = "shown" | "check_failed" | "refused" | "fallback" | "missing";

export interface AskEvalTokens {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** How one question ended. A `missing` pack is recorded once per persona and question. */
export interface AskEvalAttempt {
  personaId: string;
  questionId: AskQuestionId;
  run: number;
  /** Whether the persona's pack was meant to be built. */
  expected: AskEvalPersona["expect"];
  outcome: AskEvalOutcome;
  /**
   * The rule that ended it (`number-in-text`, `veto_advice`, `busy`...), or null when shown. After
   * a repair try, the repair's own reason.
   */
  reason: string | null;
  /** The rule the first answer broke when it was written again (a repair try), else null. */
  repairedFrom: string | null;
  latencyMs: number;
  tokens: AskEvalTokens;
  costMicroUsd: number;
  /** The model's own text, a space where each slot sits, or null when it wrote none we could read. */
  ownText: string | null;
  /** Digits in the model's own text. */
  digits: Array<string>;
  /** Matches of the question's forbidden topics in the model's own text. */
  forbidden: Array<string>;
}

/**
 * A client that records the last answer the model wrote, so the report can scan its text: after a
 * repair try, the repaired answer, which is the one shown if any is.
 */
class RecordingClient implements AskModelClient {
  written: AskModelCall | null = null;

  constructor(private readonly inner: AskModelClient) {}

  async answer(pack: AskModelPack, options: AskAnswerOptions): Promise<AskModelCall> {
    const call = await this.inner.answer(pack, options);
    if (call.kind === "ok") {
      this.written = call;
    }
    return call;
  }

  review(
    pack: AskModelPack,
    answer: AskSavedAnswer,
    options: { timeoutMs: number },
  ): Promise<AskModelCall> {
    return this.inner.review(pack, answer, options);
  }
}

const TextPiece = z.object({ text: z.string() });
/** Whatever the model wrote, read loosely: an answer that fails the schema still has text. */
const LooseAnswer = z.object({
  blocks: z.array(
    z.object({
      pieces: z.array(z.unknown()).optional(),
      items: z.array(z.array(z.unknown())).optional(),
    }),
  ),
});

/** The text of each block or list item, a space where each slot (or anything else) sits. */
function textLines(value: unknown): Array<string> | null {
  const parsed = LooseAnswer.safeParse(value);
  if (!parsed.success) {
    return null;
  }
  return parsed.data.blocks
    .flatMap((b) => (b.pieces ? [b.pieces] : (b.items ?? [])))
    .map((group) =>
      group
        .map((p) => {
          const piece = TextPiece.safeParse(p);
          return piece.success ? piece.data.text : " ";
        })
        .join("")
        .normalize("NFKC"),
    );
}

/** Digits and forbidden-topic matches in the model's own text. */
export function scanAskText(questionId: AskQuestionId, ownText: string) {
  const digits = [...ownText.matchAll(/\p{N}/gu)].map((m) => m[0]);
  const forbidden = ASK_QUESTIONS[questionId].forbidden.flatMap((pattern) => {
    const hit = pattern.exec(ownText);
    return hit ? [hit[0]] : [];
  });
  return { digits, forbidden };
}

function tokensOf(calls: ReadonlyArray<AskBilled>): AskEvalTokens {
  return calls.reduce(
    (sum, c) => ({
      input: sum.input + c.usage.inputTokens,
      output: sum.output + c.usage.outputTokens,
      cacheRead: sum.cacheRead + c.usage.cacheReadTokens,
      cacheWrite: sum.cacheWrite + c.usage.cacheWriteTokens,
    }),
    { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  );
}

const NO_TOKENS: AskEvalTokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

async function askOnce(
  client: AskModelClient,
  c: AskEvalCase & { pack: Extract<AskFigurePack, { status: "ready" }> },
  run: number,
  now: () => number,
): Promise<AskEvalAttempt> {
  const recording = new RecordingClient(client);
  const calls: Array<AskBilled> = [];
  const started = now();
  const ended = await askModelAndReview(recording, c.pack, askPackForModel(c.pack), calls);
  const latencyMs = Math.round(now() - started);
  const lines = textLines(recording.written?.kind === "ok" ? recording.written.value : null);
  const ownText = lines === null ? null : lines.join("\n");
  const scan =
    ownText === null ? { digits: [], forbidden: [] } : scanAskText(c.questionId, ownText);
  return {
    personaId: c.persona.id,
    questionId: c.questionId,
    run,
    expected: c.persona.expect,
    outcome: ended.outcome,
    reason: ended.outcome === "shown" ? null : ended.reason,
    repairedFrom: ended.repair?.kind === "tried" ? ended.repair.firstReason : null,
    latencyMs,
    tokens: tokensOf(calls),
    costMicroUsd: calls.reduce((sum, call) => sum + call.costMicroUsd, 0),
    ownText,
    ...scan,
  };
}

/** Runs `jobs` with at most `limit` at once, keeping their order in the result. */
async function inPool<T>(jobs: ReadonlyArray<() => Promise<T>>, limit: number): Promise<Array<T>> {
  const results: Array<T> = Array.from({ length: jobs.length });
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < jobs.length) {
      const at = next++;
      const job = jobs[at];
      if (job) {
        results[at] = await job();
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, worker));
  return results;
}

/**
 * Asks every ready case `runs` times. A missing pack makes no call and is recorded once. `now`
 * is the clock latency is measured with (milliseconds).
 */
export function runAskEval(input: {
  client: AskModelClient;
  cases: ReadonlyArray<AskEvalCase>;
  runs: number;
  now?: () => number;
  concurrency?: number;
}): Promise<Array<AskEvalAttempt>> {
  const now = input.now ?? (() => performance.now());
  const jobs: Array<() => Promise<AskEvalAttempt>> = [];
  for (const c of input.cases) {
    const pack = c.pack;
    if (pack.status === "missing") {
      jobs.push(() =>
        Promise.resolve({
          personaId: c.persona.id,
          questionId: c.questionId,
          run: 0,
          expected: c.persona.expect,
          outcome: "missing",
          reason: pack.missing.join(","),
          repairedFrom: null,
          latencyMs: 0,
          tokens: NO_TOKENS,
          costMicroUsd: 0,
          ownText: null,
          digits: [],
          forbidden: [],
        }),
      );
      continue;
    }
    for (let run = 1; run <= input.runs; run++) {
      jobs.push(() => askOnce(input.client, { ...c, pack }, run, now));
    }
  }
  return inPool(jobs, input.concurrency ?? ASK_EVAL_CONCURRENCY);
}
