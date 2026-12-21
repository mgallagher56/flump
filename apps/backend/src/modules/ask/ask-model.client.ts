import Anthropic, {
  OverloadedError,
  RateLimitError,
  ServiceUnavailableError,
} from "@anthropic-ai/sdk";
import type { AskSavedAnswer } from "@flump/api-contract";
import type { AskModelPack } from "@flump/finance-engine";
import { anthropicApiKey } from "../../config/ask.config";
import {
  ASK_ANSWER_MAX_TOKENS,
  ASK_ANSWER_MODEL,
  ASK_REVIEW_MAX_TOKENS,
  ASK_REVIEW_MODEL,
} from "./ask-cost";
import type { AskModelId, AskTokenUsage } from "./ask-cost";
import {
  ASK_ANSWER_SCHEMA,
  ASK_REVIEW_PROMPT,
  ASK_REVIEW_SCHEMA,
  ASK_SYSTEM_PROMPT,
  askRepairNote,
} from "./ask-prompts";
import type { AskRepairRule } from "./ask-prompts";

/**
 * How one model call ended, always with the tokens it was billed for. `value` is the parsed JSON
 * output, not yet checked against a schema; `unparsable` is output that is not JSON at all.
 */
export type AskModelCall =
  | { kind: "ok"; model: AskModelId; value: unknown; usage: AskTokenUsage }
  | { kind: "refused" | "max_tokens" | "unparsable"; model: AskModelId; usage: AskTokenUsage };

/**
 * How long a call may take, and for an answer, the rule the last answer broke when this is its one
 * repair try (null for the first answer). The caller works the timeout out from what is left of
 * ASK_MODEL_BUDGET_MS (askModelAndReview).
 */
export interface AskAnswerOptions {
  timeoutMs: number;
  repair: AskRepairRule | null;
}

/**
 * The model behind in-app AI questions, behind an interface so tests and CI use a fake and never
 * call Claude. `answer` writes the explanation; `review` is the second model's veto.
 * Implementations throw `AskModelBusyError` when the model is overloaded or rate limited, and any
 * other error for everything else; the service turns both into a fallback code, never a 500.
 */
export interface AskModelClient {
  answer(pack: AskModelPack, options: AskAnswerOptions): Promise<AskModelCall>;
  review(
    pack: AskModelPack,
    answer: AskSavedAnswer,
    options: { timeoutMs: number },
  ): Promise<AskModelCall>;
}

/**
 * Where the service gets the model client, per question. It reads the key from the same place, at
 * the same time, as the `ask` switch (`anthropicApiKey(process.env)`, config/ask.config.ts), so the
 * area being on and a client being there cannot disagree.
 */
export interface AskModelSource {
  /** The client for the key set now, or null without one. */
  current(): AskModelClient | null;
}

export const ASK_MODEL_SOURCE = Symbol("ASK_MODEL_SOURCE");

/** The model is overloaded or rate limiting Flump: the question answers `busy`. */
export class AskModelBusyError extends Error {
  constructor() {
    super("The model is busy");
    this.name = "AskModelBusyError";
  }
}

/**
 * Where inference runs: in the US, so no request is routed elsewhere. The SDK (1.20.0) takes it as
 * the top-level `inference_geo` request field.
 */
const ASK_INFERENCE_GEO = "us";

/**
 * Per call: long enough for a short answer at low effort, short enough that a page waits. With no
 * retries (below) a call never runs past its timeout. The model part of a question, answer then
 * review, and a repair try's answer and review if there is one, takes at most ASK_MODEL_BUDGET_MS:
 * askModelAndReview gives each call the least of its own timeout and the time left.
 */
export const ASK_ANSWER_TIMEOUT_MS = 20_000;
export const ASK_REVIEW_TIMEOUT_MS = 10_000;
export const ASK_MODEL_BUDGET_MS = ASK_ANSWER_TIMEOUT_MS + ASK_REVIEW_TIMEOUT_MS;

