import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { SavedFiguresFrame } from "../../components/SavedFiguresFrame";
import { useShownOnline } from "../../features/offline/useShownOnline";
import { useShell } from "../../navigation/shell";
import { Loading } from "../Loading";
import { Offline } from "../Offline";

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
  now = Date.now,
}: {
  children: ReactNode;
  /**
   * False when the sealed cache held the other figures but not this screen's own optional read
   * (the retirement plan, S21 ruling 1): offline, this screen alone shows `Offline`, with no
   * notice above it.
   */
  readable?: boolean;
  /** The phone's clock, injected in tests. */
  now?: () => number;
}) {
  const shell = useShell();
  // Drawn again each minute, so "2 hours ago" does not go stale while the app stays open.
  const [, setTick] = useState(0);
  const saved = readable ? shell.saved : null;
  const showing = Boolean(shell.offline && saved);
  // Shown online at least once: its figures are in memory, so nothing replaces it while the cache
  // is read.
  const shownOnline = useShownOnline(shell.offline);
  useEffect(() => {
    if (!showing) {
      return;
    }
    const timer = setInterval(() => setTick((n) => n + 1), AGE_REFRESH_MS);
    return () => clearInterval(timer);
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
      savedAt={shell.offline && saved ? saved.savedAt : null}
      now={now()}
      checking={shell.checking ?? false}
      onTryAgain={shell.tryAgainQuietly ?? shell.retry}
    >
      {children}
    </SavedFiguresFrame>
  );
}
