import { getUkCalendarDate } from "@flump/finance-engine/check-in";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useDateReminders, useSession } from "../../auth/SessionProvider";
import { closeOpenSheets } from "../../components/SheetModal/openSheets";
import { useBusiness } from "../../data/business";
import { useAccounts } from "../../data/checkIn";
import { useFeatures } from "../../data/features";
import { useProfile } from "../../data/profile";
import { isDateReminderRoute } from "../../device/dateReminders";
import type { DateReminders, DateRemindersState } from "../../device/dateReminders";
import { useToday } from "../../device/useToday";
import { readsBusiness, reminderKinds } from "./reminderDates";

const noSubscribe = () => () => undefined;
const OFF: DateRemindersState = { ready: false, choices: {}, permissionDenied: false };
const offState = () => OFF;

/** The date reminders' state, following each change. */
export function useDateRemindersState(reminders: DateReminders | undefined): DateRemindersState {
  return useSyncExternalStore(
    reminders ? reminders.subscribe : noSubscribe,
    reminders ? reminders.getState : offState,
  );
}

const BUSINESS_UNREAD = ["business"] as const;
const systemNow = () => new Date();

/**
 * Keeps this phone's date reminders matching the saved dates while someone is signed in: on launch,
 * when a date, a choice or the day changes, and when the app comes back to the front. Nothing is
 * changed until the accounts, the profile and the open areas have all been read, and a business's
 * reminders stay as they are until it has, so a failed read
 * never cancels a reminder. A tapped reminder opens the page its date is on.
 */
export function useDateReminderSync(now: () => Date = systemNow): void {
  const app = useSession();
  const reminders = useDateReminders();
  const signedIn = app?.state.status === "signedIn";
  const { choices } = useDateRemindersState(reminders);
  const anyOn = Object.keys(choices).length > 0;
  const enabled = signedIn && anyOn;
  const accounts = useAccounts({ enabled }).data;
  const profile = useProfile({ enabled }).data;
  const features = useFeatures({ enabled });
  const today = getUkCalendarDate(useToday(now));

  const businessOn =
    enabled &&
    choices.business !== undefined &&
    Boolean(
      profile &&
      features &&
      readsBusiness({ enabledPages: profile.enabledPages, country: profile.country, features }),
    );
  const business = useBusiness({ enabled: businessOn }).data;
  const businessUnread = businessOn && business === undefined;

  const dates = useMemo(
    () =>
      accounts && profile && features
        ? reminderKinds({
            accounts,
            enabledPages: profile.enabledPages,
            country: profile.country,
            features,
            businessDates: business?.business ? business.dates : null,
            today,
          }).flatMap((kind) => kind.dates)
        : null,
    [accounts, business, features, profile, today],
  );
  const unread = businessUnread ? BUSINESS_UNREAD : undefined;
  const latest = useRef({ dates, unread });

  useEffect(() => {
    if (!reminders) {
      return;
    }
    const open = async (route: string) => {
      if (isDateReminderRoute(route) && (await closeOpenSheets())) {
        router.push(route, { withAnchor: true });
      }
    };
    void reminders.start().catch(() => undefined);
    const unsubscribe = reminders.subscribeToTap((route) => void open(route));
    void reminders
      .consumeLastTap()
      .then((route) => (route ? open(route) : undefined))
      .catch(() => undefined);
    return unsubscribe;
  }, [reminders]);

  // Declared after the start above, so the saved choices are read first. `choices` is listed because
  // a new lead time moves the reminders while the dates stay the same.
  useEffect(() => {
    latest.current = { dates, unread };
    if (reminders && anyOn && dates) {
      void reminders.sync(dates, unread).catch(() => undefined);
    }
  }, [anyOn, choices, dates, reminders, unread]);

  useEffect(() => {
    if (!reminders) {
      return;
    }
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") {
        return;
      }
      // Reads the choices again if they could not be read at launch.
      void reminders.start().catch(() => undefined);
      const now = latest.current;
      if (now.dates) {
        void reminders.sync(now.dates, now.unread).catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, [reminders]);
}
