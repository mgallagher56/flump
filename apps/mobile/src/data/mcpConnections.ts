/**
 * AI apps connected through Flump sign-in (OAuth) through the data door: the list, approve
 * and disconnect, the same routes web's Connect AI tab uses. Each new
 * app waits for the person's approval before it can read anything (21 Dec 2026). Like the tokens,
 * read fresh each time and never kept in `offlineCache` or `queryClient`.
 */
import { BackendError, MAX_PAGES } from "@flump/api-client";
import {
  McpConnectionListResponse,
  McpConnectionResponse,
  RevokeMcpConnectionResponse,
} from "@flump/api-contract";
import type { McpConnectionDto } from "@flump/api-contract";
import type { ApiClient } from "./apiClient";

export type McpConnection = McpConnectionDto;

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

const path = (id: string) => `/mcp-connections/${encodeURIComponent(id)}`;

/** Reads every page of `GET /mcp-connections`, newest first, following `X-Next-Cursor`. */
export async function listMcpConnections(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<Array<McpConnection>> {
  const client = need(api);
  const items: Array<McpConnection> = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result: { data: Array<McpConnection>; nextCursor: string | null } =
      await client.requestPage("/mcp-connections", {
        schema: McpConnectionListResponse,
        signal,
        ...(cursor && { query: { cursor } }),
      });
    items.push(...result.data);
    cursor = result.nextCursor;
    if (!cursor) {
      return items;
    }
  }
  throw new BackendError("bad-response", "/mcp-connections");
}

/** Approves a waiting app. 409 `ai_data_access_required` while nothing is shared. */
export async function approveMcpConnection(
  api: ApiClient | null,
  id: string,
): Promise<McpConnection> {
  return need(api).request(`${path(id)}/approve`, {
    method: "POST",
    body: {},
    schema: McpConnectionResponse,
  });
}

/** Disconnects an app: every sign-in of it, so a later one waits for approval again. */
export async function revokeMcpConnection(api: ApiClient | null, id: string): Promise<void> {
  await need(api).request(path(id), {
    method: "DELETE",
    schema: RevokeMcpConnectionResponse,
    allowEmpty: true,
  });
}

/** The server's refusal while nothing is shared with AI. */
export function isApprovalNeedsData(error: unknown): boolean {
  return (
    error instanceof BackendError &&
    error.status === 409 &&
    error.code === "ai_data_access_required"
  );
}
