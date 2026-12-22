import { getUkCalendarDate } from "@flump/finance-engine/check-in";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

/**
 * Now, for figures that depend on the month (budget lines with dates, 22 Dec 2026). A tab stays
 * open for days, so a date read once kept last month's budget: this one moves on when the app comes
 * back to the front, or draws again, on a later London day. Within a day it is the same `Date`, so
 * nothing is worked out again.
 */
export function useToday(now: () => Date): Date {
  const [today, setToday] = useState(now);
  const latest = now();
  const isNewDay = getUkCalendarDate(latest) !== getUkCalendarDate(today);
  if (isNewDay) {
    setToday(latest);
  }
  const [, setFronted] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setFronted((count) => count + 1);
      }
    });
    return () => subscription.remove();
  }, []);
  return isNewDay ? latest : today;
}
