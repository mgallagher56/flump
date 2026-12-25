import { McpConnectionListResponse } from "@flump/api-contract";
import { backendFetchAll } from "~/services/backend-client.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import type { McpConnectedApp } from "./mcpConnectedApp";

const WAIT_MS = 1500;

export interface HomeApps {
  waiting: Array<McpConnectedApp> | null;
  hasApproved: boolean | null;
  features: RolloutFeatures;
}

export async function loadHomeApps(accessToken: string, signal?: AbortSignal): Promise<HomeApps> {
  const features = await loadRootFeatures(accessToken, signal);
  if (!isFeatureOn(features, "connectAi")) {
    return { waiting: [], hasApproved: false, features };
  }
  try {
    const apps = await backendFetchAll("/mcp-connections", {
      accessToken,
      signal,
      timeoutMs: WAIT_MS,
      retries: 0,
      schema: McpConnectionListResponse,
    });
    const waiting = apps
      .filter((app) => app.status === "pending")
      .map(({ id, clientId, clientName, status, createdAt, lastUsedAt }) => ({
        id,
        clientId,
        clientName,
        status,
        createdAt,
        lastUsedAt,
      }));
    return { waiting, hasApproved: apps.some((app) => app.status === "approved"), features };
  } catch {
    return { waiting: null, hasApproved: null, features };
  }
}
