import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AppState } from "react-native";
import { ChangesToCheck } from "../../components/ChangesToCheck/ChangesToCheck";
import { SavedFiguresFrame } from "../../components/SavedFiguresFrame/SavedFiguresFrame";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useOutboxContext, useOutboxState } from "../../data/OutboxProvider";
import { useChangesToCheck } from "../../features/offline/useChangesToCheck";
import { useShownOnline } from "../../features/offline/useShownOnline";
import { useShell } from "../../navigation/shell";
import { Loading } from "../Loading/Loading";
import { Offline } from "../Offline/Offline";

/**
 * Around each screen that reads figures (Home, Accounts, an account, the history; E12 S7). Online it
 * is the screen alone. Restored offline it is the screen over the saved figures, under a notice of
 * their age, when the sealed cache held them; otherwise `Offline`, as before S7. A spinner shows for
 * the moment the cache takes to read, so the offline screen never flashes first.
 *
 * When the connection drops mid-session (E12 S7 follow-up) the screen is already showing, so it
 * stays through the cache read with no spinner, and the notice joins above it. The screen keeps one
 * place in the tree online and offline, so it is never rebuilt and an open form keeps what was
 * typed.
 */
const AGE_REFRESH_MS = 60_000;

export function OfflineReading({
  children,
  readable = true,
  ownSavedAt = null,
  onOwnTooOld,
  now = Date.now,
}: {
  children: ReactNode;
  /**
   * False when the sealed cache held the other figures but not this screen's own optional read
   * (the retirement plan, S21 ruling 1): offline, this screen alone shows `Offline`, with no
   * notice above it.
   */
  readable?: boolean;
  /**
   * When this screen's own optional read (the retirement plan) was sent by Flump: its page judges
   * it, since the shell's saved time is the required reads' alone. The notice gives the older of
   * the two, and past 7 days (or with the clock turned back) the screen shows `Offline` and
   * `onOwnTooOld` drops the read; the other screens' figures stay.
   */
  ownSavedAt?: number | null;
  onOwnTooOld?: () => void;
  /** The phone's clock, injected in tests. */
  now?: () => number;
}) {
  const shell = useShell();
  // Drawn again each minute, so "2 hours ago" does not go stale while the app stays open, and the
  // own read's age is judged again.
  const [, setTick] = useState(0);
  const ownTooOld =
    shell.offline &&
    readable &&
    typeof ownSavedAt === "number" &&
    shell.isSavedFresh !== undefined &&
    !shell.isSavedFresh(ownSavedAt);
  const saved = readable && !ownTooOld ? shell.saved : null;
  const showing = Boolean(shell.offline && saved);
  const savedAt =
    shell.offline && saved
      ? typeof ownSavedAt === "number"
        ? Math.min(saved.savedAt, ownSavedAt)
        : saved.savedAt
      : null;
  useEffect(() => {
    if (ownTooOld) {
      onOwnTooOld?.();
    }
  }, [ownTooOld, onOwnTooOld]);
  // Shown online at least once: its figures are in memory, so nothing replaces it while the cache
  // is read.
  const shownOnline = useShownOnline(shell.offline);
  // A phone that keeps changes to send later says so, with how many wait (11 December 2026); the
  // changes that need the person show above the page, online and offline.
  const keepsEdits = useOutboxContext() !== null;
  const { edits } = useOutboxState();
  const checks = useChangesToCheck();
  const changesNote = keepsEdits
    ? [OFFLINE_EDITS.someKept, edits.length > 0 ? OFFLINE_EDITS.waiting(edits.length) : null]
        .filter(Boolean)
        .join(" ")
    : undefined;
  useEffect(() => {
    if (!showing) {
      return;
    }
    const timer = setInterval(() => setTick((n) => n + 1), AGE_REFRESH_MS);
    // iOS stops timers in the background: drawn again whenever the app comes back to the front.
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        setTick((n) => n + 1);
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [showing]);
  if (shell.offline && !saved) {
    if (!shell.restoringSaved) {
      return <Offline onRetry={shell.retry} onSignOut={shell.signOut} />;
    }
    if (!shownOnline) {
      return <Loading />;
    }
  }
  return (
    <SavedFiguresFrame
      savedAt={savedAt}
      now={now()}
      checking={shell.checking ?? false}
      onTryAgain={shell.tryAgainQuietly ?? shell.retry}
      changesNote={changesNote}
      checks={
        checks.length > 0 ? <ChangesToCheck items={checks} framed={savedAt === null} /> : null
      }
    >
      {children}
    </SavedFiguresFrame>
  );
}
