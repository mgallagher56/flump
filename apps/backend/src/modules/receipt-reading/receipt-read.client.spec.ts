import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vite-plus/test";
import {
  receiptReadCallOf,
  receiptReadCostMicroUsd,
  receiptReadMaxCostMicroUsd,
  receiptReadRequest,
} from "./receipt-read.client";

const bytes = Buffer.from("receipt");

describe("receiptReadRequest", () => {
  it("sends the file and the fixed prompt, and nothing else", () => {
    const request = receiptReadRequest("claude-haiku-5-5", {
      bytes,
      mimeType: "image/jpeg",
      source: "rental",
    });
    expect(request.messages).toEqual([
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: "image/jpeg", data: bytes.toString("base64") },
          },
          { type: "text", text: "Read this." },
        ],
      },
    ]);
    expect(request.inference_geo).toBe("us");
  });

  it("sends a PDF as a document", () => {
    const request = receiptReadRequest("claude-haiku-5-5", {
      bytes,
      mimeType: "application/pdf",
      source: "rental",
    });
    expect(request.messages[0]?.content[0]).toMatchObject({ type: "document" });
  });
});

const message = (text: string, stop_reason: Anthropic.StopReason = "end_turn") => ({
  content: [{ type: "text" as const, text, citations: null }],
  stop_reason,
  usage: {
    cache_creation: null,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    inference_geo: "us",
    input_tokens: 5000,
    output_tokens: 600,
    output_tokens_details: null,
    server_tool_use: null,
    service_tier: "standard" as const,
    speed: null,
  },
});

describe("receiptReadCallOf", () => {
  it("parses the answer and counts its cost", () => {
    // (5,000 x 0.1 + 600 x 0.5) x 1.1 = 800 x 1.1 = 880
    expect(receiptReadCallOf("claude-haiku-5-5", message('{"a":1}'))).toEqual({
      outcome: "answered",
      answer: { a: 1 },
      costMicroUsd: 880,
    });
  });

  it("keeps the cost of a read that gave no answer", () => {
    for (const [text, stop, outcome] of [
      ["", "refusal", "refused"],
      ['{"a', "max_tokens", "max_tokens"],
      ['{"a', "end_turn", "unparsable"],
    ] as const) {
      expect(receiptReadCallOf("claude-haiku-5-5", message(text, stop))).toEqual({
        outcome,
        answer: null,
        costMicroUsd: 880,
      });
    }
  });
});

it("prices each model at its own rate", () => {
  // (5,000 x 2 + 600 x 10) x 1.1 = 16,000 x 1.1 = 17,600
  expect(receiptReadCostMicroUsd("claude-sonnet-5-5", 5000, 600)).toBe(17_600);
  // (12,000 x 2 + 2,048 x 10) x 1.1 = 44,480 x 1.1 = 48,928
  expect(receiptReadMaxCostMicroUsd("claude-sonnet-5-5")).toBe(48_928);
});
