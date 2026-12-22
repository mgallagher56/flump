import type { BillingPlan } from "@flump/api-contract";
import { useEffect, useState } from "react";
import { useFetcher } from "react-router";
import type { BillingActionData, BillingIntent, BillingOutcome } from "./billing";
import { PLUS_PAGE_PATH } from "./plusCopy";
import type { PlanPeople } from "./plusPlans";

/** The Plus page's index route, which holds the billing action. */
const BILLING_ACTION_PATH = `${PLUS_PAGE_PATH}?index`;

/** Sends the browser to a Stripe page (Checkout or the customer portal). */
const goTo = (url: string) => window.location.assign(url);

export interface BillingSession {
  /** Asks the backend for a Stripe page and, once it answers, sends the browser there. */
  start: (intent: BillingIntent, plan?: BillingPlan, people?: PlanPeople) => void;
  /**
   * True from the click until the browser leaves for Stripe (or the call fails), and false again
   * when the page is restored from the back/forward cache after leaving.
   */
  pending: boolean;
  /** Why the last call gave no page, or null. */
  outcome: BillingOutcome | null;
}

/**
 * Opens Stripe Checkout or the customer portal through the billing action: the backend makes the
 * session with the person's token on the server, and the browser goes to the address it returns.
 * `go` is replaceable for tests.
 */
export function useBillingSession(go: (url: string) => void = goTo): BillingSession {
  const fetcher = useFetcher<BillingActionData>();
  const settled = fetcher.state === "idle" ? fetcher.data : undefined;
  const leaving = settled && "url" in settled ? settled : null;
  // Set when the browser comes back to this page from the back/forward cache after leaving for
  // Stripe: the page is restored as it was left, so without this the button stays busy.
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    if (leaving) {
      go(leaving.url);
    }
  }, [leaving, go]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setRestored(true);
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  return {
    start: (intent, plan, people = 1) => {
      setRestored(false);
      void fetcher.submit(
        { intent, ...(plan && { plan }), ...(people === 2 && { people: "2" }) },
        {
          method: "post",
          action: BILLING_ACTION_PATH,
        },
      );
    },
    // Still pending once the address is back: the page is about to leave.
    pending: fetcher.state !== "idle" || (leaving !== null && !restored),
    outcome: settled && "outcome" in settled ? settled.outcome : null,
  };
}
