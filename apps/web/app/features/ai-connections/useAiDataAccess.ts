import { AiDataAccessResponse } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { AI_DATA_ACCESS } from "@flump/copy/connectAi";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetchVersioned } from "~/services/api-client";
import { BackendError, isRecentLoginRequired } from "~/services/backend-error";
import { CONFLICT_STATUS, versionEtag } from "~/services/conflict";

/** Shown when a save was refused because the choices changed somewhere else since they were read. */
export const DATA_ACCESS_CONFLICT = AI_DATA_ACCESS.conflict;
/** Shown for any other failed save; the backend's own text is never shown. */
export const DATA_ACCESS_SAVE_FAILED = AI_DATA_ACCESS.saveFailed;

/**
 * A stale save: 412 when the `If-Match` sent no longer matches, or 409 `conflict` when the version
 * in the body is not the latest (the backend checks both).
 */
export function isStaleSave(error: unknown): boolean {
  return (
    error instanceof BackendError &&
    (error.status === CONFLICT_STATUS || (error.status === 409 && error.code === "conflict"))
  );
}

export interface AiDataAccessChoice {
  dataSets: ReadonlyArray<AiDataSet>;
  showPersonalDetails: boolean;
}

export interface AiDataAccessApi {
  /** The saved choices; null while loading or when the read failed. */
  access: AiDataAccessResponse | null;
  status: "loading" | "ready" | "failed";
  /** Reads the saved choices again (after a stale save, or a failed read). */
  reload: () => void;
  /**
   * Saves the whole choice with the version last read (body and `If-Match`). Throws an Error whose
   * message is safe to show: DATA_ACCESS_CONFLICT for a stale save, else DATA_ACCESS_SAVE_FAILED.
   */
  save: (choice: AiDataAccessChoice) => Promise<void>;
}

/** Whether what is saved is this choice (the order of the data sets does not matter). */
const holds = (saved: AiDataAccessResponse, choice: AiDataAccessChoice) =>
  saved.showPersonalDetails === choice.showPersonalDetails &&
  saved.dataSets.length === choice.dataSets.length &&
  choice.dataSets.every((set) => saved.dataSets.includes(set));

/** The saved choices now, or null when they could not be read. */
const readBack = async () => {
  try {
    return await apiFetchVersioned("/ai-data-access", { schema: AiDataAccessResponse });
  } catch {
    return null;
  }
};

/**
 * The person's AI data access (owner, 20 Dec 2026): which data sets AI may read and whether names
 * and details are shown. Read on mount through the same-origin `/api` proxy and saved with a
 * conditional PUT, so a change made in another tab or on the phone is never overwritten.
 */
export function useAiDataAccess(): AiDataAccessApi {
  const [access, setAccess] = useState<AiDataAccessResponse | null>(null);
  const [status, setStatus] = useState<AiDataAccessApi["status"]>("loading");
  const [attempt, setAttempt] = useState(0);
  // The version the next save builds on. A ref, so a save started from an older render (the next in
  // a row of them) still sends the latest version rather than one already replaced.
  const latest = useRef<AiDataAccessResponse | null>(null);
  // The ETag of what was last read or saved; null before the first save (no ETag is sent then).
  const etag = useRef<string | null>(null);
  // Counts each save's start and end. A read that began before either could carry the choices from
  // before the save, so it is dropped rather than put a switch back.
  const saves = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const savesBefore = saves.current;
    apiFetchVersioned("/ai-data-access", {
      signal: controller.signal,
      schema: AiDataAccessResponse,
    })
      .then(({ data, etag: read }) => {
        if (controller.signal.aborted) {
          return;
        }
        if (saves.current === savesBefore) {
          etag.current = read;
          latest.current = data;
          setAccess(data);
        }
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setStatus("failed");
        }
      });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const save = useCallback<AiDataAccessApi["save"]>(async (choice) => {
    const base = latest.current;
    if (!base) {
      throw new Error(DATA_ACCESS_SAVE_FAILED);
    }
    const ifMatch = etag.current ?? versionEtag(base.updatedAt);
    saves.current += 1;
    try {
      const { data, etag: saved } = await apiFetchVersioned("/ai-data-access", {
        method: "PUT",
        schema: AiDataAccessResponse,
        body: {
          dataSets: [...choice.dataSets],
          showPersonalDetails: choice.showPersonalDetails,
          version: base.version,
        },
        ...(ifMatch && { ifMatch }),
      });
      etag.current = saved ?? versionEtag(data.updatedAt) ?? null;
      latest.current = data;
      setAccess(data);
    } catch (error) {
      if (isStaleSave(error)) {
        throw new Error(DATA_ACCESS_CONFLICT, { cause: error });
      }
      if (isRecentLoginRequired(error)) {
        throw error;
      }
      // The answer can be lost after the choice was saved, or the choices changed elsewhere. Read
      // them back, so the switches show what is saved.
      const read = await readBack();
      if (read) {
        etag.current = read.etag;
        latest.current = read.data;
        setAccess(read.data);
      }
      if (!read || !holds(read.data, choice)) {
        throw new Error(DATA_ACCESS_SAVE_FAILED, { cause: error });
      }
    } finally {
      saves.current += 1;
    }
  }, []);

  return { access, status, reload, save };
}