/**
 * No SDK retries: a retry after a timeout would double a call's time past the budget. A busy model
 * answers `busy` and the person can ask again; a saved answer then costs nothing.
 */
const ASK_MAX_RETRIES = 0;

/**
 * The answer call's user turn: the pack as JSON, and for a repair try a second text block naming
 * the rule the last answer broke (askRepairNote), never the answer itself.
 */
export function answerContent(
  pack: AskModelPack,
  repair: AskRepairRule | null,
): Anthropic.MessageParam["content"] {
  const json = JSON.stringify(pack);
  if (repair === null) {
    return json;
  }
  return [
    { type: "text", text: json },
    { type: "text", text: askRepairNote(repair) },
  ];
}

function usageOf(usage: Anthropic.Usage): AskTokenUsage {
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  };
}

/**
 * The structured output: the one text block, parsed. Output that is not JSON is `unparsable`, with
 * its usage, so a call that was billed is logged at its cost.
 */
export function outcomeOf(model: AskModelId, message: Anthropic.Message): AskModelCall {
  const usage = usageOf(message.usage);
  if (message.stop_reason === "refusal") {
    return { kind: "refused", model, usage };
  }
  if (message.stop_reason === "max_tokens") {
    return { kind: "max_tokens", model, usage };
  }
  const text = message.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  try {
    return { kind: "ok", model, value: JSON.parse(text) as unknown, usage };
  } catch {
    return { kind: "unparsable", model, usage };
  }
}

/**
 * The real source: a client for the key in `process.env`, read on every question and built again
 * only when the key changes.
 */
export class EnvAskModelSource implements AskModelSource {
  private built: { key: string; client: AskModelClient } | null = null;

  constructor(private readonly env: Record<string, string | undefined> = process.env) {}

  current(): AskModelClient | null {
    const key = anthropicApiKey(this.env);
    if (key === null) {
      return null;
    }
    if (this.built?.key !== key) {
      this.built = { key, client: new AnthropicAskModelClient(key) };
    }
    return this.built.client;
  }
}

/** The real client: the official Anthropic SDK. */
class AnthropicAskModelClient implements AskModelClient {
  private readonly client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, maxRetries: ASK_MAX_RETRIES });
  }

  answer(pack: AskModelPack, options: AskAnswerOptions): Promise<AskModelCall> {
    return this.call(ASK_ANSWER_MODEL, ASK_SYSTEM_PROMPT, answerContent(pack, options.repair), {
      schema: ASK_ANSWER_SCHEMA,
      maxTokens: ASK_ANSWER_MAX_TOKENS,
      timeout: options.timeoutMs,
    });
  }

  review(
    pack: AskModelPack,
    answer: AskSavedAnswer,
    options: { timeoutMs: number },
  ): Promise<AskModelCall> {
    return this.call(ASK_REVIEW_MODEL, ASK_REVIEW_PROMPT, JSON.stringify({ pack, answer }), {
      schema: ASK_REVIEW_SCHEMA,
      maxTokens: ASK_REVIEW_MAX_TOKENS,
      timeout: options.timeoutMs,
    });
  }

  private async call(
    model: AskModelId,
    system: string,
    content: Anthropic.MessageParam["content"],
    opts: {
      schema: Anthropic.Messages.JSONOutputFormat["schema"];
      maxTokens: number;
      timeout: number;
    },
  ): Promise<AskModelCall> {
    try {
      const message = await this.client.messages.create(
        {
          model,
          max_tokens: opts.maxTokens,
          // The fixed prompt is the cached prefix; the pack is the only thing that changes.
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content }],
          output_config: {
            effort: "low",
            format: { type: "json_schema", schema: opts.schema },
          },
          inference_geo: ASK_INFERENCE_GEO,
        },
        { timeout: opts.timeout },
      );
      return outcomeOf(model, message);
    } catch (error) {
      if (
        error instanceof RateLimitError ||
        error instanceof OverloadedError ||
        error instanceof ServiceUnavailableError
      ) {
        throw new AskModelBusyError();
      }
      throw error;
    }
  }
}
