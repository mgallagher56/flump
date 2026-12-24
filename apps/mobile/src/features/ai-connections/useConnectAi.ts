import {
  EXPORT_FAILED,
  EXPORT_NEEDS_DATA,
  REVOKE_FAILED,
  TOKENS_UNAVAILABLE,
} from "@flump/copy/connectAi";
/**
 * State and actions for the Connect AI screen's saved tokens and summary (E12 S16, plan 9.10j).
 * Nothing here is kept in `queryClient`, `offlineCache`, logs or storage.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useApi } from "../../data/ApiProvider";
import {
  fetchContextPack,
  listMcpTokens,
  mcpTokenErrorKind,
  revokeMcpToken,
} from "../../data/mcpTokens";
import type { McpTokenItem } from "../../data/mcpTokens";
import { classifyApiError } from "../../data/problems";
import type { ApiProblem } from "../../data/problems";

type ConnectAiLoadProblem = ApiProblem | "tokensUnavailable";

export interface UseConnectAiResult {
  tokens: Array<McpTokenItem> | null;
  loading: boolean;
  loadProblem: ConnectAiLoadProblem | null;
  revoking: boolean;
  exporting: boolean;
  actionError: string | null;
  revokeError: string | null;
  retry: () => void;
  refresh: () => Promise<void>;
  revoke: (id: string) => Promise<boolean>;
  exportSummary: (anonymize: boolean) => Promise<string | null>;
  clearRevokeError: () => void;
  setActionError: (message: string | null) => void;
}

export function useConnectAi(options: { online: boolean }): UseConnectAiResult {
  const api = useApi();
  const [tokens, setTokens] = useState<Array<McpTokenItem> | null>(null);
  const [loadProblem, setLoadProblem] = useState<ConnectAiLoadProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [revoking, setRevoking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const unmountRef = useRef<AbortController | null>(null);
  const changesRef = useRef(0);
  // In-flight guards: state updates land a render later, so a fast double tap would get past a
  // check of `revoking` and send two requests.
  const revokingRef = useRef(false);
  const exportingRef = useRef(false);
  const loadList = useCallback(
    (
      signal: AbortSignal,
      onFailure: (error: unknown) => void,
      onSuccess?: () => void,
    ): Promise<void> => {
      function attemptLoad(): Promise<void> {
        const startedAt = changesRef.current;
        return listMcpTokens(api, signal).then(
          (list) => {
            if (signal.aborted) {
              return;
            }
            if (changesRef.current !== startedAt) {
              return attemptLoad();
            }
            setTokens(list);
            setLoadProblem(null);
            onSuccess?.();
          },
          (error: unknown) => {
            if (!signal.aborted) {
              onFailure(error);
            }
          },
        );
      }
      return attemptLoad();
    },
    [api],
  );

  useEffect(() => {
    if (!options.online) {
      return;
    }
    const controller = new AbortController();
    unmountRef.current = controller;
    void loadList(controller.signal, (error) => {
      const problem = classifyApiError(error);
      if (problem === "termsNotAccepted") {
        setLoadProblem("termsNotAccepted");
        return;
      }
      if (mcpTokenErrorKind(error) === "unavailable") {
        setTokens([]);
        setLoadProblem("tokensUnavailable");
        return;
      }
      setLoadProblem(problem);
    });
    return () => {
      controller.abort();
    };
  }, [loadList, options.online, attempt]);

  const refresh = useCallback(async () => {
    if (!options.online) {
      return;
    }
    const signal = unmountRef.current?.signal;
    if (!signal || signal.aborted) {
      return;
    }
    await loadList(signal, () => undefined);
  }, [loadList, options.online]);

  const revoke = useCallback(
    async (id: string) => {
      if (revokingRef.current) {
        return false;
      }
      revokingRef.current = true;
      setRevoking(true);
      setRevokeError(null);
      try {
        await revokeMcpToken(api, id);
        if (unmountRef.current?.signal.aborted) {
          return false;
        }
        changesRef.current += 1;
        setTokens((prev) =>
          prev ? prev.map((tok) => (tok.id === id ? { ...tok, isRevoked: true } : tok)) : prev,
        );
        return true;
      } catch (error) {
        if (!unmountRef.current?.signal.aborted) {
          setRevokeError(
            mcpTokenErrorKind(error) === "unavailable" ? TOKENS_UNAVAILABLE : REVOKE_FAILED,
          );
        }
        return false;
      } finally {
        revokingRef.current = false;
        if (!unmountRef.current?.signal.aborted) {
          setRevoking(false);
        }
      }
    },
    [api],
  );

  const exportSummary = useCallback(
    async (anonymize: boolean) => {
      if (exportingRef.current) {
        return null;
      }
      exportingRef.current = true;
      setExporting(true);
      setActionError(null);
      try {
        const { markdown } = await fetchContextPack(api, anonymize);
        return unmountRef.current?.signal.aborted ? null : markdown;
      } catch (error) {
        if (!unmountRef.current?.signal.aborted) {
          setActionError(
            mcpTokenErrorKind(error) === "dataAccessRequired" ? EXPORT_NEEDS_DATA : EXPORT_FAILED,
          );
        }
        return null;
      } finally {
        exportingRef.current = false;
        if (!unmountRef.current?.signal.aborted) {
          setExporting(false);
        }
      }
    },
    [api],
  );

  return {
    tokens,
    // Loading whenever the list is not yet known and no problem is shown, so coming back online
    // (or Try again) shows the skeleton, never an empty list.
    loading: options.online && tokens === null && loadProblem === null,
    loadProblem,
    revoking,
    exporting,
    actionError,
    revokeError,
    retry: () => {
      setLoadProblem(null);
      setAttempt((n) => n + 1);
    },
    refresh,
    revoke,
    exportSummary,
    clearRevokeError: () => setRevokeError(null),
    setActionError,
  };
}
