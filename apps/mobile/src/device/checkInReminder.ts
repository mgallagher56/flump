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
import { requireOptionalNativeModule } from "expo";
import type { DateTriggerInput, MonthlyTriggerInput } from "expo-notifications";
import { SchedulableTriggerInputTypes } from "expo-notifications/build/Notifications.types";
import { Platform } from "react-native";
import type { SecureStoreLike } from "../auth/tokenStore";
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

export type CheckInTrigger = MonthlyTriggerInput | DateTriggerInput;

interface CheckInNotificationRequest {
  title: string;
  body: string;
  route: string;
  trigger: CheckInTrigger;
}

/** A tapped notification: its route and a key (request identifier plus delivery date). */
interface CheckInTap {
  route: string;
  key: string;
}

/** A notification still showing in the phone's notification list. */
interface PresentedNotification {
  identifier: string;
  route: string | null;
}

interface CheckInNotificationsAdapter {
  /** False when the native notification modules are missing (an older development build). */
  isAvailable(): boolean;
  getPermissionGranted(): Promise<boolean>;
  requestPermissionGranted(): Promise<boolean>;
  ensureChannel(): Promise<void>;
  /** Schedules under `identifier`, replacing anything already scheduled under it. */
  schedule(identifier: string, request: CheckInNotificationRequest): Promise<void>;
  /** Cancels ONLY the named reminder identifier (never cancels other notifications). */
  cancel(identifier: string): Promise<void>;
  /** Removes the shown notifications `isOwn` picks from the phone's notification list. */
  dismissPresented(isOwn: (presented: PresentedNotification) => boolean): Promise<void>;
  subscribeToTap(onTap: (tap: CheckInTap) => void): () => void;
  /** The tap that opened the app, kept by the phone until `clearLastTap`. */
  getLastTap(): Promise<CheckInTap | null>;
  clearLastTap(): Promise<void>;
}

export interface CheckInReminderState {
  ready: boolean;
  enabled: boolean;
  permissionDenied: boolean;
}

export interface CheckInReminder {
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
  /**
   * Sign-out, session end, account deletion and data reset: cancels Flump's reminders, wipes the
   * keys, forgets the last tap and removes Flump's reminders from the notification list.
   */
  clear(): Promise<void>;
  /** Live taps, each handled once even across remounts. */
  subscribeToTap(onTap: (route: string) => void): () => void;
  /** The tap that opened the app, handled once even across remounts. */
  consumeLastTap(): Promise<string | null>;
}

