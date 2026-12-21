import { useSegments } from "expo-router";
import { useLayoutEffect, useRef } from "react";
import { sessionHoldsData } from "../auth/sessionMachine";
import { useSession } from "../auth/SessionProvider";
import { countScreenView, screenUrl } from "../data/visitCounting";

/**
 * Counting visits (privacy notice 0.11): one view each time the person moves to another screen,
 * as web's `useCountPageViews`. The address is the route's name from Expo Router's segments, never
 * its params (`/accounts/:id`, `/learn/:id`). The same screen is never sent twice in a row (React's
 * development double effects included).
 *
 * Only while someone is signed in (round 18 condition: signed in or restored offline, the states
 * in which the signed-in shell shows). Signed out, on a signed-out route (`(signed-out)/tools`,
 * `auth/callback`) and on a development screen, it passes null: nothing is sent, and named events
 * wait for the next counted screen. Does nothing when counting is off (`data/visitCounting.ts`).
 */
export function useCountScreenViews(count: (url: string | null) => void = countScreenView): void {
  const segments = useSegments();
  const status = useSession()?.state.status;
  const signedIn = status !== undefined && sessionHoldsData(status);
  const url = signedIn ? screenUrl(segments) : null;
  const lastSent = useRef<string | null | undefined>(undefined);
  // A layout effect: it runs before any passive effect, so a newly shown screen that sends an event
  // on mount files it under its own address, not the previous screen's.
  useLayoutEffect(() => {
    if (lastSent.current === url) {
      return;
    }
    lastSent.current = url;
    count(url);
  }, [url, count]);
}
