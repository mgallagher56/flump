/**
 * What AI can use (owner, 20 Dec 2026) for the Connect AI screen: the saved choices, read when the
 * screen opens and on pull to refresh, and saved with a conditional PUT (web's `useAiDataAccess`).
 * Kept in this hook's state only, never in `queryClient` or `offlineCache`.
 */
import type { AiDataAccessResponse, AiDataSet } from "@flump/api-contract";
import { AI_DATA_ACCESS } from "@flump/copy/connectAi";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchAiDataAccess,
  isStaleAiDataAccessSave,
  saveAiDataAccess,
} from "../../data/aiDataAccess";
import { useApi } from "../../data/ApiProvider";

interface AiDataAccessChoice {
  dataSets: ReadonlyArray<AiDataSet>;
  showPersonalDetails: boolean;
}

export interface UseAiDataAccessResult {
  /** The saved choices; null while loading or when the read failed. */
  access: AiDataAccessResponse | null;
  status: "loading" | "ready" | "failed";
  reload: () => void;
  /** Throws an Error whose message is safe to show: the conflict line or the fixed save line. */
  save: (choice: AiDataAccessChoice) => Promise<void>;
}

export function useAiDataAccess(options: { online: boolean }): UseAiDataAccessResult {
  const api = useApi();
  const [access, setAccess] = useState<AiDataAccessResponse | null>(null);
  const [status, setStatus] = useState<UseAiDataAccessResult["status"]>("loading");
  const [attempt, setAttempt] = useState(0);
  const unmounted = useRef(false);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  useEffect(() => {
    if (!options.online) {
      return;
    }
    const controller = new AbortController();
    fetchAiDataAccess(api, controller.signal).then(
      (read) => {
        if (!controller.signal.aborted) {
          setAccess(read);
          setStatus("ready");
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setStatus("failed");
        }
      },
    );
    return () => controller.abort();
  }, [api, options.online, attempt]);

  const reload = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const save = useCallback(
    async (choice: AiDataAccessChoice) => {
      if (!access) {
        throw new Error(AI_DATA_ACCESS.saveFailed);
      }
      try {
        const saved = await saveAiDataAccess(api, access, choice);
        if (!unmounted.current) {
          setAccess(saved);
        }
      } catch (error) {
        throw new Error(
          isStaleAiDataAccessSave(error) ? AI_DATA_ACCESS.conflict : AI_DATA_ACCESS.saveFailed,
          { cause: error },
        );
      }
    },
    [access, api],
  );

  return { access, status, reload, save };
}
