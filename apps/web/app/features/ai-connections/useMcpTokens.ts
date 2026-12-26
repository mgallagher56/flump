import {
  ContextPackResponse,
  McpTokenListResponse,
  RevokeMcpTokenResponse,
} from "@flump/api-contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, apiFetchAll } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";
import type { McpTokenItem } from "./components/McpConnectionCard/McpConnectionCard";

import {
  EXPORT_NEEDS_DATA,
  REVOKE_FAILED,
  TOKENS_UNAVAILABLE,
} from "./components/McpConnectionCard/McpConnectionCard";

export { EXPORT_NEEDS_DATA, REVOKE_FAILED, TOKENS_UNAVAILABLE };

/** The server's refusal while nothing is shared with AI (409 `ai_data_access_required`). */
function isDataAccessRequired(error: unknown): boolean {
  return (
    error instanceof BackendError &&
    error.status === 409 &&
    error.code === "ai_data_access_required"
  );
}

/** The card's type spells "no expiry / never used" as null. */
const toItems = (list: McpTokenListResponse): Array<McpTokenItem> =>
  list.map((t) => ({ ...t, expiresAt: t.expiresAt ?? null, lastUsedAt: t.lastUsedAt ?? null }));

export interface McpTokensApi {
  /** Null while the first load is in flight. An empty list when none, or when loading failed. */
  tokens: Array<McpTokenItem> | null;
  loadFailed: boolean;
  reload: () => void;
  revoke: (id: string) => Promise<void>;
  contextPack: (anonymize: boolean) => Promise<{ pack: unknown; markdown: string }>;
}

/**
 * The person's saved connection tokens through the same-origin `/api` proxy (session auth): list on
 * mount and revoke, and the context pack. Tokens are no longer created here (24 December 2026).
 * Failures throw an Error whose message is safe to show.
 */
export function useMcpTokens(): McpTokensApi {
  const [tokens, setTokens] = useState<Array<McpTokenItem> | null>(null);

  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Counts the revokes that succeeded here. A list read that started
  // before one of them is out of date, so it is read again rather than shown.
  const changes = useRef(0);

  /** Reads the list; `onError` says what a failed read leaves in place. */
  const load = useCallback(function read(signal: AbortSignal, onError: () => void) {
    const startedAt = changes.current;
    apiFetchAll("/mcp-tokens", { signal, schema: McpTokenListResponse })
      .then((list) => {
        if (signal.aborted) {
          return;
        }
        if (changes.current !== startedAt) {
          read(signal, onError);
        } else {
          setTokens(toItems(list));
          setLoadFailed(false);
        }
      })
      .catch(() => {
        if (!signal.aborted) {
          onError();
        }
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal, () => {
      setTokens([]);
      setLoadFailed(true);
    });
    return () => controller.abort();
  }, [load, attempt]);

  const revoke = useCallback<McpTokensApi["revoke"]>(async (id) => {
    try {
      await apiFetch(`/mcp-tokens/${encodeURIComponent(id)}`, {
        method: "DELETE",
        schema: RevokeMcpTokenResponse,
        allowEmpty: true,
      });
      changes.current++;
      setTokens((prev) => prev?.map((t) => (t.id === id ? { ...t, isRevoked: true } : t)) ?? prev);
    } catch (error) {
      const gone = error instanceof BackendError && error.status === 404;
      throw new Error(gone ? TOKENS_UNAVAILABLE : REVOKE_FAILED, { cause: error });
    }
  }, []);

  const contextPack = useCallback<McpTokensApi["contextPack"]>(async (anonymize) => {
    try {
      return await apiFetch(`/mcp-tokens/context-pack?anonymize=${anonymize ? "true" : "false"}`, {
        schema: ContextPackResponse,
      });
    } catch (error) {
      if (isDataAccessRequired(error)) {
        throw new Error(EXPORT_NEEDS_DATA, { cause: error });
      }
      throw error;
    }
  }, []);

  return {
    tokens,
    loadFailed,
    reload: () => setAttempt((n) => n + 1),
    revoke,
    contextPack,
  };
}
