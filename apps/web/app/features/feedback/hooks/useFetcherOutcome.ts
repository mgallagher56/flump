import { useCallback, useEffect, useRef, useState } from "react";

interface FetcherLike {
  state: "idle" | "submitting" | "loading";
  data?: unknown;
}

export type FetcherOutcomeStatus = "idle" | "pending" | "failed" | "succeeded";

const GENERIC_ERROR = "We could not complete that. Try again.";

/**
 * Tracks the result of one fetcher submission so confirmed destructive actions can stay open
 * while they run and show the action's `{ success: false, error }` text when they fail.
 * Call `begin()` immediately before `fetcher.submit(...)`. A result that is the same object as
 * the one present at `begin()` is a stale answer from an earlier submission and is ignored.
 */
export function useFetcherOutcome(
  fetcher: FetcherLike,
  opts: {
    onSuccess?: () => void;
    /** The action's whole answer, for one that says more than its error text. */
    onFailure?: (answer: unknown) => void;
  } = {},
) {
  const [status, setStatus] = useState<FetcherOutcomeStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const baseline = useRef<unknown>(undefined);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const begin = useCallback(() => {
    baseline.current = fetcher.data;
    setError(null);
    setStatus("pending");
  }, [fetcher.data]);

  const dismiss = useCallback(() => {
    setError(null);
    setStatus("idle");
  }, []);

  useEffect(() => {
    if (status !== "pending" || fetcher.state !== "idle" || fetcher.data === baseline.current) {
      return;
    }
    const result = fetcher.data as { success?: boolean; error?: unknown } | undefined;
    if (result?.success === false) {
      setError(typeof result.error === "string" && result.error ? result.error : GENERIC_ERROR);
      setStatus("failed");
      optsRef.current.onFailure?.(fetcher.data);
      return;
    }
    setStatus("succeeded");
    optsRef.current.onSuccess?.();
  }, [status, fetcher.state, fetcher.data]);

  return { status, error, pending: status === "pending", begin, dismiss };
}
