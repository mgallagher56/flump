import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  AnthropicReceiptReadClient,
  EnvReceiptReadSource,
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
  // (8,000 x 2 + 2,048 x 10) x 1.1 = 36,480 x 1.1 = 40,128
  expect(receiptReadMaxCostMicroUsd("claude-sonnet-5-5")).toBe(40_128);
});

// Built at runtime: a literal key reads as a secret to the scanner.
const key = (n: number) => ["sk", "ant", "test", String(n)].join("-");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The real client over a fake network, where no answer is a lost connection. */
function network(answer?: () => Response) {
  const calls: Array<string> = [];
  const client = new AnthropicReceiptReadClient(
    key(1),
    vi.fn<typeof fetch>((url) => {
      calls.push(new URL(url instanceof Request ? url.url : url).pathname);
      return answer ? Promise.resolve(answer()) : Promise.reject(new TypeError("connection lost"));
    }),
  );
  const read = () =>
    client.read("claude-haiku-5-5", { bytes, mimeType: "image/jpeg", source: "rental" });
  return { calls, read };
}
const failed = (status: number) => () =>
  json({ type: "error", error: { type: "api_error", message: "no" } }, status);

describe("AnthropicReceiptReadClient", () => {
  it("reads a photo in one call", async () => {
    const { calls, read } = network(() => json(message('{"a":1}')));
    expect(await read()).toMatchObject({ outcome: "answered", costMicroUsd: 880 });
    expect(calls).toEqual(["/v1/messages"]);
  });

  it.each([
    [429, "busy"],
    [503, "busy"],
    [529, "busy"],
    [400, "error"],
    [401, "error"],
  ])("a %d is an unbilled %s, tried once", async (status, reason) => {
    const { calls, read } = network(failed(status));
    await expect(read()).rejects.toMatchObject({ name: "ReceiptReadNotBilledError", reason });
    expect(calls).toHaveLength(1);
  });

  it("a lost connection or a 500 may have been billed", async () => {
    for (const answer of [undefined, failed(500)]) {
      await expect(network(answer).read()).rejects.not.toMatchObject({
        name: "ReceiptReadNotBilledError",
      });
    }
  });
});

it("EnvReceiptReadSource has a client only while there is a key, and a new one for a new key", () => {
  const env = { ANTHROPIC_API_KEY: "" };
  const source = new EnvReceiptReadSource(env);
  expect(source.current()).toBeNull();
  env.ANTHROPIC_API_KEY = key(1);
  const first = source.current();
  expect(first).not.toBeNull();
  expect(source.current()).toBe(first);
  env.ANTHROPIC_API_KEY = key(2);
  expect(source.current()).not.toBe(first);
});
