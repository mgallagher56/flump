import { useSegments } from "expo-router";
import { useEffect, useRef } from "react";
import { countScreenView, screenUrl } from "../data/visitCounting";

/**
 * Counting visits (privacy notice 0.11): one view each time the person moves to another screen,
 * as web's `useCountPageViews`. The address is the route's name from Expo Router's segments, never
 * its params (`/accounts/:id`, `/learn/:id`). The same screen is never sent twice in a row (React's
 * development double effects included), and development-only screens are never sent. Does nothing
 * when counting is off (`data/visitCounting.ts`).
 */
export function useCountScreenViews(count: (url: string) => void = countScreenView): void {
  const segments = useSegments();
  const url = screenUrl(segments);
  const lastSent = useRef<string | null>(null);
  useEffect(() => {
    if (url === null || lastSent.current === url) {
      return;
    }
    lastSent.current = url;
    count(url);
  }, [url, count]);
}
