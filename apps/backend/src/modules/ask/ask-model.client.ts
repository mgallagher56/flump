import Anthropic, {
  OverloadedError,
  RateLimitError,
  ServiceUnavailableError,
} from "@anthropic-ai/sdk";
import type { AskSavedAnswer } from "@flump/api-contract";
import type { AskModelPack } from "@flump/finance-engine";
import { ASK_ANSWER_MODEL, ASK_REVIEW_MODEL } from "./ask-cost";
import type { AskModelId, AskTokenUsage } from "./ask-cost";
import {
  ASK_ANSWER_SCHEMA,
  ASK_REVIEW_PROMPT,
  ASK_REVIEW_SCHEMA,
  ASK_SYSTEM_PROMPT,
} from "./ask-prompts";

/** How one model call ended. `value` is the parsed JSON output, not yet checked against a schema. */
export type AskModelCall =
  | { kind: "ok"; model: AskModelId; value: unknown; usage: AskTokenUsage }
  | { kind: "refused"; model: AskModelId; usage: AskTokenUsage }
  | { kind: "max_tokens"; model: AskModelId; usage: AskTokenUsage };

/**
 * The model behind in-app AI questions, behind an interface so tests and CI use a fake and never
 * call Claude. `answer` writes the explanation; `review` is the second model's veto.
 * Implementations throw `AskModelBusyError` when the model is overloaded or rate limited, and any
 * other error for everything else; the service turns both into a fallback code, never a 500.
 */
export interface AskModelClient {
  answer(pack: AskModelPack): Promise<AskModelCall>;
  review(pack: AskModelPack, answer: AskSavedAnswer): Promise<AskModelCall>;
}

export const ASK_MODEL_CLIENT = Symbol("ASK_MODEL_CLIENT");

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

/** Per call: long enough for a short answer at low effort, short enough that a page waits. */
const ASK_ANSWER_TIMEOUT_MS = 30_000;
const ASK_REVIEW_TIMEOUT_MS = 15_000;
const ANSWER_MAX_TOKENS = 4096;
const REVIEW_MAX_TOKENS = 1024;

function usageOf(usage: Anthropic.Usage): AskTokenUsage {
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  };
}

/** The structured output: the one text block, parsed. A parse failure throws (`error`). */
function outcomeOf(model: AskModelId, message: Anthropic.Message): AskModelCall {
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
  return { kind: "ok", model, value: JSON.parse(text) as unknown, usage };
}

/** The real client: the official Anthropic SDK. Built only when ANTHROPIC_API_KEY is set. */
export class AnthropicAskModelClient implements AskModelClient {
  private readonly client: Anthropic;

  constructor(apiKey: string) {
    // One retry: a question waits on this, and a second failure answers `busy` or `error`.
    this.client = new Anthropic({ apiKey, maxRetries: 1 });
  }

  answer(pack: AskModelPack): Promise<AskModelCall> {
    return this.call(ASK_ANSWER_MODEL, ASK_SYSTEM_PROMPT, JSON.stringify(pack), {
      schema: ASK_ANSWER_SCHEMA,
      maxTokens: ANSWER_MAX_TOKENS,
      timeout: ASK_ANSWER_TIMEOUT_MS,
    });
  }

  review(pack: AskModelPack, answer: AskSavedAnswer): Promise<AskModelCall> {
    return this.call(ASK_REVIEW_MODEL, ASK_REVIEW_PROMPT, JSON.stringify({ pack, answer }), {
      schema: ASK_REVIEW_SCHEMA,
      maxTokens: REVIEW_MAX_TOKENS,
      timeout: ASK_REVIEW_TIMEOUT_MS,
    });
  }

  private async call(
    model: AskModelId,
    system: string,
    content: string,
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
