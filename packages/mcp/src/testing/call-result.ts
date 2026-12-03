import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { envelopeSchema } from "../envelope.js";
import type { TestHarness, ToolArguments } from "./client.js";

/** The parsed output envelope of a tool whose `result` schema is `R`, as `callResult` returns it. */
export type ResultEnvelope<R extends z.ZodType> = z.output<ReturnType<typeof envelopeSchema<R>>>;

/**
 * Parses a tool's JSON output with the tool's output envelope schema, built from the tool's
 * exported `result` schema exactly as `defineFlumpTool` builds its `outputSchema`. The return type
 * comes from the schema. Throws when the output does not parse, and when the parsed value differs
 * from the raw JSON in any way, so no zod default, coercion or key strip can change what a test sees.
 */
export function parseResult<R extends z.ZodType>(
  result: R,
  raw: unknown,
  name: string,
): ResultEnvelope<R> {
  const parsed = envelopeSchema(result).safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `parseResult(${name}): the tool output does not match its output schema.\n${z.prettifyError(parsed.error)}`,
    );
  }
  if (!isDeepStrictEqual(parsed.data, raw)) {
    throw new Error(
      `parseResult(${name}): parsing changed the tool output; the test would not see the raw JSON.`,
    );
  }
  return parsed.data;
}

/** Calls a tool and returns its output parsed by `parseResult` with the tool's `result` schema. */
export async function callResult<R extends z.ZodType>(
  result: R,
  harness: Pick<TestHarness, "callJson"> | undefined,
  name: string,
  args?: ToolArguments,
): Promise<ResultEnvelope<R>> {
  if (!harness) {
    throw new Error(`callResult(${name}): no test harness is connected.`);
  }
  return parseResult(result, await harness.callJson(name, args), name);
}
