import { useEffect, useRef, useState } from "react";

/** How often the return page reads the entitlement again. */
const POLL_INTERVAL_MS = 2000;
/** How long it keeps reading before it says the payment can take a few minutes. */
const POLL_LIMIT_MS = 30_000;

export type PlusPollStatus = "checking" | "plus" | "timeout";

/**
 * After Stripe Checkout: reads the entitlement every 2 seconds (`load`) until `plus` is true or 30
 * seconds have passed, then stops. Stops on unmount too. Plus wins at any time, even after the
 * limit, since the webhook can land late.
 */
export function useEntitlementPoll(plus: boolean, load: () => void): PlusPollStatus {
  const [timedOut, setTimedOut] = useState(false);
  const latestLoad = useRef(load);
  useEffect(() => {
    latestLoad.current = load;
  }, [load]);

  useEffect(() => {
    if (plus || timedOut) {
      return;
    }
    const interval = setInterval(() => latestLoad.current(), POLL_INTERVAL_MS);
    const limit = setTimeout(() => setTimedOut(true), POLL_LIMIT_MS);
    return () => {
      clearInterval(interval);
      clearTimeout(limit);
    };
  }, [plus, timedOut]);

  if (plus) {
    return "plus";
  }
  return timedOut ? "timeout" : "checking";
}
