import {
  McpConnectionListResponse,
  McpConnectionResponse,
  RevokeMcpConnectionResponse,
} from "@flump/api-contract";
import type { McpConnectionDto } from "@flump/api-contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, apiFetchAll } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";
import type { McpConnectedApp } from "./components/McpConnectedAppsCard/McpConnectedAppsCard";

export interface McpConnectionsApi {
  /** Null while the first load is in flight. An empty list when none, or when loading failed. */
  apps: Array<McpConnectedApp> | null;
  /** The list could not be read, and none is held from before. */
  loadFailed: boolean;
  reload: () => void;
  approve: (id: string) => Promise<void>;
  disconnect: (id: string) => Promise<void>;
}

interface McpConnectionsOptions {
  enabled?: boolean;
  readOnOpen?: boolean;
  messages: { needsData: string; approveFailed: string; disconnectFailed: string };
}

const toApp = (c: McpConnectionDto): McpConnectedApp => ({
  id: c.id,
  clientId: c.clientId,
  clientName: c.clientName,
  status: c.status,
  createdAt: c.createdAt,
  lastUsedAt: c.lastUsedAt,
});

const isCode = (error: unknown, status: number, code?: string) =>
  error instanceof BackendError &&
  error.status === status &&
  (code === undefined || error.code === code);

/**
 * AI apps connected through Flump sign-in, through the same-origin `/api` proxy (session auth):
 * the list on mount and again whenever the window regains focus (a new app connects from the AI
 * app's side, so no polling), approve and disconnect. Failures throw an Error whose message is
 * safe to show.
 */
export function useMcpConnections({
  enabled = true,
  readOnOpen = true,
  messages,
}: McpConnectionsOptions): McpConnectionsApi {
  const [apps, setApps] = useState<Array<McpConnectedApp> | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The last list read, so a failed read knows whether one is held; kept in step after each render.
  const appsRef = useRef(apps);
  useEffect(() => {
    appsRef.current = apps;
  }, [apps]);
  const unmount = useRef<AbortController | null>(null);

  /** Reads the list; a failed read keeps the one held. */
  const load = useCallback((signal: AbortSignal) => {
    apiFetchAll("/mcp-connections", { signal, schema: McpConnectionListResponse })
      .then((list) => {
        if (!signal.aborted) {
          setApps(list.map(toApp));
          setLoadFailed(false);
        }
      })
      .catch(() => {
        if (!signal.aborted) {
          setApps((prev) => prev ?? []);
          setLoadFailed(appsRef.current === null || appsRef.current.length === 0);
        }
      });
  }, []);

  /** Reads the list again; a failed refresh keeps the list as it was. */
  const refresh = useCallback(() => {
    const signal = unmount.current?.signal;
    if (signal && !signal.aborted) {
      load(signal);
    }
  }, [load]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const controller = new AbortController();
    unmount.current = controller;
    if (readOnOpen) {
      load(controller.signal);
    }
    const onFocus = () => load(controller.signal);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      controller.abort();
    };
  }, [load, enabled, readOnOpen]);

  const approve = useCallback<McpConnectionsApi["approve"]>(
    async (id) => {
      try {
        const updated = await apiFetch(`/mcp-connections/${encodeURIComponent(id)}/approve`, {
          method: "POST",
          schema: McpConnectionResponse,
          body: {},
        });
        setApps((prev) => prev?.map((a) => (a.id === id ? toApp(updated) : a)) ?? prev);
      } catch (error) {
        if (isCode(error, 409, "ai_data_access_required")) {
          throw new Error(messages.needsData, { cause: error });
        }
        // The answer may be lost after the app was approved, so the list is read again.
        refresh();
        throw new Error(messages.approveFailed, { cause: error });
      }
    },
    [refresh, messages],
  );

  const disconnect = useCallback<McpConnectionsApi["disconnect"]>(
    async (id) => {
      try {
        await apiFetch(`/mcp-connections/${encodeURIComponent(id)}`, {
          method: "DELETE",
          schema: RevokeMcpConnectionResponse,
          allowEmpty: true,
        });
      } catch (error) {
        throw new Error(messages.disconnectFailed, { cause: error });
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
    [refresh, messages],
  );

  return { apps, loadFailed, reload: refresh, approve, disconnect };
}
