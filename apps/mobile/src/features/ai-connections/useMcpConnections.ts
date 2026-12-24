import { CONNECTED_APPS } from "@flump/copy/connectAi";
/**
 * Connected apps on the Connect AI screen (21 Dec 2026): AI apps connected by signing in with
 * Flump, as web's `useMcpConnections`. Read on open, again whenever the screen regains focus or the
 * app returns to the foreground (an app connects from the AI app's side, so there is no polling),
 * and after each change. Never cached offline.
 */
import { NavigationContext } from "expo-router/react-navigation";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useApi } from "../../data/ApiProvider";
import {
  approveMcpConnection,
  isApprovalNeedsData,
  listMcpConnections,
  revokeMcpConnection,
} from "../../data/mcpConnections";
import type { McpConnection } from "../../data/mcpConnections";

export interface UseMcpConnectionsResult {
  /** Null until the first read lands; an empty list when none, or when reading failed. */
  apps: Array<McpConnection> | null;
  /** The list could not be read, and none is held from before. */
  loadFailed: boolean;
  /** A safe message from the last failed action, or null. */
  error: string | null;
  refresh: () => Promise<void>;
  approve: (id: string) => Promise<boolean>;
  disconnect: (id: string) => Promise<boolean>;
}

export function useMcpConnections(options: { online: boolean }): UseMcpConnectionsResult {
  const api = useApi();
  const navigation = useContext(NavigationContext);
  const [apps, setApps] = useState<Array<McpConnection> | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The last list read, so a failed read knows whether one is held; kept in step after each render.
  const appsRef = useRef(apps);
  useEffect(() => {
    appsRef.current = apps;
  }, [apps]);
  const online = options.online;

  /** The list, or null when reading failed. */
  const read = useCallback(async () => {
    try {
      return await listMcpConnections(api);
    } catch {
      return null;
    }
  }, [api]);

  /** Reads the list again; a failed read keeps the list as it was. */
  const refresh = useCallback(async () => {
    if (!online) {
      return;
    }
    const list = await read();
    if (list) {
      setApps(list);
      setLoadFailed(false);
    }
  }, [read, online]);

  useEffect(() => {
    if (!online) {
      return;
    }
    let live = true;
    void read().then((list) => {
      if (live) {
        setApps((prev) => list ?? prev ?? []);
        setLoadFailed(list === null && appsRef.current === null);
      }
    });
    return () => {
      live = false;
    };
  }, [read, online]);

  useEffect(() => {
    if (!online) {
      return;
    }
    const onActive = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refresh();
      }
    });
    const offFocus =
      navigation && typeof navigation.addListener === "function"
        ? navigation.addListener("focus", () => void refresh())
        : undefined;
    return () => {
      onActive.remove();
      offFocus?.();
    };
  }, [navigation, online, refresh]);

  const replace = (updated: McpConnection) =>
    setApps((prev) => prev?.map((a) => (a.id === updated.id ? updated : a)) ?? prev);

  const approve = useCallback(
    async (id: string) => {
      setError(null);
      try {
        replace(await approveMcpConnection(api, id));
        return true;
      } catch (error_) {
        // The answer may be lost after the app was approved, so the list is read again.
        void refresh();
        setError(
          isApprovalNeedsData(error_) ? CONNECTED_APPS.needsData : CONNECTED_APPS.approveFailed,
        );
        return false;
      }
    },
    [api, refresh],
  );

  const disconnect = useCallback(
    async (id: string) => {
      setError(null);
      try {
        await revokeMcpConnection(api, id);
      } catch {
        setError(CONNECTED_APPS.disconnectFailed);
        return false;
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
      void refresh();
      return true;
    },
    [api, refresh],
  );

  return { apps, loadFailed, error, refresh, approve, disconnect };
}
