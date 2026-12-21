/**
 * MCP connection tokens and AI context pack calls through the data door (E12 S16, plan 9.10j).
 *
 * Security invariants (plan 9.11):
 * - Kept small and direct; nothing here touches `offlineCache` or `queryClient`.
 * - `createMcpToken` passes `idempotencyKey: false` so a plaintext `rawToken` is never stored for
 *   replay on the server or client.
 * - `rawToken` is returned only to the caller in memory and never logged or persisted.
 */
import { BackendError, MAX_PAGES } from "@flump/api-client";
import {
  ContextPackResponse,
  CreateMcpTokenRequest,
  CreateMcpTokenResponse,
  McpTokenListResponse,
  PAT_EXPIRY_DAYS,
  RevokeMcpTokenResponse,
  WRITE_STAGE_SCOPE,
} from "@flump/api-contract";
import type { McpTokenDto } from "@flump/api-contract";
import type { ApiClient } from "./apiClient";

export { WRITE_STAGE_SCOPE };
export type McpTokenExpiryDays = (typeof PAT_EXPIRY_DAYS)[number];
export type CreatedMcpToken = CreateMcpTokenResponse;

export interface McpTokenItem extends Omit<McpTokenDto, "expiresAt" | "lastUsedAt"> {
  expiresAt: string | null;
  lastUsedAt: string | null;
}

export type McpTokenErrorKind = "unavailable" | "rateLimited" | "dataAccessRequired" | "other";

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

/**
 * Mints a new expiring MCP token. Names follow the person's AI data access setting; the server
 * ignores `anonymizeInstitutions`, which stays true for an older backend. Passes `idempotencyKey: false` so the plaintext
 * `rawToken` is never stored for replay.
 */
export async function createMcpToken(
  api: ApiClient | null,
  input: { name: string; expiryDays: McpTokenExpiryDays; allowStaging: boolean },
): Promise<CreatedMcpToken> {
  const body = CreateMcpTokenRequest.parse({
    name: input.name,
    expiryDays: input.expiryDays,
    anonymizeInstitutions: true,
    allowStaging: input.allowStaging,
  });
  return need(api).request("/mcp-tokens", {
    method: "POST",
    body,
    schema: CreateMcpTokenResponse,
    idempotencyKey: false,
  });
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

/**
 * Whether a failed create may still have minted a token (mirrors web's `useMcpTokens`).
 * Only a 4xx refusal means no token was created.
 */
export function mayHaveCreatedMcpToken(error: unknown): boolean {
  if (!(error instanceof BackendError)) {
    return true;
  }
  return error.kind === "unavailable" || error.kind === "server" || error.kind === "bad-response";
}

/** Maps an API failure on MCP token calls into a safe fixed category without leaking server text. */
export function mcpTokenErrorKind(error: unknown): McpTokenErrorKind {
  if (error instanceof BackendError) {
    if (error.status === 404) {
      return "unavailable";
    }
    if (error.status === 429) {
      return "rateLimited";
    }
    // Nothing is shared with AI yet (owner, 20 Dec 2026): no token or summary until a set is on.
    if (error.status === 409 && error.code === "ai_data_access_required") {
      return "dataAccessRequired";
    }
  }
  return "other";
}
