import { McpConnectionListResponse } from "@flump/api-contract";
import { backendFetchAll } from "~/services/backend-client.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { isFeatureOn } from "~/utils/rollout";
import type { McpConnectedApp } from "./components/McpConnectedAppsCard/McpConnectedAppsCard";

const WAIT_MS = 1500;

export async function loadWaitingApps(
  accessToken: string,
  signal?: AbortSignal,
): Promise<Array<McpConnectedApp> | null> {
  if (!isFeatureOn(await loadRootFeatures(accessToken, signal), "connectAi")) {
    return [];
  }
  try {
    const apps = await backendFetchAll("/mcp-connections", {
      accessToken,
      signal,
      timeoutMs: WAIT_MS,
      retries: 0,
      schema: McpConnectionListResponse,
    });
    return apps
      .filter((app) => app.status === "pending")
      .map(({ id, clientId, clientName, status, createdAt, lastUsedAt }) => ({
        id,
        clientId,
        clientName,
        status,
        createdAt,
        lastUsedAt,
      }));
  } catch {
    return null;
  }
}
