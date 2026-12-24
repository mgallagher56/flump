import { CHECK_IN_REMINDER } from "@flump/copy/settings";
/**
 * Monthly check-in day reminder on this phone only (no push tokens, no backend calls). Uses
 * `SchedulableTriggerInputTypes.MONTHLY` at 09:00 local time for days 1 to 28, and schedules the
 * next 12 single dates (clamped to shorter months and leap years) for days 29 to 31, topped up on
 * app open. Every reminder is scheduled under identifiers Flump owns
 * (`monthly-check-in-reminder`, or `monthly-check-in-reminder-1` to `-12`), so scheduling replaces the
 * previous one and disable/reset/sign-out only ever cancel Flump's reminders. All changes run one
 * at a time through a single promise chain.
 */
import type { DateTriggerInput, MonthlyTriggerInput } from "expo-notifications";
import { SchedulableTriggerInputTypes } from "expo-notifications/build/Notifications.types";
import { Platform } from "react-native";
import type { SecureStoreLike } from "../auth/tokenStore";
import {
  fakeLocalNotifications,
  memorySecureStore,
  quietly,
  reminderTaps,
} from "./localNotifications";
import type {
  LocalNotificationsAdapter,
  MemoryLocalNotifications,
  NotificationTrigger,
  PresentedNotification,
  ReminderTaps,
} from "./localNotifications";
import { CHECK_IN_REMINDER_ID_KEY, CHECK_IN_REMINDER_KEY } from "./storageKeys";

export const CHECK_IN_REMINDER_CHANNEL_ID = "check-in-reminder";
export const CHECK_IN_REMINDER_ROUTE = "/check-in";
/** The repeating reminder's identifier (days 1 to 28); dated ones add `-1` to `-12`. */
export const CHECK_IN_REMINDER_IDENTIFIER = "monthly-check-in-reminder";
/** How many single dates are kept scheduled ahead for days 29 to 31. */
const DATED_REMINDER_COUNT = 12;
const CHECK_IN_REMINDER_HOUR = 9;
const CHECK_IN_REMINDER_MINUTE = 0;

const FLAG_ON = "on";
const MIN_CHECK_IN_DAY = 1;
const MAX_CHECK_IN_DAY = 31;
const MAX_MONTHLY_DAY = 28;

const datedIdentifier = (n: number) => `${CHECK_IN_REMINDER_IDENTIFIER}-${n}`;

/** Every identifier Flump schedules a check-in reminder under; nothing else is ever cancelled. */
export const CHECK_IN_REMINDER_IDENTIFIERS: ReadonlyArray<string> = [
  CHECK_IN_REMINDER_IDENTIFIER,
  ...Array.from({ length: DATED_REMINDER_COUNT }, (_, i) => datedIdentifier(i + 1)),
];

export type CheckInTrigger = NotificationTrigger;

export interface CheckInReminderState {
  ready: boolean;
  enabled: boolean;
  permissionDenied: boolean;
}

export interface CheckInReminder extends ReminderTaps {
  /** False when this build cannot schedule notifications, so the switch is hidden. */
  readonly available: boolean;
  getState: () => CheckInReminderState;
  subscribe: (listener: (state: CheckInReminderState) => void) => () => void;
  /** Reads the saved device toggle once without requesting OS permission. */
  start(): Promise<void>;
  /** Requests permission at the moment the person turns reminders on, then schedules. */
  enable(day: number): Promise<boolean>;
  /** Turns reminders off and cancels only Flump's own reminder identifiers. */
  disable(): Promise<void>;
  /** Reschedules when the person changes their check-in day while reminders are on. */
  reschedule(day: number): Promise<void>;
  /** Tops up days 29 to 31 and notices permission revocations on launch / foreground. */
  syncOnOpen(day: number): Promise<void>;
  /** Cancels what is scheduled and keeps the choice: the next `syncOnOpen` schedules it again. */
  pause(): Promise<void>;
  /**
   * Sign-out, session end, account deletion and data reset: cancels Flump's reminders, wipes the
   * keys, forgets the last tap and removes Flump's reminders from the notification list.
   */
  clear(): Promise<void>;
}

export interface CheckInReminderDeps {
  store: SecureStoreLike;
  accessible: number;
  notifications: LocalNotificationsAdapter;
  now?: () => Date;
  isAndroid?: boolean;
}

