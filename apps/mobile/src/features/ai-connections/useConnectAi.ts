import {
  CREATE_FAILED,
  DATA_ACCESS_REQUIRED,
  EXPORT_FAILED,
  EXPORT_NEEDS_DATA,
  RATE_LIMITED,
  REVOKE_FAILED,
  TOKENS_UNAVAILABLE,
} from "@flump/copy/connectAi";
/**
 * State and actions for the Connect AI screen (E12 S16, plan 9.10j).
 *
 * Security invariants (plan 9.11):
 * - `newlyCreatedToken` lives in local React state only — never in `queryClient`, `offlineCache`,
 *   logs, or persistent storage.
 * - Both unmount and navigation blur drop `newlyCreatedToken` immediately.
 */
import { NavigationContext } from "expo-router/react-navigation";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useApi } from "../../data/ApiProvider";
import {
  createMcpToken,
  fetchContextPack,
  listMcpTokens,
  mayHaveCreatedMcpToken,
  mcpTokenErrorKind,
  revokeMcpToken,
} from "../../data/mcpTokens";
import type { McpTokenExpiryDays, McpTokenItem } from "../../data/mcpTokens";
import { classifyApiError } from "../../data/problems";
import type { ApiProblem } from "../../data/problems";

type ConnectAiLoadProblem = ApiProblem | "tokensUnavailable";

function safeMessageFor(error: unknown, fallback: string): string {
  const kind = mcpTokenErrorKind(error);
  if (kind === "unavailable") {
    return TOKENS_UNAVAILABLE;
  }
  if (kind === "rateLimited") {
    return RATE_LIMITED;
  }
  if (kind === "dataAccessRequired") {
    return DATA_ACCESS_REQUIRED;
  }
  return fallback;
}

export interface UseConnectAiResult {
  tokens: Array<McpTokenItem> | null;
  loading: boolean;
  loadProblem: ConnectAiLoadProblem | null;
  newlyCreatedToken: string | null;
  creating: boolean;
  revoking: boolean;
  exporting: boolean;
  actionError: string | null;
  revokeError: string | null;
  retry: () => void;
  refresh: () => Promise<void>;
  create: (input: {
    name: string;
    expiryDays: McpTokenExpiryDays;
    allowStaging: boolean;
  }) => Promise<boolean>;
  revoke: (id: string) => Promise<boolean>;
  exportSummary: (anonymize: boolean) => Promise<string | null>;
  clearRevokeError: () => void;
  setActionError: (message: string | null) => void;
}

export function useConnectAi(options: {
  online: boolean;
  subscribeBlur?: (listener: () => void) => () => void;
}): UseConnectAiResult {
  const api = useApi();
  const navigation = useContext(NavigationContext);
  const [tokens, setTokens] = useState<Array<McpTokenItem> | null>(null);
  const [loadProblem, setLoadProblem] = useState<ConnectAiLoadProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const unmountRef = useRef<AbortController | null>(null);
  const changesRef = useRef(0);
  // In-flight guards: state updates land a render later, so a fast double tap would get past a
  // check of `creating` and send two requests (two tokens).
  const creatingRef = useRef(false);
  const revokingRef = useRef(false);
  const exportingRef = useRef(false);
  // Counts blurs, so a create that answers after the person left drops the one-time token.
  const blursRef = useRef(0);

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
      setNewlyCreatedToken(null);
    };
  }, [loadList, options.online, attempt]);

  const subscribeBlur = options.subscribeBlur;
  // Drop the one-time token from memory immediately when navigating away.
  useEffect(() => {
    const onBlur = () => {
      blursRef.current += 1;
      setNewlyCreatedToken(null);
    };
    if (subscribeBlur) {
      return subscribeBlur(onBlur);
    }
    if (!navigation || typeof navigation.addListener !== "function") {
      return;
    }
    return navigation.addListener("blur", onBlur);
  }, [navigation, subscribeBlur]);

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

  const create = useCallback(
    async (input: { name: string; expiryDays: McpTokenExpiryDays; allowStaging: boolean }) => {
      if (creatingRef.current) {
        return false;
      }
      creatingRef.current = true;
      const blursAtStart = blursRef.current;
      setCreating(true);
      setActionError(null);
      try {
        const created = await createMcpToken(api, input);
        if (unmountRef.current?.signal.aborted) {
          return false;
        }
        changesRef.current += 1;
        // Left the screen while the create was in flight: never hold the token while the person is
        // away. The row below still lists the connection as Active, so it can be disconnected.
        if (blursRef.current === blursAtStart) {
          setNewlyCreatedToken(created.rawToken);
        }
        setTokens((prev) => [
          {
            id: created.id,
            name: created.name,
            tokenPrefix: created.tokenPrefix,
            scopes: created.scopes,
            anonymizeInstitutions: created.anonymizeInstitutions,
            expiresAt: created.expiresAt,
            lastUsedAt: null,
            totalToolCalls: 0,
            createdAt: created.createdAt,
            isRevoked: false,
            isExpired: false,
          },
          ...(prev ?? []),
        ]);
        return true;
      } catch (error) {
        if (mayHaveCreatedMcpToken(error)) {
          const signal = unmountRef.current?.signal;
          if (signal && !signal.aborted) {
            void loadList(signal, () => undefined);
          }
        }
        if (!unmountRef.current?.signal.aborted) {
          setActionError(safeMessageFor(error, CREATE_FAILED));
        }
        return false;
      } finally {
        creatingRef.current = false;
        if (!unmountRef.current?.signal.aborted) {
          setCreating(false);
        }
      }
    },
    [api, loadList],
  );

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
          setRevokeError(safeMessageFor(error, REVOKE_FAILED));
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
    newlyCreatedToken: options.online ? newlyCreatedToken : null,
    creating,
    revoking,
    exporting,
    actionError,
    revokeError,
    retry: () => {
      setLoadProblem(null);
      setAttempt((n) => n + 1);
    },
    refresh,
    create,
    revoke,
    exportSummary,
    clearRevokeError: () => setRevokeError(null),
    setActionError,
  };
}
