import Anthropic, {
  APIError,
  OverloadedError,
  RateLimitError,
  ServiceUnavailableError,
} from "@anthropic-ai/sdk";
import type { ReceiptMimeType, ReceiptReadingSource } from "@flump/api-contract";
import { anthropicApiKey } from "../../config/ask.config";
import { receiptPrompt, receiptSchema } from "./receipt-read";

export const RECEIPT_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5"] as const;
export type ReceiptModel = (typeof RECEIPT_MODELS)[number];

/** One file to read, and the income source whose expenses it is for. */
export interface ReceiptFileToRead {
  bytes: Buffer;
  mimeType: ReceiptMimeType;
  source: ReceiptReadingSource;
}

/**
 * How a read ended. `answer` is parsed JSON, not yet checked (`receiptReadingOf`). `too_long` is a
 * PDF over MAX_INPUT_TOKENS: Anthropic counted its tokens, and no model read it. `withdrawn` is a
 * person who turned receipt reading off while a PDF was being counted.
 */
export interface ReceiptReadCall {
  outcome: "answered" | "refused" | "max_tokens" | "unparsable" | "too_long" | "withdrawn";
  answer: unknown;
  costMicroUsd: number;
}

export interface ReceiptReadClient {
  /** `isStillAllowed` is asked again before a counted PDF is sent to be read. */
  read(
    model: ReceiptModel,
    file: ReceiptFileToRead,
    isStillAllowed: () => Promise<boolean>,
  ): Promise<ReceiptReadCall>;
}

/** Where the service gets its client, so its tests use a fake. */
export interface ReceiptReadSource {
  /** The client for the key set now, or null without one. */
  current(): ReceiptReadClient | null;
}

export const RECEIPT_READ_SOURCE = Symbol("RECEIPT_READ_SOURCE");

/**
 * A failure that was certainly not billed: the model was busy, the API refused the request, or the
 * free token count failed. Any other error from `read` may have been billed.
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
 * The most input one read may have. A photo is at most 4,784 tokens and the prompt about 1,000, so
 * only a PDF can pass it: about five pages. A PDF's tokens are counted (free) before it is read, so
 * a long document can never cost more than the hold on it.
 */
const MAX_INPUT_TOKENS = 30_000;
/** A read took about a second in the trial. A person is waiting, so give up well before a minute. */
const TIMEOUT_MS = 30_000;
const COUNT_TIMEOUT_MS = 10_000;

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

const fileBlock = ({
  bytes,
  mimeType,
}: ReceiptFileToRead): Anthropic.ImageBlockParam | Anthropic.DocumentBlockParam => {
  const data = bytes.toString("base64");
  return mimeType === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: mimeType, data } }
    : { type: "image", source: { type: "base64", media_type: mimeType, data } };
};

/** The request for one read: the file and the fixed prompt, and nothing about the person. */
export const receiptReadRequest = (
  model: ReceiptModel,
  file: ReceiptFileToRead,
): Anthropic.MessageCreateParamsNonStreaming => ({
  model,
  max_tokens: MAX_TOKENS,
  system: receiptPrompt(file.source),
  messages: [{ role: "user", content: [fileBlock(file), { type: "text", text: "Read this." }] }],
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

  async read(
    model: ReceiptModel,
    file: ReceiptFileToRead,
    isStillAllowed: () => Promise<boolean>,
  ): Promise<ReceiptReadCall> {
    const request = receiptReadRequest(model, file);
    if (file.mimeType === "application/pdf") {
      if ((await this.inputTokens(request)) > MAX_INPUT_TOKENS) {
        return { outcome: "too_long", answer: null, costMicroUsd: 0 };
      }
      if (!(await isStillAllowed())) {
        return { outcome: "withdrawn", answer: null, costMicroUsd: 0 };
      }
    }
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

  /** How many tokens the request has. Counting is free, so no failure here was billed. */
  private async inputTokens({
    model,
    messages,
    system,
    output_config,
  }: Anthropic.MessageCreateParamsNonStreaming): Promise<number> {
    try {
      const count = await this.client.messages.countTokens(
        { model, messages, system, output_config },
        { timeout: COUNT_TIMEOUT_MS },
      );
      return count.input_tokens;
    } catch (error) {
      throw new ReceiptReadNotBilledError(isBusy(error) ? "busy" : "error");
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
