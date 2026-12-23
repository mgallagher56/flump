import Anthropic, {
  APIError,
  OverloadedError,
  RateLimitError,
  ServiceUnavailableError,
} from "@anthropic-ai/sdk";
import type { ReceiptImageMimeType, ReceiptReadingSource } from "@flump/api-contract";
import { anthropicApiKey } from "../../config/ask.config";
import { receiptPrompt, receiptSchema } from "./receipt-read";

export const RECEIPT_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5"] as const;
export type ReceiptModel = (typeof RECEIPT_MODELS)[number];

/** One photo to read, and the income source whose expenses it is for. */
export interface ReceiptFileToRead {
  bytes: Buffer;
  mimeType: ReceiptImageMimeType;
  source: ReceiptReadingSource;
}

/** How a read ended. `answer` is parsed JSON, not yet checked (`receiptReadingOf`). */
export interface ReceiptReadCall {
  outcome: "answered" | "refused" | "max_tokens" | "unparsable";
  answer: unknown;
  costMicroUsd: number;
}

export interface ReceiptReadClient {
  read(model: ReceiptModel, file: ReceiptFileToRead): Promise<ReceiptReadCall>;
}

/** Where the service gets its client, so its tests use a fake. */
export interface ReceiptReadSource {
  /** The client for the key set now, or null without one. */
  current(): ReceiptReadClient | null;
}

export const RECEIPT_READ_SOURCE = Symbol("RECEIPT_READ_SOURCE");

/**
 * A failure that was certainly not billed: the model was busy, or the API refused the request. Any
 * other error from `read` may have been billed.
 */
export class ReceiptReadNotBilledError extends Error {
  override readonly name = "ReceiptReadNotBilledError";
  constructor(readonly reason: "busy" | "error") {
    super(`The receipt was not read: ${reason}`);
  }
}

const isBusy = (error: unknown): boolean =>
  error instanceof RateLimitError ||
  error instanceof OverloadedError ||
  error instanceof ServiceUnavailableError;

/** The API turned the request away before any model ran (a bad file, a bad key). */
const isRefusedRequest = (error: unknown): boolean =>
  error instanceof APIError && error.status !== undefined && error.status < 500;

/** US dollars per million tokens (so millionths of a dollar per token), list price. */
const PRICES: Readonly<Record<ReceiptModel, { input: number; output: number }>> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
};
/** Inference kept to one region costs a tenth more. */
const REGION_MULTIPLIER = 1.1;
const MAX_TOKENS = 2048;
/**
 * More input than one read can have: a photo is at most 4,784 tokens and the prompt about 1,000. It
 * sets the most a read can cost. PDFs are not read, partly because their pages have no such limit.
 */
const MAX_INPUT_TOKENS = 8000;
/** A read took about a second in the trial. A person is waiting, so give up well before a minute. */
const TIMEOUT_MS = 30_000;

/** The cost of one read in millionths of a US dollar, rounded up. */
export const receiptReadCostMicroUsd = (
  model: ReceiptModel,
  inputTokens: number,
  outputTokens: number,
): number => {
  const { input, output } = PRICES[model];
  const exact = (inputTokens * input + outputTokens * output) * REGION_MULTIPLIER;
  // Rounded to thousandths first, so floating point noise never adds a whole millionth.
  return Math.ceil(Math.round(exact * 1000) / 1000);
};

/** The most one read can cost. */
export const receiptReadMaxCostMicroUsd = (model: ReceiptModel): number =>
  receiptReadCostMicroUsd(model, MAX_INPUT_TOKENS, MAX_TOKENS);

const imageBlock = ({ bytes, mimeType }: ReceiptFileToRead): Anthropic.ImageBlockParam => ({
  type: "image",
  source: { type: "base64", media_type: mimeType, data: bytes.toString("base64") },
});

/** The request for one read: the photo and the fixed prompt, and nothing about the person. */
export const receiptReadRequest = (
  model: ReceiptModel,
  file: ReceiptFileToRead,
): Anthropic.MessageCreateParamsNonStreaming => ({
  model,
  max_tokens: MAX_TOKENS,
  system: receiptPrompt(file.source),
  messages: [{ role: "user", content: [imageBlock(file), { type: "text", text: "Read this." }] }],
  output_config: {
    effort: "low",
    format: { type: "json_schema", schema: receiptSchema(file.source) },
  },
  inference_geo: "us",
});

/** A finished message as a read, with what it cost. */
export const receiptReadCallOf = (
  model: ReceiptModel,
  message: Pick<Anthropic.Message, "content" | "stop_reason" | "usage">,
): ReceiptReadCall => {
  const { usage } = message;
  const costMicroUsd = receiptReadCostMicroUsd(model, usage.input_tokens, usage.output_tokens);
  if (message.stop_reason === "refusal") {
    return { outcome: "refused", answer: null, costMicroUsd };
  }
  if (message.stop_reason === "max_tokens") {
    return { outcome: "max_tokens", answer: null, costMicroUsd };
  }
  const text = message.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  try {
    return { outcome: "answered", answer: JSON.parse(text) as unknown, costMicroUsd };
  } catch {
    return { outcome: "unparsable", answer: null, costMicroUsd };
  }
};

/** The real client: the official SDK. No retries, so a read is billed once and ends on time. */
export class AnthropicReceiptReadClient implements ReceiptReadClient {
  private readonly client: Anthropic;

  constructor(apiKey: string, fetch?: typeof globalThis.fetch) {
    this.client = new Anthropic({ apiKey, maxRetries: 0, fetch });
  }

  async read(model: ReceiptModel, file: ReceiptFileToRead): Promise<ReceiptReadCall> {
    const request = receiptReadRequest(model, file);
    try {
      const message = await this.client.messages.create(request, { timeout: TIMEOUT_MS });
      return receiptReadCallOf(model, message);
    } catch (error) {
      if (isBusy(error)) {
        throw new ReceiptReadNotBilledError("busy");
      }
      if (isRefusedRequest(error)) {
        throw new ReceiptReadNotBilledError("error");
      }
      throw error;
    }
  }
}

/** The real source: a client for the key in `process.env`, built again only when the key changes. */
export class EnvReceiptReadSource implements ReceiptReadSource {
  private built: { key: string; client: ReceiptReadClient } | null = null;

  constructor(private readonly env: Record<string, string | undefined> = process.env) {}

  current(): ReceiptReadClient | null {
    const key = anthropicApiKey(this.env);
    if (key === null) {
      return null;
    }
    if (this.built?.key !== key) {
      this.built = { key, client: new AnthropicReceiptReadClient(key) };
    }
    return this.built.client;
  }
}
