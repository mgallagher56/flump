/**
 * Saved MCP connection tokens and the AI summary through the data door (E12 S16, plan 9.10j).
 * Creating a token was taken out on 24 December 2026 (owner): AI apps connect by signing in. Tokens
 * made before then are still listed, so they can be disconnected. Nothing here touches
 * `offlineCache` or `queryClient`.
 */
import { BackendError, MAX_PAGES } from "@flump/api-client";
import {
  ContextPackResponse,
  McpTokenListResponse,
  RevokeMcpTokenResponse,
  WRITE_STAGE_SCOPE,
} from "@flump/api-contract";
import type { McpTokenDto } from "@flump/api-contract";
import type { ApiClient } from "./apiClient";

export { WRITE_STAGE_SCOPE };

export interface McpTokenItem extends Omit<McpTokenDto, "expiresAt" | "lastUsedAt"> {
  expiresAt: string | null;
  lastUsedAt: string | null;
}

export type McpTokenErrorKind = "unavailable" | "dataAccessRequired" | "other";

const toItem = (token: McpTokenDto): McpTokenItem => ({
  ...token,
  expiresAt: token.expiresAt ?? null,
  lastUsedAt: token.lastUsedAt ?? null,
});

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** Reads every page of `GET /mcp-tokens` following `X-Next-Cursor`. Never cached offline. */
export async function listMcpTokens(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<Array<McpTokenItem>> {
  const client = need(api);
  const items: Array<McpTokenItem> = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result: { data: Array<McpTokenDto>; nextCursor: string | null } =
      await client.requestPage("/mcp-tokens", {
        schema: McpTokenListResponse,
        signal,
        ...(cursor && { query: { cursor } }),
      });
    items.push(...result.data.map(toItem));
    cursor = result.nextCursor;
    if (!cursor) {
      return items;
    }
  }
  throw new BackendError("bad-response", "/mcp-tokens");
}

/** Revokes an active MCP token. */
export async function revokeMcpToken(api: ApiClient | null, id: string): Promise<void> {
  await need(api).request(`/mcp-tokens/${encodeURIComponent(id)}`, {
    method: "DELETE",
    schema: RevokeMcpTokenResponse,
    allowEmpty: true,
  });
}

/** Fetches the AI summary markdown directly without writing it to any cache. */
export async function fetchContextPack(
  api: ApiClient | null,
  anonymize: boolean,
): Promise<{ markdown: string }> {
  const result = await need(api).request(
    `/mcp-tokens/context-pack?anonymize=${anonymize ? "true" : "false"}`,
    { schema: ContextPackResponse },
  );
  return { markdown: result.markdown };
}

/** Maps an API failure on MCP token calls into a safe fixed category without leaking server text. */
export function mcpTokenErrorKind(error: unknown): McpTokenErrorKind {
  if (error instanceof BackendError) {
    if (error.status === 404) {
      return "unavailable";
    }
    // Nothing is shared with AI yet (owner, 20 Dec 2026): no summary until a set is on.
    if (error.status === 409 && error.code === "ai_data_access_required") {
      return "dataAccessRequired";
    }
  }
  return "other";
}
