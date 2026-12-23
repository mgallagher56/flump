import type { TermsStatusResponse } from "@flump/api-contract";
import type { TermsAcceptanceError } from "@flump/copy/terms";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useApi } from "../../data/ApiProvider";
import { acceptTerms, fetchTermsStatus } from "../../data/terms";

export interface TermsAcceptance {
  /** The versions to read; null while they load, or when they could not be read. */
  readonly status: TermsStatusResponse | null;
  readonly loadFailed: boolean;
  readonly saving: boolean;
  readonly error: TermsAcceptanceError | null;
  readonly reload: () => void;
  readonly accept: () => void;
}

/**
 * The terms screen's read and its one write. Plain state, not the query cache: the answer is about
 * this moment and must never be shown again from a cache, and the screen also stands outside the
 * signed-in shell.
 */
export function useTermsAcceptance(onAccepted: () => void): TermsAcceptance {
  const api = useApi();
  const [status, setStatus] = useState<TermsStatusResponse | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<TermsAcceptanceError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const carryOn = useEffectEvent(onAccepted);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!api) {
      return;
    }
    const controller = new AbortController();
    fetchTermsStatus(api, controller.signal).then(
      (read) => {
        if (controller.signal.aborted) {
          return;
        }
        // Agreed meanwhile, on the website or in another tab of the app: nothing left to ask.
        if (read.required) {
          setStatus(read);
        } else {
          carryOn();
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      },
    );
    return () => controller.abort();
  }, [api, attempt]);

  const reload = () => {
    setStatus(null);
    setLoadFailed(false);
    setAttempt((n) => n + 1);
  };

  const accept = async () => {
    if (!api || !status || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(null);
    const outcome = await acceptTerms(api, status);
    inFlight.current = false;
    // The person has moved on, to "Delete your account" say: the agreement stands, and coming back
    // here reads it, but nothing takes them off the page they opened.
    if (!mounted.current) {
      return;
    }
    setSaving(false);
    if (outcome === "accepted") {
      onAccepted();
      return;
    }
    setError(outcome);
    if (outcome === "changed") {
      reload();
    }
  };

  return {
    status,
    loadFailed: loadFailed || !api,
    saving,
    error,
    reload,
    accept: () => void accept(),
  };
}
