/**
 * What AI can use (owner, 20 Dec 2026) for the Connect AI screen: the saved choices, read when the
 * screen opens and on pull to refresh, and saved with a conditional PUT (web's `useAiDataAccess`).
 * Kept in this hook's state only, never in `queryClient` or `offlineCache`.
 */
import type { AiDataAccessResponse, AiDataSet } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { AI_DATA_ACCESS } from "@flump/copy/connectAi";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchAiDataAccess,
  isStaleAiDataAccessSave,
  saveAiDataAccess,
} from "../../data/aiDataAccess";
import { useApi } from "../../data/ApiProvider";
import { isRecentLoginRequired } from "../../data/household";

interface AiDataAccessChoice {
  dataSets: ReadonlyArray<AiDataSet>;
  showPersonalDetails: boolean;
}

/** Whether what is saved is this choice (the order of the data sets does not matter). */
const holds = (saved: AiDataAccessResponse, choice: AiDataAccessChoice) =>
  saved.showPersonalDetails === choice.showPersonalDetails &&
  saved.dataSets.length === choice.dataSets.length &&
  choice.dataSets.every((set) => saved.dataSets.includes(set));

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
  // The version the next save builds on. A ref, so a save started from an older render (the next in
  // a row of them) still sends the latest version rather than one already replaced.
  const latest = useRef<AiDataAccessResponse | null>(null);
  // Counts each save's start and end. A read that began before either could carry the choices from
  // before the save, so it is dropped rather than put a switch back.
  const saves = useRef(0);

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
    const savesBefore = saves.current;
    fetchAiDataAccess(api, controller.signal).then(
      (read) => {
        if (!controller.signal.aborted) {
          if (saves.current === savesBefore) {
            latest.current = read;
            setAccess(read);
          }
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
      if (!latest.current) {
        throw new Error(AI_DATA_ACCESS.saveFailed);
      }
      saves.current += 1;
      try {
        const saved = await saveAiDataAccess(api, latest.current, choice);
        latest.current = saved;
        if (!unmounted.current) {
          setAccess(saved);
        }
      } catch (error) {
        if (isStaleAiDataAccessSave(error)) {
          throw new Error(AI_DATA_ACCESS.conflict, { cause: error });
        }
        if (isRecentLoginRequired(error)) {
          throw new Error(RECENT_LOGIN, { cause: error });
        }
        // The answer can be lost after the choice was saved, or the choices changed elsewhere. Read
        // them back, so the switches show what is saved.
        const read = await fetchAiDataAccess(api).catch(() => null);
        if (read) {
          latest.current = read;
          if (!unmounted.current) {
            setAccess(read);
          }
        }
        if (!read || !holds(read, choice)) {
          throw new Error(AI_DATA_ACCESS.saveFailed, { cause: error });
        }
      } finally {
        saves.current += 1;
      }
    },
    [api],
  );

  return { access, status, reload, save };
}
