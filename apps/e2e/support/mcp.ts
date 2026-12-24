import { backendCall } from "./backend";
import { BACKEND_URL } from "./env";

type Json = string | number | boolean | null | undefined | Array<Json> | ToolResult;

/** A tool's result as this suite reads it: the `result` of the tool's own envelope. */
export interface ToolResult {
  [field: string]: Json;
}

const isRecord = (value: unknown): value is ToolResult =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The JSON of a JSON-RPC answer, sent as JSON or as one SSE event. */
function answerJson(text: string): string {
  const event = text.split("\n").find((line) => line.startsWith("data:"));
  return event ? event.slice("data:".length) : text;
}

/** One named list of a tool's result. */
export function rowsOf(result: ToolResult, key: string): Array<ToolResult> {
  const rows = result[key];
  if (!Array.isArray(rows) || !rows.every(isRecord)) {
    throw new Error(`Expected a list "${key}" in ${JSON.stringify(result)}`);
  }
  return rows;
}

/** One named text of a tool's result. */
export function textOf(result: ToolResult, key: string): string {
  const text = result[key];
  if (typeof text !== "string") {
    throw new Error(`Expected text "${key}" in ${JSON.stringify(result)}`);
  }
  return text;
}

export type CallTool = (name: string, args?: ToolResult) => Promise<ToolResult>;

/** Shares every data set with AI, then connects as an AI app that may propose changes would. */
export async function connectAiApp(): Promise<CallTool> {
  const { version } = await backendCall<{ version: number }>("/v1/ai-data-access");
  await backendCall("/v1/ai-data-access", "PUT", {
    dataSets: [
      "accounts",
      "budget",
      "debt",
      "selfAssessment",
      "workLog",
      "savingsGoals",
      "retirement",
      "profile",
    ],
    showPersonalDetails: true,
    version,
  });
  const { rawToken } = await backendCall<{ rawToken: string }>("/v1/mcp-tokens", "POST", {
    name: "Load journey",
    expiryDays: 7,
    allowStaging: true,
  });
  let id = 0;
  return async (name, args = {}) => {
    id += 1;
    const response = await fetch(`${BACKEND_URL}/mcp`, {
      method: "POST",
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        Authorization: `Bearer ${rawToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    });
    const body = await response.text();
    const answer: unknown = response.ok ? JSON.parse(answerJson(body)) : null;
    const result = isRecord(answer) && isRecord(answer.result) ? answer.result : null;
    const envelope = result && isRecord(result.structuredContent) ? result.structuredContent : null;
    if (!result || result.isError === true || !envelope || !isRecord(envelope.result)) {
      throw new Error(`${name} failed: ${response.status} ${body.slice(0, 500)}`);
    }
    return envelope.result;
  };
}
