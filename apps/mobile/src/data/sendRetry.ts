/**
 * Sends what waits in the outbox again, on a timer, while Flump does not answer with the network
 * up (review, 12 December 2026). A save kept because Flump could not be reached is otherwise sent
 * only when the session comes back, the app comes to the front or a read lands, and on a page that
 * never reads again nothing would send it. The wait starts at 30 seconds and doubles up to
 * 5 minutes; it starts again from 30 seconds once nothing waits. No timer runs while nothing waits
 * to be sent or while the app is in the background. It uses the outbox's own run (`flush`).
 */
import { waitsToSend } from "./outbox";
import type { Outbox } from "./outbox";

export const RETRY_FIRST_MS = 30_000;
export const RETRY_MAX_MS = 5 * 60_000;

/** Whether the app is in the front, and word when that changes. */
export interface Foreground {
  active(): boolean;
  subscribe(listener: () => void): () => void;
}

/** Starts the timed sends; gives the function that stops them. */
export function startSendRetry(
  outbox: Pick<Outbox, "getState" | "subscribe" | "flush">,
  foreground: Foreground,
): () => void {
  let delay = RETRY_FIRST_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** A timed send is running: its own end decides the next wait. */
  let retrying = false;
  let stopped = false;

  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const follow = () => {
    if (stopped || retrying) {
      return;
    }
    if (!waitsToSend(outbox.getState().edits)) {
      clear();
      delay = RETRY_FIRST_MS;
      return;
    }
    if (!foreground.active()) {
      clear();
      return;
    }
    if (timer !== null) {
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      retrying = true;
      void outbox.flush().finally(() => {
        retrying = false;
        // Still waiting: Flump did not answer, so wait longer next time. (Once nothing waits,
        // `follow` starts the wait from 30 seconds again.)
        if (waitsToSend(outbox.getState().edits)) {
          delay = Math.min(delay * 2, RETRY_MAX_MS);
        }
        follow();
      });
    }, delay);
  };

  const stopEdits = outbox.subscribe(follow);
  const stopForeground = foreground.subscribe(follow);
  follow();
  return () => {
    stopped = true;
    clear();
    stopEdits();
    stopForeground();
  };
}
