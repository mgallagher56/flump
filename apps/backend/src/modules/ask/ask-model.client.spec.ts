import type Anthropic from "@anthropic-ai/sdk";
import type { AskModelPack } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { isAskEnvEnabled } from "../../config/ask.config";
import { ASK_PENDING_STALE_MINUTES } from "../../entities/ask-usage.entity";
import {
  ASK_MODEL_BUDGET_MS,
  answerContent,
  EnvAskModelSource,
  outcomeOf,
} from "./ask-model.client";
import { askRepairNote } from "./ask-prompts";
import { ASK_IN_FLIGHT_WAIT_MS } from "./ask.service";

/** A reply as the API sends it: one text block, 3,000 tokens in and 500 out. */
function reply(text: string, stopReason: Anthropic.StopReason = "end_turn"): Anthropic.Message {
  return {
    id: "msg_1",
    container: null,
    content: [{ type: "text", text, citations: null }],
    diagnostics: null,
    model: "claude-sonnet-5-5",
    role: "assistant",
    stop_details: null,
    stop_reason: stopReason,
    stop_sequence: null,
    type: "message",
    usage: {
      cache_creation: null,
      cache_creation_input_tokens: 200,
      cache_read_input_tokens: 1700,
      inference_geo: "us",
      input_tokens: 3000,
      output_tokens: 500,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: "standard",
      speed: null,
    },
  };
}

const USAGE = {
  inputTokens: 3000,
  outputTokens: 500,
  cacheReadTokens: 1700,
  cacheWriteTokens: 200,
};

describe("outcomeOf", () => {
  it("parses the JSON output and keeps the usage", () => {
    expect(outcomeOf("claude-sonnet-5-5", reply('{"blocks":[]}'))).toEqual({
      kind: "ok",
      model: "claude-sonnet-5-5",
      value: { blocks: [] },
      usage: USAGE,
    });
  });

  it("returns output that is not JSON as unparsable, with the usage it was billed for", () => {
    expect(outcomeOf("claude-sonnet-5-5", reply('{"blocks": [tru'))).toEqual({
      kind: "unparsable",
      model: "claude-sonnet-5-5",
      usage: USAGE,
    });
  });

  it("returns a refusal and a cut-off answer with their usage", () => {
    expect(outcomeOf("claude-haiku-5-5", reply("", "refusal"))).toMatchObject({
      kind: "refused",
      usage: USAGE,
    });
    expect(outcomeOf("claude-haiku-5-5", reply('{"blo', "max_tokens"))).toMatchObject({
      kind: "max_tokens",
      usage: USAGE,
    });
  });
});

describe("answerContent", () => {
  const pack: AskModelPack = { question: "budget-improve", slots: {}, flags: {} };

  it("sends the pack alone for a first answer", () => {
    expect(answerContent(pack, null)).toBe(JSON.stringify(pack));
  });

  it("adds the broken rule as a second block for the repair try, and nothing else", () => {
    expect(answerContent(pack, "advice-words")).toEqual([
      { type: "text", text: JSON.stringify(pack) },
      {
        type: "text",
        text: "Your last answer for this pack was not shown. It broke rule 1: it used advice wording. Offer options with You could, and never give an instruction. Write a new answer that keeps every rule.",
      },
    ]);
    expect(askRepairNote("veto_misreads_figures")).toBe(
      "Your last answer for this pack was not shown. A reviewer found it described a slot in a way the pack does not support. Write a new answer that keeps every rule.",
    );
  });
});

describe("time budget", () => {
  it("bounds both calls to 30 seconds, under the wait for a second click and the stale window", () => {
    // Answer 20 s + review 10 s, no retries.
    expect(ASK_MODEL_BUDGET_MS).toBe(30_000);
    // A second click waits the budget and 5 s more: 35 s.
    expect(ASK_IN_FLIGHT_WAIT_MS).toBe(35_000);
    // A pending row goes stale after 5 minutes = 300,000 ms, well past both.
    expect(ASK_PENDING_STALE_MINUTES * 60_000).toBe(300_000);
    expect(ASK_PENDING_STALE_MINUTES * 60_000).toBeGreaterThan(ASK_IN_FLIGHT_WAIT_MS);
  });
});

// Built at runtime: a literal key reads as a secret to the scanner.
const key = (n: number) => ["sk", "ant", "test", String(n)].join("-");

describe("EnvAskModelSource", () => {
  it("reads the key on every question, as the ask switch does, so the two always agree", () => {
    // A blank key is no key.
    const env = { ASK_ENABLED: "true", ANTHROPIC_API_KEY: "" };
    const source = new EnvAskModelSource(env);
    expect(source.current()).toBeNull();
    expect(isAskEnvEnabled(env)).toBe(false);

    env.ANTHROPIC_API_KEY = key(1);
    const first = source.current();
    expect(first).not.toBeNull();
    expect(isAskEnvEnabled(env)).toBe(true);
    // The same key keeps the same client.
    expect(source.current()).toBe(first);

    env.ANTHROPIC_API_KEY = key(2);
    expect(source.current()).not.toBe(first);

    // blank key, the case under test, not a credential
    // nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_api_key
    env.ANTHROPIC_API_KEY = "   ";
    expect(source.current()).toBeNull();
    expect(isAskEnvEnabled(env)).toBe(false);
  });
});