export function clampCheckInDay(day: number): number {
  if (!Number.isFinite(day)) {
    return MIN_CHECK_IN_DAY;
  }
  const whole = Math.trunc(day);
  if (whole < MIN_CHECK_IN_DAY) {
    return MIN_CHECK_IN_DAY;
  }
  if (whole > MAX_CHECK_IN_DAY) {
    return MAX_CHECK_IN_DAY;
  }
  return whole;
}

const LOCAL_DATE_PARTS = new Intl.DateTimeFormat("en-GB", {
  calendar: "gregory",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Reads `(year, monthIndex, day)` in the phone's local timezone for local 09:00 reminders. */
function localCalendarDate(date: Date) {
  // check-london-dates forbids getFullYear/getMonth/getDate, so the local date is read via Intl.
  const parts = LOCAL_DATE_PARTS.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes, fallback: number) => {
    const value = parts.find((part) => part.type === type)?.value;
    return value ? Number(value) : fallback;
  };
  return { year: read("year", 0), monthIndex: read("month", 1) - 1, day: read("day", 1) };
}

function daysInMonth(year: number, monthIndex: number): number {
  return localCalendarDate(new Date(year, monthIndex + 1, 0, 12, 0, 0, 0)).day;
}

/**
 * Next local 09:00 occurrence for `day` strictly after `now`, clamping days 29 to 31 to the
 * last day of shorter months (for example 28 Feb in common years, 29 Feb in leap years).
 */
export function nextCheckInReminderDate(day: number, now: Date = new Date()): Date {
  const targetDay = clampCheckInDay(day);
  const { year, monthIndex: month } = localCalendarDate(now);
  const clampedCurrent = Math.min(targetDay, daysInMonth(year, month));
  const candidate = new Date(
    year,
    month,
    clampedCurrent,
    CHECK_IN_REMINDER_HOUR,
    CHECK_IN_REMINDER_MINUTE,
    0,
    0,
  );
  if (candidate.getTime() > now.getTime()) {
    return candidate;
  }
  const nextMonth = month + 1;
  const targetYear = year + Math.floor(nextMonth / 12);
  const targetMonth = nextMonth % 12;
  const clampedNext = Math.min(targetDay, daysInMonth(targetYear, targetMonth));
  return new Date(
    targetYear,
    targetMonth,
    clampedNext,
    CHECK_IN_REMINDER_HOUR,
    CHECK_IN_REMINDER_MINUTE,
    0,
    0,
  );
}

/**
 * Repeating monthly trigger for days 1 to 28; single date trigger for days 29 to 31 so shorter
 * months fire on the last day of the month and reschedule on app open.
 */
export function buildCheckInTrigger(
  day: number,
  now: Date = new Date(),
  channelId?: string,
): CheckInTrigger {
  const clamped = clampCheckInDay(day);
  if (clamped <= MAX_MONTHLY_DAY) {
    const trigger: MonthlyTriggerInput = {
      type: SchedulableTriggerInputTypes.MONTHLY,
      day: clamped,
      hour: CHECK_IN_REMINDER_HOUR,
      minute: CHECK_IN_REMINDER_MINUTE,
    };
    if (channelId) {
      trigger.channelId = channelId;
    }
    return trigger;
  }
  const trigger: DateTriggerInput = {
    type: SchedulableTriggerInputTypes.DATE,
    date: nextCheckInReminderDate(clamped, now),
  };
  if (channelId) {
    trigger.channelId = channelId;
  }
  return trigger;
}

export interface ScheduledCheckInReminder {
  identifier: string;
  trigger: CheckInTrigger;
}

/**
 * What Flump keeps scheduled for `day`: one repeating reminder for days 1 to 28, or the next
 * `DATED_REMINDER_COUNT` single dates for days 29 to 31 (each clamped to the month's last day), so
 * the reminder keeps coming for a year without the app being opened.
 */
export function buildCheckInSchedule(
  day: number,
  now: Date = new Date(),
  channelId?: string,
): Array<ScheduledCheckInReminder> {
  const clamped = clampCheckInDay(day);
  if (clamped <= MAX_MONTHLY_DAY) {
    return [
      {
        identifier: CHECK_IN_REMINDER_IDENTIFIER,
        trigger: buildCheckInTrigger(clamped, now, channelId),
      },
    ];
  }
  const schedule: Array<ScheduledCheckInReminder> = [];
  let after = now;
  for (let n = 1; n <= DATED_REMINDER_COUNT; n += 1) {
    const date = nextCheckInReminderDate(clamped, after);
    const trigger: DateTriggerInput = { type: SchedulableTriggerInputTypes.DATE, date };
    if (channelId) {
      trigger.channelId = channelId;
    }
    schedule.push({ identifier: datedIdentifier(n), trigger });
    after = date;
  }
  return schedule;
}

function scheduleSyncKey(day: number, schedule: Array<ScheduledCheckInReminder>): string {
  const clamped = clampCheckInDay(day);
  const first = schedule[0]?.trigger;
  if (!first || first.type === SchedulableTriggerInputTypes.MONTHLY) {
    return `m:${clamped}`;
  }
  const when = first.date instanceof Date ? first.date.getTime() : first.date;
  return `d:${clamped}:${when}`;
}

function isOwnIdentifier(identifier: string): boolean {
  return CHECK_IN_REMINDER_IDENTIFIERS.includes(identifier);
}

/** Ours: one of Flump's identifiers, or an older install's reminder (it carries the route). */
function isOwnPresented(presented: PresentedNotification): boolean {
  return isOwnIdentifier(presented.identifier) || presented.route === CHECK_IN_REMINDER_ROUTE;
}

export function createCheckInReminder(deps: CheckInReminderDeps): CheckInReminder {
  const options = { keychainAccessible: deps.accessible };
  const now = deps.now ?? (() => new Date());
  const channelId = deps.isAndroid ? CHECK_IN_REMINDER_CHANNEL_ID : undefined;
  let state: CheckInReminderState = { ready: false, enabled: false, permissionDenied: false };
  let lastSyncKey: string | null = null;
  let startPromise: Promise<void> | null = null;
  // One change at a time: enable, disable, reschedule, syncOnOpen and clear queue here.
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<(next: CheckInReminderState) => void>();

  function serialise<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  function setState(next: CheckInReminderState) {
    if (
      state.ready === next.ready &&
      state.enabled === next.enabled &&
      state.permissionDenied === next.permissionDenied
    ) {
      return;
    }
    state = next;
    for (const listener of listeners) {
      listener(state);
    }
  }

  /**
   * Cancels Flump's reminders except `keep` (those are replaced by scheduling under the same
   * identifier). An older install stored a random identifier: that one is cancelled and its key
   * removed.
   */
  async function cancelOwn(keep: ReadonlySet<string> = new Set()) {
    let legacyId: string | null;
    try {
      legacyId = await deps.store.getItemAsync(CHECK_IN_REMINDER_ID_KEY, options);
    } catch {
      legacyId = null;
    }
    const legacy = legacyId;
    if (legacy && !isOwnIdentifier(legacy)) {
      await quietly(() => deps.notifications.cancel(legacy));
    }
    if (legacyId !== null) {
      await quietly(() => deps.store.deleteItemAsync(CHECK_IN_REMINDER_ID_KEY, options));
    }
    for (const identifier of CHECK_IN_REMINDER_IDENTIFIERS) {
      if (!keep.has(identifier)) {
        await quietly(() => deps.notifications.cancel(identifier));
      }
    }
  }

  async function wipe(permissionDenied: boolean) {
    await cancelOwn();
    await quietly(() => deps.store.deleteItemAsync(CHECK_IN_REMINDER_KEY, options));
    await quietly(() => deps.store.deleteItemAsync(CHECK_IN_REMINDER_ID_KEY, options));
    lastSyncKey = null;
    setState({ ready: true, enabled: false, permissionDenied });
  }

  async function scheduleForDay(day: number): Promise<void> {
    await deps.notifications.ensureChannel(
      CHECK_IN_REMINDER_CHANNEL_ID,
      CHECK_IN_REMINDER.channelName,
    );
    const schedule = buildCheckInSchedule(day, now(), channelId);
    await cancelOwn(new Set(schedule.map((item) => item.identifier)));
    for (const item of schedule) {
      await deps.notifications.schedule(item.identifier, {
        title: CHECK_IN_REMINDER.notificationTitle,
        body: CHECK_IN_REMINDER.notificationBody,
        route: CHECK_IN_REMINDER_ROUTE,
        trigger: item.trigger,
      });
    }
    lastSyncKey = scheduleSyncKey(day, schedule);
    // Keep the scheduled state for this session even if SecureStore fails.
    await quietly(() => deps.store.setItemAsync(CHECK_IN_REMINDER_KEY, FLAG_ON, options));
  }

  async function start() {
    if (state.ready) {
      return;
    }
    if (startPromise) {
      await startPromise;
      return;
    }
    startPromise = (async () => {
      let enabled: boolean;
      try {
        enabled = (await deps.store.getItemAsync(CHECK_IN_REMINDER_KEY, options)) === FLAG_ON;
      } catch {
        enabled = false;
      }
      if (!state.ready) {
        setState({ ready: true, enabled, permissionDenied: false });
      }
    })();
    try {
      await startPromise;
    } finally {
      startPromise = null;
    }
  }

  /** Reschedule and open-sync share one path, so a revoked permission reads the same in both. */
  async function keepScheduled(day: number, onlyWhenChanged: boolean) {
    await start();
    if (!state.enabled) {
      return;
    }
    const granted = await deps.notifications.getPermissionGranted();
    if (!granted) {
      await wipe(true);
      return;
    }
    if (
      onlyWhenChanged &&
      lastSyncKey === scheduleSyncKey(day, buildCheckInSchedule(day, now(), channelId))
    ) {
      return;
    }
    await scheduleForDay(day);
  }

  return {
    get available() {
      return deps.notifications.isAvailable();
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    enable: (day) =>
      serialise(async () => {
        await start();
        const granted = await deps.notifications.requestPermissionGranted();
        if (!granted) {
          await wipe(true);
          return false;
        }
        await scheduleForDay(day);
        setState({ ready: true, enabled: true, permissionDenied: false });
        return true;
      }),
    disable: () => serialise(() => wipe(false)),
    reschedule: (day) => serialise(() => keepScheduled(day, false)),
    syncOnOpen: (day) => serialise(() => keepScheduled(day, true)),
    pause: () =>
      serialise(async () => {
        await cancelOwn();
        lastSyncKey = null;
      }),
    clear: () =>
      serialise(async () => {
        await wipe(false);
        await quietly(() => deps.notifications.clearLastTap());
        await quietly(() => deps.notifications.dismissPresented(isOwnPresented));
      }),
    ...reminderTaps(deps.notifications, (route) => route === CHECK_IN_REMINDER_ROUTE),
  };
}

/** The reminder on this phone. */
export function deviceCheckInReminder(
  store: SecureStoreLike,
  accessible: number,
  notifications: LocalNotificationsAdapter,
): CheckInReminder {
  return createCheckInReminder({
    store,
    accessible,
    notifications,
    isAndroid: Platform.OS === "android",
  });
}

export interface MemoryCheckInReminderOptions {
  granted?: boolean;
  /** False imitates a build without the native notification modules. */
  available?: boolean;
  initialEnabled?: boolean;
  initialId?: string;
  now?: () => Date;
  isAndroid?: boolean;
}

/** In-memory check-in reminder controller for screen tests (`fakeApp` / `SettingsPreferences`). */
export function memoryCheckInReminder(
  options: MemoryCheckInReminderOptions = {},
): CheckInReminder & { fakeNotifications: MemoryLocalNotifications; store: SecureStoreLike } {
  const initial: Record<string, string> = {};
  if (options.initialEnabled) {
    initial[CHECK_IN_REMINDER_KEY] = FLAG_ON;
  }
  if (options.initialId) {
    initial[CHECK_IN_REMINDER_ID_KEY] = options.initialId;
  }
  const store = memorySecureStore(initial);
  const fakeNotifications = fakeLocalNotifications(
    options.granted ?? true,
    options.available ?? true,
  );
  const controller = createCheckInReminder({
    store,
    accessible: 1,
    notifications: fakeNotifications.adapter,
    now: options.now,
    isAndroid: options.isAndroid,
  });
  return Object.assign(controller, { fakeNotifications, store });
}
