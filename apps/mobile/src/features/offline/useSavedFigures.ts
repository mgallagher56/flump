/**
 * The saved figures while restored offline (E12 S7), for the session gate's shell:
 * - loads the sealed cache into the query cache once per offline spell, and only while `canRead`
 *   (the signed-in shell is showing: never behind the app lock or the iOS app switcher cover);
 *   when the connection drops mid-session with no sealed file (none written yet, or no cache on
 *   this phone), the figures already in memory are the ones shown, with their own time;
 * - tries a quiet reconnect every 30 seconds and whenever the app comes back to the front;
 * - keeps every read it can show in memory for the whole spell (`holdReads`), so no page's read is
 *   dropped while nothing observes it;
 * - once signed in again, marks every read stale, so the screens fetch fresh figures at once;
 * - checks the figures' age each minute while they show, and past 7 days (or with the clock turned
 *   back) forgets them and leaves the offline screen in their place.
 */
import { QueryClientContext } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { holdReads, keysWithData } from "../../data/holdReads";
import { CACHED_READ_KEYS, isOptionalRead } from "../../data/offlineCache";
import type { OfflineCache, SavedFigures } from "../../data/offlineCache";
import { queryKeys } from "../../data/queryKeys";

/**
 * When quiet reconnects are tried while the app is open and offline: soon at first, then less
 * often, at most every 30 seconds. The steps start again whenever the saved figures change (shown,
 * or forgotten for their age), since then no screen reads data and nothing else would try.
 */
export const RECONNECT_STEPS_MS = [5000, 10_000, 20_000, 30_000] as const;
/** The longest wait between two quiet reconnects. */
export const RECONNECT_EVERY_MS = 30_000;
/** How often the saved figures' age is checked while they show. */
export const AGE_CHECK_EVERY_MS = 60_000;

export interface SavedFiguresState {
  /** The saved figures' oldest time, or null: none, too old, or not loaded. */
  saved: SavedFigures | null;
  /** The cache is still being read: neither the figures nor the offline screen yet. */
  restoring: boolean;
  /** A reconnect asked for by Try again is running. */
  checking: boolean;
  tryAgain: () => void;
  /**
   * Whether a figure saved at this time may still show (the cache's 7 days, the clock not turned
   * back), for a page that judges its own optional read; absent with no cache on this phone, where
   * nothing is aged.
   */
  isFresh?: (savedAt: number) => boolean;
}

type Phase = "idle" | "restoring" | "done";

export function useSavedFigures({
  cache,
  offline,
  canRead,
  reconnect,
  canReadNow,
}: {
  cache: OfflineCache | undefined;
  offline: boolean;
  /**
   * Read now, not at the last render: still restoredOffline, and nothing (the app lock, the iOS
   * switcher cover) over the shell? Asked right before the figures go into memory.
   */
  canReadNow: () => boolean;
  canRead: boolean;
  reconnect: () => Promise<void>;
}): SavedFiguresState {
  // Read without throwing: outside the data layer (a misconfigured build) nothing is restored.
  const queryClient = useContext(QueryClientContext);
  const [phase, setPhase] = useState<Phase>("idle");
  const [saved, setSaved] = useState<SavedFigures | null>(null);
  const [checking, setChecking] = useState(false);
  const wasOffline = useRef(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  useEffect(() => {
    if (!offline) {
      setPhase("idle");
      setSaved(null);
      // Back online: what was read from the cache (or failed to load) is fetched again now.
      if (wasOffline.current) {
        void queryClient?.invalidateQueries({ queryKey: queryKeys.all });
      }
      wasOffline.current = false;
      return;
    }
    wasOffline.current = true;
    if (!queryClient || !canRead || phase !== "idle") {
      return;
    }
    if (!cache) {
      // No cache on this phone: only figures still in memory from before a drop can show.
      setSaved(heldFigures(queryClient));
      setPhase("done");
      return;
    }
    setPhase("restoring");
    void cache
      .restore(queryClient, canReadNow)
      .catch(() => null)
      .then((figures) => {
        if (!mounted.current) {
          return;
        }
        // Stopped because the lock came on (not because nothing was saved): try again once the
        // shell shows. After a sign-out the state is not offline, which resets this anyway.
        if (!figures && !canReadNow()) {
          return setPhase("idle");
        }
        setSaved(figures ?? heldFigures(queryClient));
        setPhase("done");
      });
  }, [offline, canRead, cache, queryClient, phase, canReadNow]);

  // Every read this spell can show stays in memory until the app is back online: the sealed reads
  // are put back only once per spell, so a read no page observes (the retirement plan, the work log)
  // would otherwise be dropped after the query client's `gcTime` and its page would show `Offline`.
  // Held again once the restore is done, so the reads it put back are held too.
  useEffect(() => {
    if (!offline || !queryClient) {
      return;
    }
    return holdReads(queryClient, [
      ...CACHED_READ_KEYS,
      ...keysWithData(queryClient, queryKeys.all),
    ]);
  }, [offline, queryClient, phase]);

  // Past the age limit while on screen: forgotten, and the offline screen takes their place.
  useEffect(() => {
    if (!offline || !saved || !cache) {
      return;
    }
    const check = () => {
      if (cache.isFresh(saved.savedAt)) {
        return;
      }
      queryClient?.removeQueries({ queryKey: queryKeys.all });
      setSaved(null);
      void cache.wipe();
    };
    const timer = setInterval(check, AGE_CHECK_EVERY_MS);
    // iOS stops timers in the background: check again whenever the app comes back to the front.
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        check();
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [offline, saved, cache, queryClient]);

  useEffect(() => {
    if (!offline || !canRead) {
      return;
    }
    let step = 0;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const wait = RECONNECT_STEPS_MS[Math.min(step, RECONNECT_STEPS_MS.length - 1)];
      step += 1;
      timer = setTimeout(() => {
        // Not from the background, where timers may still fire on Android.
        if (AppState.currentState !== "background") {
          void reconnect();
        }
        schedule();
      }, wait);
    };
    schedule();
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        void reconnect();
      }
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [offline, canRead, reconnect, saved]);

  // One function per cache, so the shell's value does not change on every render.
  const isFresh = useMemo(
    () => (cache ? (savedAt: number) => cache.isFresh(savedAt) : undefined),
    [cache],
  );

  const tryAgain = useCallback(() => {
    setChecking(true);
    void reconnect().finally(() => {
      if (mounted.current) {
        setChecking(false);
      }
    });
  }, [reconnect]);

  return {
    saved: offline ? saved : null,
    restoring: offline && Boolean(queryClient) && phase !== "done",
    checking,
    tryAgain,
    isFresh,
  };
}

/**
 * The figures already in memory (a drop mid-session with no sealed file to read), as the oldest time
 * Flump sent one of them; null when none are held, as on a cold start. Nothing is written anywhere:
 * the cache's rules are untouched.
 */
function heldFigures(queryClient: QueryClient): SavedFigures | null {
  let oldest = Number.POSITIVE_INFINITY;
  for (const query of queryClient.getQueryCache().findAll({ queryKey: queryKeys.all })) {
    // An optional read (the retirement plan) is judged by its own page, never aged with the rest.
    if (query.state.data === undefined || isOptionalRead(query.queryKey)) {
      continue;
    }
    oldest = Math.min(oldest, query.state.dataUpdatedAt);
  }
  return Number.isFinite(oldest) ? { savedAt: oldest } : null;
}
