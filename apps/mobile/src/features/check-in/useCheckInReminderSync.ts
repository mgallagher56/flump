import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useCheckInReminder, useSession } from "../../auth/SessionProvider";
import { isFeatureOn, useFeatures } from "../../data/features";
import { useProfile } from "../../data/profile";
import { CHECK_IN_REMINDER_ROUTE } from "../../device/checkInReminder";

/**
 * Signed-in lifecycle glue for the local check-in day reminder:
 * - starts the store without asking permission on launch
 * - routes notification taps (live and cold-start) straight to `/check-in`
 * - keeps days 29 to 31 topped up (and notices OS permission revocations) on launch and foreground
 * - holds the reminders back while the check-in is closed to the person, keeping their choice
 *
 * A change of check-in day is not reacted to here: Settings, Preferences reschedules after the save,
 * so two schedules never race. The latest day is read from a ref when the app opens. A day changed
 * on another device applies on the next open once the profile cache holds it.
 */
export function useCheckInReminderSync(): void {
  const app = useSession();
  const reminder = useCheckInReminder();
  const signedIn = app?.state.status === "signedIn";
  const profile = useProfile({ enabled: signedIn });
  const areaClosed = !isFeatureOn(useFeatures({ enabled: signedIn }), "checkIn");
  const checkInDay = profile.data?.checkInDay ?? 1;
  const hasProfile = Boolean(profile.data);
  const dayRef = useRef(checkInDay);

  // Declared before the open-sync effect so the ref holds this render's day when that effect runs.
  // Only the ref changes here, so a day change alone never reschedules.
  useEffect(() => {
    dayRef.current = checkInDay;
  }, [checkInDay]);

  useEffect(() => {
    if (!reminder) {
      return;
    }
    void reminder.start();
    const unsubscribe = reminder.subscribeToTap(() => {
      router.push(CHECK_IN_REMINDER_ROUTE);
    });
    void reminder
      .consumeLastTap()
      .then((route) => {
        if (route) {
          router.push(CHECK_IN_REMINDER_ROUTE);
        }
      })
      .catch(() => undefined);
    return unsubscribe;
  }, [reminder]);

  useEffect(() => {
    if (!reminder || !hasProfile) {
      return;
    }
    if (areaClosed) {
      void reminder.pause();
      return;
    }
    void reminder.syncOnOpen(dayRef.current);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        void reminder.syncOnOpen(dayRef.current);
      }
    });
    return () => subscription.remove();
  }, [areaClosed, hasProfile, reminder]);
}
