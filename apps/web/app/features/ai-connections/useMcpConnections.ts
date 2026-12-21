import {
  etagFor,
  McpConnectionListResponse,
  McpConnectionResponse,
  RevokeMcpConnectionResponse,
} from "@flump/api-contract";
import type { McpConnectionDto } from "@flump/api-contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, apiFetchAll } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";
import { CONNECTED_APPS_COPY } from "./components/McpConnectedAppsCard/McpConnectedAppsCard";
import type { McpConnectedApp } from "./components/McpConnectedAppsCard/McpConnectedAppsCard";

export interface McpConnectionsApi {
  /** Null while the first load is in flight. An empty list when none, or when loading failed. */
  apps: Array<McpConnectedApp> | null;
  approve: (id: string) => Promise<void>;
  disconnect: (id: string) => Promise<void>;
  setAllowProposals: (id: string, allowProposals: boolean) => Promise<void>;
}

const toApp = (c: McpConnectionDto): McpConnectedApp & { updatedAt: string } => ({
  id: c.id,
  clientId: c.clientId,
  clientName: c.clientName,
  status: c.status,
  allowProposals: c.allowProposals,
  createdAt: c.createdAt,
  lastUsedAt: c.lastUsedAt,
  updatedAt: c.updatedAt,
});

const isCode = (error: unknown, status: number, code?: string) =>
  error instanceof BackendError &&
  error.status === status &&
  (code === undefined || error.code === code);

/**
 * AI apps connected through Flump sign-in, through the same-origin `/api` proxy (session auth):
 * the list on mount and again whenever the window regains focus (a new app connects from the AI
 * app's side, so no polling), approve, disconnect, and the proposals switch, which sends the
 * version it last read as `If-Match`. Failures throw an Error whose message is safe to show.
 */
export function useMcpConnections(): McpConnectionsApi {
  const [apps, setApps] = useState<Array<McpConnectedApp & { updatedAt: string }> | null>(null);
  // The last list read, for the version the proposals switch sends; kept in step after each render.
  const appsRef = useRef(apps);
  useEffect(() => {
    appsRef.current = apps;
  }, [apps]);
  const unmount = useRef<AbortController | null>(null);

  const load = useCallback((signal: AbortSignal, onError: () => void) => {
    apiFetchAll("/mcp-connections", { signal, schema: McpConnectionListResponse })
      .then((list) => {
        if (!signal.aborted) {
          setApps(list.map(toApp));
        }
      })
      .catch(() => {
        if (!signal.aborted) {
          onError();
        }
      });
  }, []);

  /** Reads the list again; a failed refresh keeps the list as it was. */
  const refresh = useCallback(() => {
    const signal = unmount.current?.signal;
    if (signal && !signal.aborted) {
      load(signal, () => undefined);
    }
  }, [load]);

  useEffect(() => {
    const controller = new AbortController();
    unmount.current = controller;
    load(controller.signal, () => setApps([]));
    const onFocus = () => load(controller.signal, () => undefined);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      controller.abort();
    };
  }, [load]);

  const approve = useCallback<McpConnectionsApi["approve"]>(async (id) => {
    try {
      const updated = await apiFetch(`/mcp-connections/${encodeURIComponent(id)}/approve`, {
        method: "POST",
        schema: McpConnectionResponse,
        body: {},
      });
      setApps((prev) => prev?.map((a) => (a.id === id ? toApp(updated) : a)) ?? prev);
    } catch (error) {
      if (isCode(error, 409, "ai_data_access_required")) {
        throw new Error(CONNECTED_APPS_COPY.needsData, { cause: error });
      }
      throw new Error(CONNECTED_APPS_COPY.approveFailed, { cause: error });
    }
  }, []);

  const disconnect = useCallback<McpConnectionsApi["disconnect"]>(
    async (id) => {
      try {
        await apiFetch(`/mcp-connections/${encodeURIComponent(id)}`, {
          method: "DELETE",
          schema: RevokeMcpConnectionResponse,
          allowEmpty: true,
        });
      } catch (error) {
        throw new Error(CONNECTED_APPS_COPY.disconnectFailed, { cause: error });
      }
      // Disconnecting ends every sign-in of that app, so its other rows change too.
      setApps((prev) => {
        const target = prev?.find((a) => a.id === id);
        return (
          prev?.map((a) =>
            a.id === id || (target && a.clientId === target.clientId && a.status !== "revoked")
              ? { ...a, status: "revoked" as const }
              : a,
          ) ?? prev
        );
      });
      refresh();
    },
    [refresh],
  );

  const setAllowProposals = useCallback<McpConnectionsApi["setAllowProposals"]>(
    async (id, allowProposals) => {
      const current = appsRef.current?.find((a) => a.id === id);
      try {
        const updated = await apiFetch(`/mcp-connections/${encodeURIComponent(id)}`, {
          method: "PATCH",
          schema: McpConnectionResponse,
          body: { allowProposals },
          ifMatch: current ? etagFor(current.updatedAt) : undefined,
        });
        setApps((prev) => prev?.map((a) => (a.id === id ? toApp(updated) : a)) ?? prev);
      } catch (error) {
        if (isCode(error, 412) || isCode(error, 409)) {
          refresh();
          throw new Error(CONNECTED_APPS_COPY.changedElsewhere, { cause: error });
        }
        throw new Error(CONNECTED_APPS_COPY.updateFailed, { cause: error });
      }
    },
    [refresh],
  );

  return { apps, approve, disconnect, setAllowProposals };
}
