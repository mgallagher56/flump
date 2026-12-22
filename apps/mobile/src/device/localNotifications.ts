/**
 * The phone's own notifications, scheduled on this phone only (no push tokens, no backend calls),
 * shared by the check-in day reminder (`checkInReminder.ts`) and the date reminders
 * (`dateReminders.ts`). Each owns its identifiers, routes and Android channel, and touches nothing
 * of the other's: a tap is claimed only by the reminder whose route it carries, and is left for the
 * other one otherwise.
 */
import { requireOptionalNativeModule } from "expo";
import type { DateTriggerInput, MonthlyTriggerInput } from "expo-notifications";
import { Platform } from "react-native";
import type { SecureStoreLike } from "../auth/tokenStore";

export type NotificationTrigger = MonthlyTriggerInput | DateTriggerInput;

export interface LocalNotificationRequest {
  title: string;
  body: string;
  route: string;
  trigger: NotificationTrigger;
}

/** A tapped notification: its route and a key (request identifier plus delivery date). */
interface NotificationTap {
  route: string;
  key: string;
}

/** A notification still showing in the phone's notification list. */
export interface PresentedNotification {
  identifier: string;
  route: string | null;
}

export interface LocalNotificationsAdapter {
  /** False when the native notification modules are missing (an older development build). */
  isAvailable(): boolean;
  getPermissionGranted(): Promise<boolean>;
  requestPermissionGranted(): Promise<boolean>;
  /** Android only: makes the channel, whose name the phone's settings show. */
  ensureChannel(channelId: string, name: string): Promise<void>;
  /** Schedules under `identifier`, replacing anything already scheduled under it. */
  schedule(identifier: string, request: LocalNotificationRequest): Promise<void>;
  /** Cancels ONLY the named reminder identifier (never cancels other notifications). */
  cancel(identifier: string): Promise<void>;
  /** Removes the shown notifications `isOwn` picks from the phone's notification list. */
  dismissPresented(isOwn: (presented: PresentedNotification) => boolean): Promise<void>;
  subscribeToTap(onTap: (tap: NotificationTap) => void): () => void;
  /** The tap that opened the app, kept by the phone until `clearLastTap`. */
  getLastTap(): Promise<NotificationTap | null>;
  clearLastTap(): Promise<void>;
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
 * cold start reported both live and as the last response opens its page once.
 */
const handledTaps = new Set<string>();

function claimTap(tap: NotificationTap, isOwnRoute: (route: string) => boolean): boolean {
  if (!isOwnRoute(tap.route) || handledTaps.has(tap.key)) {
    return false;
  }
  handledTaps.add(tap.key);
  return true;
}

export interface ReminderTaps {
  /** Live taps, each handled once even across remounts. */
  subscribeToTap(onTap: (route: string) => void): () => void;
  /** The tap that opened the app, handled once even across remounts. */
  consumeLastTap(): Promise<string | null>;
}

/**
 * The taps on one reminder's notifications. Another reminder's tap is neither handled nor cleared:
 * the phone keeps one "last response", so clearing it here would lose a tap the other has yet to read.
 */
export function reminderTaps(
  notifications: LocalNotificationsAdapter,
  isOwnRoute: (route: string) => boolean,
): ReminderTaps {
  return {
    subscribeToTap(onTap) {
      return notifications.subscribeToTap((tap) => {
        if (!isOwnRoute(tap.route)) {
          return;
        }
        // Handled here, so the phone must not offer it again as the last response.
        void notifications.clearLastTap().catch(() => undefined);
        if (claimTap(tap, isOwnRoute)) {
          onTap(tap.route);
        }
      });
    },
    async consumeLastTap() {
      const tap = await notifications.getLastTap();
      if (!tap || !isOwnRoute(tap.route)) {
        return null;
      }
      await quietly(() => notifications.clearLastTap());
      return claimTap(tap, isOwnRoute) ? tap.route : null;
    },
  };
}

/** Runs a clean-up step: a native or SecureStore failure must not stop the rest of the clean-up. */
export async function quietly(task: () => Promise<void>): Promise<void> {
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

/** The expo-notifications module, as `authDeps` loads it. */
export type ExpoNotificationsModule = typeof import("expo-notifications");

/** Live Expo adapter; native modules are probed lazily so missing hosts never crash. */
export function createExpoNotificationsAdapter(
  loadModule: () => ExpoNotificationsModule,
): LocalNotificationsAdapter {
  type Response = NonNullable<ReturnType<ExpoNotificationsModule["getLastNotificationResponse"]>>;
  let modulePromise: Promise<ExpoNotificationsModule> | null = null;
  let handlerConfigured = false;
  const channelsReady = new Set<string>();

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

  const toTap = (response: Response): NotificationTap | null => {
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
    async ensureChannel(channelId, name) {
      if (Platform.OS !== "android" || channelsReady.has(channelId) || !hasSchedulerModules()) {
        return;
      }
      const mod = await loadNotifications();
      await mod.setNotificationChannelAsync(channelId, {
        name,
        importance: mod.AndroidImportance.DEFAULT,
      });
      channelsReady.add(channelId);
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

export interface MemoryLocalNotifications {
  adapter: LocalNotificationsAdapter;
  /** Every schedule call, in order (a log, including replaced ones). */
  scheduled: Array<{ id: string; request: LocalNotificationRequest }>;
  /** Every cancel call, in order. */
  cancelled: Array<string>;
  /** What is scheduled right now, by identifier. */
  pending: Map<string, LocalNotificationRequest>;
  /** Shown in the notification list right now. */
  presented: Array<PresentedNotification>;
  channelsCreated: number;
  permissionRequests: number;
  permissionChecks: number;
  lastTap: NotificationTap | null;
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
export function fakeLocalNotifications(
  initialGranted = true,
  available = true,
): MemoryLocalNotifications {
  let granted = initialGranted;
  const tapListeners = new Set<(tap: NotificationTap) => void>();
  const fake = {
    scheduled: [] as Array<{ id: string; request: LocalNotificationRequest }>,
    cancelled: [] as Array<string>,
    pending: new Map<string, LocalNotificationRequest>(),
    presented: [] as Array<PresentedNotification>,
    channelsCreated: 0,
    permissionRequests: 0,
    permissionChecks: 0,
    lastTap: null as NotificationTap | null,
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
      async schedule(identifier: string, request: LocalNotificationRequest) {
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
      subscribeToTap(onTap: (tap: NotificationTap) => void) {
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
    } satisfies LocalNotificationsAdapter,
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
