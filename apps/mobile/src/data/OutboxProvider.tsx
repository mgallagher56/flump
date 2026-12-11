/**
 * Hands the edits waiting to sync (`outbox.ts`, 11 December 2026) to the write hooks and screens.
 * While the session is signed in (Flump answers) it sends what waits: when the session comes back,
 * when the app comes back to the front, and after each new edit made online. A read that lands
 * while an edit to it waits is shown with the edit again, so a refresh never hides a change the
 * person made.
 */
import type { ApiClient } from "@flump/api-client";
import { hashKey } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import { AppState } from "react-native";
import { createOutbox } from "./outbox";
import type { EditsDevice, Outbox, OutboxState, QueuedEdit } from "./outbox";
import { OUTBOX_KINDS } from "./outboxKinds";

export interface OutboxContextValue {
  outbox: Outbox;
  /** The session cannot reach Flump now: a save is kept to send later. */
  offline: boolean;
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

  // The client of the moment: the session may make a new one after the outbox was made.
  useEffect(() => {
    outbox?.setApi(api);
  }, [outbox, api]);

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
      // Its own writes come back here as updates too: they are not shown again.
      showing = true;
      try {
        outbox.showIn(queryKey, updatedAt);
      } finally {
        showing = false;
      }
    });
  }, [outbox, queryClient]);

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

  const value = useMemo(() => (outbox ? { outbox, offline } : null), [outbox, offline]);
  return <OutboxContext.Provider value={value}>{children}</OutboxContext.Provider>;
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

/** The ids of the rows with an edit waiting to sync, for the "Waiting to sync" marker. */
export function useWaitingRows(): ReadonlySet<string> {
  const { edits } = useOutboxState();
  return useMemo(() => new Set(edits.map((edit: QueuedEdit) => edit.target)), [edits]);
}