export interface CheckInReminderDeps {
  store: SecureStoreLike;
  accessible: number;
  notifications: CheckInNotificationsAdapter;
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

function extractRoute(data: unknown): string | null {
  if (typeof data !== "object" || data === null || !("route" in data)) {
    return null;
  }
  return typeof data.route === "string" ? data.route : null;
}

/**
 * Taps already handled, by request identifier plus delivery date. Module state, so remounting the
 * bridge (after an app lock unlock, or sign-out then sign-in) never replays a handled tap, and a
 * cold start reported both live and as the last response opens `/check-in` once.
 */
const handledTaps = new Set<string>();

function claimTap(tap: CheckInTap): boolean {
  if (tap.route !== CHECK_IN_REMINDER_ROUTE || handledTaps.has(tap.key)) {
    return false;
  }
  handledTaps.add(tap.key);
  return true;
}

/** Runs a clean-up step: a native or SecureStore failure must not stop the rest of the clean-up. */
async function quietly(task: () => Promise<void>): Promise<void> {
  try {
    await task();
  } catch {
    // Swallowed on purpose, see above.
  }
}

function hasSchedulerModules(): boolean {
  return Boolean(
    requireOptionalNativeModule("ExpoNotificationScheduler") &&
    requireOptionalNativeModule("ExpoNotificationPermissionsModule"),
  );
}

function hasEmitterModule(): boolean {
  return Boolean(requireOptionalNativeModule("ExpoNotificationsEmitter"));
}

function hasPresenterModule(): boolean {
  return Boolean(requireOptionalNativeModule("ExpoNotificationPresenter"));
}

/** Live Expo adapter; native modules are probed lazily so missing hosts never crash. */
/** The expo-notifications module, as `authDeps` loads it. */
export type ExpoNotificationsModule = typeof import("expo-notifications");

function createExpoNotificationsAdapter(
  loadModule: () => ExpoNotificationsModule,
): CheckInNotificationsAdapter {
  type Response = NonNullable<ReturnType<ExpoNotificationsModule["getLastNotificationResponse"]>>;
  let modulePromise: Promise<ExpoNotificationsModule> | null = null;
  let handlerConfigured = false;
  let channelReady = false;

  const loadNotifications = async (): Promise<ExpoNotificationsModule> => {
    if (!modulePromise) {
      modulePromise = Promise.resolve(loadModule());
    }
    const mod = await modulePromise;
    if (!handlerConfigured) {
      handlerConfigured = true;
      mod.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    }
    return mod;
  };

  const toTap = (response: Response): CheckInTap | null => {
    const { notification } = response;
    const route = extractRoute(notification.request.content.data);
    return route ? { route, key: `${notification.request.identifier}:${notification.date}` } : null;
  };

  return {
    isAvailable: hasSchedulerModules,
    async getPermissionGranted() {
      if (!hasSchedulerModules()) {
        return false;
      }
      const mod = await loadNotifications();
      const status = await mod.getPermissionsAsync();
      return status.granted;
    },
    async requestPermissionGranted() {
      if (!hasSchedulerModules()) {
        return false;
      }
      const mod = await loadNotifications();
      const existing = await mod.getPermissionsAsync();
      if (existing.granted) {
        return true;
      }
      const asked = await mod.requestPermissionsAsync();
      return asked.granted;
    },
    async ensureChannel() {
      if (Platform.OS !== "android" || channelReady || !hasSchedulerModules()) {
        return;
      }
      const mod = await loadNotifications();
      await mod.setNotificationChannelAsync(CHECK_IN_REMINDER_CHANNEL_ID, {
        name: CHECK_IN_REMINDER.channelName,
        importance: mod.AndroidImportance.DEFAULT,
      });
      channelReady = true;
    },
    async schedule(identifier, request) {
      if (!hasSchedulerModules()) {
        return;
      }
      const mod = await loadNotifications();
      await mod.scheduleNotificationAsync({
        identifier,
        content: {
          title: request.title,
          body: request.body,
          data: { route: request.route },
        },
        trigger: request.trigger,
      });
    },
    async cancel(identifier) {
      if (!identifier || !hasSchedulerModules()) {
        return;
      }
      const mod = await loadNotifications();
      await mod.cancelScheduledNotificationAsync(identifier);
    },
    async dismissPresented(isOwn) {
      if (!hasPresenterModule()) {
        return;
      }
      const mod = await loadNotifications();
      const presented = await mod.getPresentedNotificationsAsync();
      for (const notification of presented) {
        const { identifier } = notification.request;
        if (isOwn({ identifier, route: extractRoute(notification.request.content.data) })) {
          await mod.dismissNotificationAsync(identifier);
        }
      }
    },
    subscribeToTap(onTap) {
      if (!hasEmitterModule()) {
        return () => undefined;
      }
      let active = true;
      let remove: (() => void) | undefined;
      void loadNotifications()
        .then((mod) => {
          if (!active) {
            return;
          }
          const sub = mod.addNotificationResponseReceivedListener((response) => {
            const tap = toTap(response);
            if (tap) {
              onTap(tap);
            }
          });
          remove = () => sub.remove();
        })
        .catch(() => undefined);
      return () => {
        active = false;
        remove?.();
      };
    },
    async getLastTap() {
      if (!hasEmitterModule()) {
        return null;
      }
      const mod = await loadNotifications();
      const response = mod.getLastNotificationResponse();
      return response ? toTap(response) : null;
    },
    async clearLastTap() {
      if (!hasEmitterModule()) {
        return;
      }
      const mod = await loadNotifications();
      mod.clearLastNotificationResponse();
    },
  };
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
    await deps.notifications.ensureChannel();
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
    clear: () =>
      serialise(async () => {
        await wipe(false);
        await quietly(() => deps.notifications.clearLastTap());
        await quietly(() => deps.notifications.dismissPresented(isOwnPresented));
      }),
    subscribeToTap(onTap) {
      return deps.notifications.subscribeToTap((tap) => {
        // Handled here, so the phone must not offer it again as the last response.
        void deps.notifications.clearLastTap().catch(() => undefined);
        if (claimTap(tap)) {
          onTap(tap.route);
        }
      });
    },
    async consumeLastTap() {
      const tap = await deps.notifications.getLastTap();
      if (!tap) {
        return null;
      }
      await quietly(() => deps.notifications.clearLastTap());
      return claimTap(tap) ? tap.route : null;
    },
  };
}

/**
 * The reminder on this phone. `loadModule` is called on first use, after the native modules are
 * probed, so a build without them never loads expo-notifications.
 */
