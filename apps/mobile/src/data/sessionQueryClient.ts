/**
 * One query cache for each signed-in session (plan 5.2). Signing out does not empty the cache in
 * place: it is let go, and a new one takes its place. A save or read still under way when the person
 * signed out holds the old cache, so whatever it writes when Flump answers (a name, pay, a list)
 * lands in a cache nothing shows, keeps or saves to the phone, never in the next person's.
 */
import type { QueryClient } from "@tanstack/react-query";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createQueryClient } from "./queryClient";
import type { QueryClientOptions } from "./queryClient";
import { forgetUnansweredTaxWrites } from "./unansweredTaxWrites";

/** What the old cache held goes from memory, and its reads stop: nothing is left to answer. */
function letGo(client: QueryClient): void {
  void client.cancelQueries().catch(() => undefined);
  client.clear();
  forgetUnansweredTaxWrites(client);
}

/**
 * The cache for whoever is signed in now. A new one each time the session stops holding data
 * (`sessionHoldsData`), chosen while rendering, so no screen drawn after sign-out ever reads the old
 * one. Screens drawn signed out share the next session's cache: they hold nobody's data.
 */
export function useSessionQueryClient(
  signedIn: boolean,
  options: QueryClientOptions = {},
): QueryClient {
  const [held, setHeld] = useState(() => ({ client: createQueryClient(options), signedIn }));
  let current = held;
  if (held.signedIn !== signedIn) {
    current = {
      client: held.signedIn ? createQueryClient(options) : held.client,
      signedIn,
    };
    setHeld(current);
  }
  const { client } = current;
  // Once the screens of the session have gone: the old cache is emptied as it is let go.
  useLayoutEffect(() => () => letGo(client), [client]);
  return client;
}

/**
 * Whether `queryClient` is still the cache of the moment. What a session's screens were handed (the
 * API client, the outbox) asks this before it sends or keeps anything, so a save chained after one
 * that answered late never goes out with the next person's token, or waits for them.
 */
export function useStillCurrent(queryClient: QueryClient): (client: QueryClient) => boolean {
  const latest = useRef(queryClient);
  // In the commit that brings a new cache, before any answer can arrive.
  useLayoutEffect(() => {
    latest.current = queryClient;
  }, [queryClient]);
  return useCallback((client: QueryClient) => latest.current === client, []);
}
