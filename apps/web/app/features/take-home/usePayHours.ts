import { PayHoursChangeResponse, PayHoursListResponse } from "@flump/api-contract";
import type { CreatePayHoursRequest } from "@flump/api-contract";
import { HOURS_LOG } from "@flump/copy/pay";
import { useCallback, useEffect, useState } from "react";
import { useRevalidator } from "react-router";
import { apiFetch } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";

export type PayHoursList = PayHoursListResponse;

export interface PayHoursApi {
  /** Null while loading. */
  list: PayHoursList | null;
  loadError: string | null;
  add: (input: CreatePayHoursRequest) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

/**
 * The hours log on the Pay page. Each add or remove answers with the list as it now stands, and
 * the server has saved the salary the hours set, so the page's loaders read the profile again.
 */
export function usePayHours(): PayHoursApi {
  const [list, setList] = useState<PayHoursList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { revalidate } = useRevalidator();

  useEffect(() => {
    const controller = new AbortController();
    apiFetch("/user-profile/pay-hours", { schema: PayHoursListResponse, signal: controller.signal })
      .then(setList)
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadError(HOURS_LOG.loadFailed);
        }
      });
    return () => controller.abort();
  }, []);

  /** Reads the log again; a failure keeps the list as it is (the remove error already shows). */
  const reload = useCallback(() => {
    apiFetch("/user-profile/pay-hours", { schema: PayHoursListResponse })
      .then(setList)
      .catch(() => {});
  }, []);

  const add = useCallback(
    async (input: CreatePayHoursRequest) => {
      try {
        setList(
          await apiFetch("/user-profile/pay-hours", {
            method: "POST",
            schema: PayHoursChangeResponse,
            body: input,
          }),
        );
      } catch (error) {
        const overlap = error instanceof BackendError && error.status === 409;
        throw new Error(overlap ? HOURS_LOG.overlap : HOURS_LOG.saveFailed, {
          cause: error,
        });
      }
      void revalidate();
    },
    [revalidate],
  );

  const remove = useCallback(
    async (id: string) => {
      try {
        setList(
          await apiFetch(`/user-profile/pay-hours/${encodeURIComponent(id)}`, {
            method: "DELETE",
            schema: PayHoursChangeResponse,
          }),
        );
      } catch (error) {
        // A 404 means the stretch is gone already (removed on another device): that is the
        // outcome asked for, so read the log and the profile again and report no failure.
        const gone = error instanceof BackendError && error.status === 404;
        reload();
        if (!gone) {
          throw new Error(HOURS_LOG.removeFailed, { cause: error });
        }
      }
      void revalidate();
    },
    [reload, revalidate],
  );

  return { list, loadError, add, remove };
}
