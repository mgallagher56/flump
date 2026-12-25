/**
 * Hands the edits waiting to sync (`outbox.ts`, 11 December 2026) to the write hooks and screens.
 * While the session is signed in (Flump answers) it sends what waits: when the session comes back,
 * when the app comes back to the front, after each new edit made online, and when a read lands
 * while edits wait (a save kept because Flump could not be reached with the network up), and on a
 * timer with backoff while any wait (`sendRetry.ts`). A read that lands while an edit to it waits
 * is shown with the edit again, so a refresh never hides a change the person made.
 */
import type { ApiClient } from "@flump/api-client";
import { hashKey } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import { AppState } from "react-native";
import { OFFLINE_EDITS } from "../copy/offline";
import { ChangesWaitContext } from "../device/changesWait";
import { holdReads } from "./holdReads";
import { changesWatched, createOutbox, waitsToSend } from "./outbox";
import type { EditsDevice, Outbox, OutboxState, QueuedEdit, WatchedRow } from "./outbox";
import { OUTBOX_KINDS } from "./outboxKinds";
import { startSendRetry } from "./sendRetry";
import type { Foreground } from "./sendRetry";
import { useStillCurrent } from "./sessionQueryClient";

/** The app's own place in front or behind, as React Native reports it. */
const appForeground: Foreground = {
  // "unknown" at launch on some phones counts as in front; only the background pauses.
  active: () => AppState.currentState !== "background",
  subscribe(listener) {
    const sub = AppState.addEventListener("change", listener);
    return () => sub.remove();
  },
};

export interface OutboxContextValue {
  outbox: Outbox;
  /** The session cannot reach Flump now: a save is kept to send later. */
  offline: boolean;
  /** The accounts whose change was kept here and not yet said so (`useKeptAccountNotice`). */
  keptNotices: KeptNotices;
}

/**
 * The accounts whose latest change from this phone was kept here to send later (offline, or Flump
 * could not be reached), not yet said so to the person. Owned by the provider beside the outbox:
 * a notice goes once a page shows it, once its change is with Flump or thrown away, and with the
 * wipe at sign-out, so none is left for a later visit or the next person.
 */
interface KeptNotices {
  /** A change to account `id` was kept here. */
  note(id: string): void;
  /** Takes the notices `matches` picks: true when there was one to show. */
  take(matches: (id: string) => boolean): boolean;
  subscribe(listener: () => void): () => void;
}

function createKeptNotices() {
  const ids = new Set<string>();
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    note(id: string) {
      ids.add(id);
      notify();
    },
    take(matches: (id: string) => boolean) {
      const taken = [...ids].filter(matches);
      for (const id of taken) {
        ids.delete(id);
      }
      return taken.length > 0;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Forgets every notice whose change no longer waits: sent, thrown away, or wiped. */
    keepWaiting(waiting: ReadonlySet<string>) {
      // Deleting the entry being visited is safe in a Set's own loop.
      for (const id of ids) {
        if (!waiting.has(id)) {
          ids.delete(id);
        }
      }
    },
  };
}

const OutboxContext = createContext<OutboxContextValue | null>(null);

const EMPTY: OutboxState = { edits: [], sending: false };

export function OutboxProvider({
  device,
  api,
  queryClient,
  offline,
  children,
}: {
  /** Absent where the platform gives no folder for the file: offline saving stays off. */
  device?: EditsDevice;
  api: ApiClient | null;
  queryClient: QueryClient;
  offline: boolean;
  children: ReactNode;
}) {
  const [outbox] = useState<Outbox | null>(() =>
    device
      ? createOutbox({
          store: device.store,
          owner: () => device.owner(),
          api,
          queryClient,
          kinds: OUTBOX_KINDS,
          now: Date.now,
          newId: () => device.newId(),
        })
      : null,
  );
  const [keptNotices] = useState(createKeptNotices);

  // A kept notice lasts only while its change waits here: sent, thrown away or wiped, it goes.
  useEffect(() => {
    if (!outbox) {
      return;
    }
    return outbox.subscribe(({ edits }) =>
      keptNotices.keepWaiting(new Set(edits.map((edit) => edit.target))),
    );
  }, [outbox, keptNotices]);

  // The client of the moment: the session may make a new one after the outbox was made.
  useEffect(() => {
    outbox?.setApi(api);
  }, [outbox, api]);

  // And the cache of the moment: each signed-in session has its own (`useSessionQueryClient`).
  const stillCurrent = useStillCurrent(queryClient);
  useLayoutEffect(() => {
    outbox?.setQueryClient(queryClient);
  }, [outbox, queryClient]);

  // Sign-out and the other wipes clear the file; memory follows.
  useEffect(() => {
    if (!device || !outbox) {
      return;
    }
    return device.subscribeCleared(() => void outbox.wipe());
  }, [device, outbox]);

  // A read fetched or put back while an edit to it waits shows the edit again.
  useEffect(() => {
    if (!outbox) {
      return;
    }
    let showing = false;
    return queryClient.getQueryCache().subscribe((event) => {
      if (showing || event.type !== "updated" || event.action.type !== "success") {
        return;
      }
      // Looked up by the cache's own key hash: the event carries its key untyped.
      const shown = new Map(outbox.shownKeys().map((key) => [hashKey(key), key]));
      const queryKey = shown.get(event.query.queryHash);
      if (!queryKey) {
        return;
      }
      const updatedAt: number = event.query.state.dataUpdatedAt;
      // Its own writes come back here as updates too: they are not shown again. A read Flump just
      // answered (not one written here) sends an unanswered add again before showing it.
      showing = true;
      try {
        outbox.showIn(queryKey, updatedAt, event.action.manual !== true);
      } finally {
        showing = false;
      }
    });
  }, [outbox, queryClient]);

  // A read an edit waits in is kept in memory until the edit is with Flump: dropped while no page
  // observed it, it could not be read again while Flump does not answer, and the edit would vanish.
  useEffect(() => {
    if (!outbox) {
      return;
    }
    let shown = "";
    let release = () => {};
    const follow = () => {
      const keys = outbox.shownKeys();
      const next = JSON.stringify(keys);
      if (next === shown) {
        return;
      }
      shown = next;
      release();
      release = holdReads(queryClient, keys);
    };
    follow();
    const stop = outbox.subscribe(follow);
    return () => {
      stop();
      release();
    };
  }, [outbox, queryClient]);

  // Flump answered a read: a save kept because Flump could not be reached (with the network up)
  // goes now, as it does when the session comes back.
  useEffect(() => {
    if (!outbox || offline) {
      return;
    }
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success" || event.action.manual) {
        return;
      }
      const { edits, sending } = outbox.getState();
      if (!sending && waitsToSend(edits)) {
        void outbox.flush();
      }
    });
  }, [outbox, offline, queryClient]);

  // And on a timer with backoff while saves wait, for a page that never reads again.
  useEffect(() => {
    if (!outbox || offline) {
      return;
    }
    return startSendRetry(outbox, appForeground);
  }, [outbox, offline]);

  // Read on start (offline too, so the saved edits show), sent whenever Flump answers.
  useEffect(() => {
    if (!outbox) {
      return;
    }
    void outbox.load().then(() => {
      if (!offline) {
        void outbox.flush();
      }
    });
    if (offline) {
      return;
    }
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        void outbox.flush();
      }
    });
    return () => sub.remove();
  }, [outbox, offline]);

  const value = useMemo(
    () =>
      outbox
        ? {
            outbox: forSession(outbox, () => stillCurrent(queryClient)),
            offline,
            keptNotices,
          }
        : null,
    [outbox, offline, keptNotices, queryClient, stillCurrent],
  );
  return (
    <OutboxContext.Provider value={value}>
      <ChangesWait>{children}</ChangesWait>
    </OutboxContext.Provider>
  );
}