export function deviceCheckInReminder(
  store: SecureStoreLike,
  accessible: number,
  loadModule: () => ExpoNotificationsModule,
): CheckInReminder {
  return createCheckInReminder({
    store,
    accessible,
    notifications: createExpoNotificationsAdapter(loadModule),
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

export interface MemoryCheckInNotifications {
  adapter: CheckInNotificationsAdapter;
  /** Every schedule call, in order (a log, including replaced ones). */
  scheduled: Array<{ id: string; request: CheckInNotificationRequest }>;
  /** Every cancel call, in order. */
  cancelled: Array<string>;
  /** What is scheduled right now, by identifier. */
  pending: Map<string, CheckInNotificationRequest>;
  /** Shown in the notification list right now. */
  presented: Array<PresentedNotification>;
  channelsCreated: number;
  permissionRequests: number;
  permissionChecks: number;
  lastTap: CheckInTap | null;
  setGranted: (next: boolean) => void;
  /** A live tap; `key` defaults to a new one each time (a new delivery). */
  emitTap: (route: string, key?: string) => void;
  /** The tap the phone reports as having opened the app, kept until cleared. */
  setLastTap: (route: string | null, key?: string) => void;
}

let fakeTapCounter = 0;
const nextFakeTapKey = () => {
  fakeTapCounter += 1;
  return `fake-tap-${fakeTapCounter}`;
};

/** Fake notifications adapter for unit and screen tests without native modules. */
export function fakeCheckInNotifications(
  initialGranted = true,
  available = true,
): MemoryCheckInNotifications {
  let granted = initialGranted;
  const tapListeners = new Set<(tap: CheckInTap) => void>();
  const fake = {
    scheduled: [] as Array<{ id: string; request: CheckInNotificationRequest }>,
    cancelled: [] as Array<string>,
    pending: new Map<string, CheckInNotificationRequest>(),
    presented: [] as Array<PresentedNotification>,
    channelsCreated: 0,
    permissionRequests: 0,
    permissionChecks: 0,
    lastTap: null as CheckInTap | null,
  };

  return Object.assign(fake, {
    setGranted(next: boolean) {
      granted = next;
    },
    emitTap(route: string, key: string = nextFakeTapKey()) {
      for (const listener of tapListeners) {
        listener({ route, key });
      }
    },
    setLastTap(route: string | null, key: string = nextFakeTapKey()) {
      fake.lastTap = route === null ? null : { route, key };
    },
    adapter: {
      isAvailable: () => available,
      async getPermissionGranted() {
        fake.permissionChecks += 1;
        return granted;
      },
      async requestPermissionGranted() {
        fake.permissionRequests += 1;
        return granted;
      },
      async ensureChannel() {
        fake.channelsCreated += 1;
      },
      async schedule(identifier: string, request: CheckInNotificationRequest) {
        fake.scheduled.push({ id: identifier, request });
        fake.pending.set(identifier, request);
      },
      async cancel(identifier: string) {
        fake.cancelled.push(identifier);
        fake.pending.delete(identifier);
      },
      async dismissPresented(isOwn: (presented: PresentedNotification) => boolean) {
        fake.presented = fake.presented.filter((presented) => !isOwn(presented));
      },
      subscribeToTap(onTap: (tap: CheckInTap) => void) {
        tapListeners.add(onTap);
        return () => {
          tapListeners.delete(onTap);
        };
      },
      async getLastTap() {
        return fake.lastTap;
      },
      async clearLastTap() {
        fake.lastTap = null;
      },
    } satisfies CheckInNotificationsAdapter,
  });
}

/** In-memory SecureStoreLike for unit and screen tests. */
export function memorySecureStore(initial: Record<string, string> = {}): SecureStoreLike {
  const items = new Map<string, string>(Object.entries(initial));
  return {
    async getItemAsync(key) {
      return items.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      items.set(key, value);
    },
    async deleteItemAsync(key) {
      items.delete(key);
    },
  };
}

/** In-memory check-in reminder controller for screen tests (`fakeApp` / `SettingsPreferences`). */
export function memoryCheckInReminder(
  options: MemoryCheckInReminderOptions = {},
): CheckInReminder & { fakeNotifications: MemoryCheckInNotifications; store: SecureStoreLike } {
  const initial: Record<string, string> = {};
  if (options.initialEnabled) {
    initial[CHECK_IN_REMINDER_KEY] = FLAG_ON;
  }
  if (options.initialId) {
    initial[CHECK_IN_REMINDER_ID_KEY] = options.initialId;
  }
  const store = memorySecureStore(initial);
  const fakeNotifications = fakeCheckInNotifications(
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
