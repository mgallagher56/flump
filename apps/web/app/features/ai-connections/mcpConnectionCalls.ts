import {
  McpConnectionListResponse,
  McpConnectionResponse,
  RevokeMcpConnectionResponse,
} from "@flump/api-contract";
import { apiFetch, apiFetchAll } from "~/services/api-client";

/**
 * The connected apps' calls, through the same-origin `/api` proxy. `useMcpConnections` fetches this
 * file when it first makes one: Home reads the list after it opens, and the shapes of the answers
 * would otherwise be in its first load.
 */
export const listConnections = (signal: AbortSignal) =>
  apiFetchAll("/mcp-connections", { signal, schema: McpConnectionListResponse });

export const approveConnection = (id: string) =>
  apiFetch(`/mcp-connections/${encodeURIComponent(id)}/approve`, {
    method: "POST",
    schema: McpConnectionResponse,
    body: {},
  });

export const disconnectConnection = (id: string) =>
  apiFetch(`/mcp-connections/${encodeURIComponent(id)}`, {
    method: "DELETE",
    schema: RevokeMcpConnectionResponse,
    allowEmpty: true,
  });
