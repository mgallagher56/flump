import { AiDataAccessResponse } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetchVersioned } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";
import { CONFLICT_STATUS, versionEtag } from "~/services/conflict";

/** Shown when a save was refused because the choices changed somewhere else since they were read. */
export const DATA_ACCESS_CONFLICT = "These settings changed somewhere else. Reload to see them.";
/** Shown for any other failed save; the backend's own text is never shown. */
export const DATA_ACCESS_SAVE_FAILED = "Your choices could not be saved. Try again in a moment.";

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

/**
 * The person's AI data access (owner, 20 Dec 2026): which data sets AI may read and whether names
 * and details are shown. Read on mount through the same-origin `/api` proxy and saved with a
 * conditional PUT, so a change made in another tab or on the phone is never overwritten.
 */
export function useAiDataAccess(): AiDataAccessApi {
  const [access, setAccess] = useState<AiDataAccessResponse | null>(null);
  const [status, setStatus] = useState<AiDataAccessApi["status"]>("loading");
  const [attempt, setAttempt] = useState(0);
  // The ETag of what was last read or saved; null before the first save (no ETag is sent then).
  const etag = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiFetchVersioned("/ai-data-access", {
      signal: controller.signal,
      schema: AiDataAccessResponse,
    })
      .then(({ data, etag: read }) => {
        if (controller.signal.aborted) {
          return;
        }
        etag.current = read;
        setAccess(data);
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

  const save = useCallback<AiDataAccessApi["save"]>(
    async (choice) => {
      if (!access) {
        throw new Error(DATA_ACCESS_SAVE_FAILED);
      }
      const ifMatch = etag.current ?? versionEtag(access.updatedAt);
      try {
        const { data, etag: saved } = await apiFetchVersioned("/ai-data-access", {
          method: "PUT",
          schema: AiDataAccessResponse,
          body: {
            dataSets: [...choice.dataSets],
            showPersonalDetails: choice.showPersonalDetails,
            version: access.version,
          },
          ...(ifMatch && { ifMatch }),
        });
        etag.current = saved ?? versionEtag(data.updatedAt) ?? null;
        setAccess(data);
      } catch (error) {
        throw new Error(isStaleSave(error) ? DATA_ACCESS_CONFLICT : DATA_ACCESS_SAVE_FAILED, {
          cause: error,
        });
      }
    },
    [access],
  );

  return { access, status, reload, save };
}
