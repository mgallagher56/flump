import Anthropic from "@anthropic-ai/sdk";
import type { ReceiptMimeType } from "@flump/api-contract";
import { receiptPrompt, receiptSchema } from "./receipt-read";
import type { ReceiptSource } from "./receipt-read";

export const RECEIPT_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5"] as const;
export type ReceiptModel = (typeof RECEIPT_MODELS)[number];

/** One file to read, and the income source whose expenses it is for. */
export interface ReceiptFileToRead {
  bytes: Buffer;
  mimeType: ReceiptMimeType;
  source: ReceiptSource;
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

/** US dollars per million tokens (so millionths of a dollar per token), list price. */
const PRICES: Readonly<Record<ReceiptModel, { input: number; output: number }>> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
};
/** Inference kept to one region costs a tenth more. */
const REGION_MULTIPLIER = 1.1;
const MAX_TOKENS = 2048;
/** A photo is at most 4,784 tokens and the prompt about 1,000; a PDF page or two fits under this. */
const EXPECTED_MAX_INPUT_TOKENS = 12_000;
const TIMEOUT_MS = 60_000;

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

/** The most one read is expected to cost. */
export const receiptReadMaxCostMicroUsd = (model: ReceiptModel): number =>
  receiptReadCostMicroUsd(model, EXPECTED_MAX_INPUT_TOKENS, MAX_TOKENS);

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

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, maxRetries: 0 });
  }

  async read(model: ReceiptModel, file: ReceiptFileToRead): Promise<ReceiptReadCall> {
    const message = await this.client.messages.create(receiptReadRequest(model, file), {
      timeout: TIMEOUT_MS,
    });
    return receiptReadCallOf(model, message);
  }
}
