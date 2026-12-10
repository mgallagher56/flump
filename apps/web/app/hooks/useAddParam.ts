import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { ADD_PARAM } from "~/components/navigation/quickActions";

/**
 * Opens a page's add flow from its deep link (`?add=1`, as Accounts reads it): on arrival, and
 * when the link is followed again while the page is open (the phone quick actions menu), it calls
 * `open` once, then drops the parameter (others kept) so a reload or Back does not reopen it.
 */
export function useAddParam(open: () => void): void {
  const [params, setParams] = useSearchParams();
  const value = params.get(ADD_PARAM);
  // The latest `open`, so the effect below runs on the parameter alone. Kept in step by an effect
  // declared first, so it is current when the one below runs.
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    if (value === null) {
      return;
    }
    if (value === "1") {
      openRef.current();
    }
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(ADD_PARAM);
        return next;
      },
      // Same page: clearing the parameter never moves the reader.
      { replace: true, preventScrollReset: true },
    );
  }, [value, setParams]);
}
