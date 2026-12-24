import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useScreenFocused } from "../../navigation/screenFocus";

export const NOTICE_WAIT_MS = 1500;

export type HomeNotice = "features" | "apps" | "imports" | "checklist";

const NONE: ReadonlySet<HomeNotice> = new Set();

export interface HomeNotices {
  hold: boolean;
  missed: ReadonlySet<HomeNotice>;
  catchUp: () => void;
}

export function useHomeNotices({
  ready,
  waiting,
}: {
  ready: boolean;
  waiting: Readonly<Record<HomeNotice, boolean>>;
}): HomeNotices {
  const [settled, setSettled] = useState(false);
  const [missed, setMissed] = useState(NONE);
  const { features, apps, imports, checklist } = waiting;
  const some = features || apps || imports || checklist;
  if (ready && !some && !settled) {
    setSettled(true);
  }
  const hold = ready && some && !settled;

  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!hold) {
      return;
    }
    const timer = setTimeout(() => setSlow(true), NOTICE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [hold]);
  if (slow && hold) {
    setSettled(true);
    setMissed(
      new Set((["features", "apps", "imports", "checklist"] as const).filter((n) => waiting[n])),
    );
  }

  const catchUp = useCallback(() => setMissed(NONE), []);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        catchUp();
      }
    });
    return () => subscription.remove();
  }, [catchUp]);
  const focused = useScreenFocused();
  const [wasFocused, setWasFocused] = useState(focused);
  if (wasFocused !== focused) {
    setWasFocused(focused);
    if (focused) {
      setMissed(NONE);
    }
  }
  return { hold, missed, catchUp };
}