/**
 * The outbox as one session's screens hold it. A save that fails after its person signed out (Flump
 * could not be reached) would keep its change here to send later, for whoever is signed in by then:
 * once the session's cache has been let go, nothing more is kept, sent, settled or dropped through
 * it. A row deleted after sign-out forgets nothing, and a clash answered then sends nothing.
 */
function forSession(outbox: Outbox, live: () => boolean): Outbox {
  return {
    ...outbox,
    add: (edit) => (live() ? outbox.add(edit) : Promise.reject(new Error(SIGNED_OUT))),
    update: (edit) => (live() ? outbox.update(edit) : Promise.reject(new Error(SIGNED_OUT))),
    resolve: (id, choice) =>
      live() ? outbox.resolve(id, choice) : Promise.reject(new Error(SIGNED_OUT)),
    // Nothing dropped: the edits now are the next person's.
    discard: (id) => (live() ? outbox.discard(id) : Promise.resolve(false)),
    forget: (target) => (live() ? outbox.forget(target) : Promise.resolve()),
    flush: () => (live() ? outbox.flush() : Promise.resolve()),
  };
}

const SIGNED_OUT = "Signed out since this change was made";

/** Tells the messages about kept changes whether any still wait to be sent. */
function ChangesWait({ children }: { children: ReactNode }) {
  const kept = useOutboxContext() !== null;
  const { edits } = useOutboxState();
  return (
    <ChangesWaitContext.Provider value={kept ? waitsToSend(edits) : null}>
      {children}
    </ChangesWaitContext.Provider>
  );
}

/** The outbox, or null where there is none (no folder, or outside the signed-in app). */
export function useOutboxContext(): OutboxContextValue | null {
  return useContext(OutboxContext);
}

const noSubscribe = () => () => {};

/** The edits not yet with Flump, and whether a run is sending them now. */
export function useOutboxState(): OutboxState {
  const context = useOutboxContext();
  const outbox = context?.outbox;
  const subscribe = useCallback(
    (listener: () => void) => (outbox ? outbox.subscribe(listener) : noSubscribe()),
    [outbox],
  );
  const getState = useCallback(() => (outbox ? outbox.getState() : EMPTY), [outbox]);
  return useSyncExternalStore(subscribe, getState);
}

/**
 * "Not sent yet" while a change to what a page is worked out from (`watched`: the retirement plan,
 * an account, the profile fields the page reads) waits on this phone, for a page's state line;
 * null otherwise. A change only to profile fields the page does not read leaves it unmarked.
 */
export function useNotSentNote(watched: ReadonlyArray<WatchedRow>): string | null {
  const { edits } = useOutboxState();
  return edits.some((edit) => changesWatched(edit, watched)) ? OFFLINE_EDITS.notSent : null;
}

/** Whether a change to this row still goes by itself: false once it is sent, or held to check. */
export function useRowWaitsToSend(row: string): boolean {
  const { edits } = useOutboxState();
  return waitsToSend(edits.filter((edit) => edit.target === row));
}

/** The ids of the rows with an edit waiting to be sent, for the "Not sent yet" marker. */
export function useWaitingRows(): ReadonlySet<string> {
  const { edits } = useOutboxState();
  return useMemo(() => new Set(edits.map((edit: QueuedEdit) => edit.target)), [edits]);
}
