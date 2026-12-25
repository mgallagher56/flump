/**
 * Reminders before dates the person has saved (feature plan F2), on this phone only, as the check-in
 * day reminder is: no push tokens and no backend calls. Off until a kind is turned on, and each date
 * is reminded of once.
 *
 * What is kept is which kinds are on and how long before (`flump.date-reminders`); the dates stay on
 * the accounts and the business. `sync` is the one thing that schedules: `useDateReminderSync` calls it with the dates
 * ahead whenever they, the choices or the day change. All changes run one at a time.
 */
import { DATE_REMINDERS, dateReminderNotification } from "@flump/copy/dateReminders";
import {
  DATE_REMINDER_KINDS,
  DATE_REMINDER_LEADS,
  dateReminderDay,
  MAX_DATES_PER_KIND,
} from "@flump/finance-engine/date-reminders";
import type {
  DateReminderChoices,
  DateReminderKind,
  DateReminderLead,
  ReminderDate,
} from "@flump/finance-engine/date-reminders";
import { SchedulableTriggerInputTypes } from "expo-notifications/build/Notifications.types";
import type { SecureStoreLike } from "../auth/tokenStore";
import {
  fakeLocalNotifications,
  memorySecureStore,
  quietly,
  reminderTaps,
} from "./localNotifications";
import type {
  LocalNotificationRequest,
  LocalNotificationsAdapter,
  MemoryLocalNotifications,
  ReminderTaps,
} from "./localNotifications";
import { DATE_REMINDERS_KEY } from "./storageKeys";

export const DATE_REMINDER_CHANNEL_ID = "date-reminders";

/** The page each reminder opens. `page/[key]` picks the tab, and answers for a closed area. */
const DATE_REMINDER_ROUTE = {
  fixedRate: "/page/mortgage",
  zeroPercent: "/page/debt",
  selfAssessment: "/page/tax",
  business: "/business/dates",
} as const satisfies Record<DateReminderKind, string>;
export type DateReminderRoute = (typeof DATE_REMINDER_ROUTE)[DateReminderKind];

const REMINDER_HOUR = 9;
/** The dates of one kind the phone holds at once. iOS keeps 64 for the whole app. */
const PER_KIND = MAX_DATES_PER_KIND;

const identifier = (kind: DateReminderKind, n: number) => `date-reminder-${kind}-${n}`;
const identifiersOf = (kind: DateReminderKind) =>
  Array.from({ length: PER_KIND }, (_, i) => identifier(kind, i + 1));

/** Every identifier a date reminder is scheduled under; nothing else is ever cancelled. */
const DATE_REMINDER_IDENTIFIERS: ReadonlyArray<string> = DATE_REMINDER_KINDS.flatMap(identifiersOf);

export const isDateReminderRoute = (route: string): route is DateReminderRoute =>
  Object.values<string>(DATE_REMINDER_ROUTE).includes(route);

/** 9am on the phone's own clock, on the reminder's day. */
export function dateReminderMoment(date: string, lead: DateReminderLead): Date {
  const [year = 0, month = 1, day = 1] = dateReminderDay(date, lead).split("-").map(Number);
  return new Date(year, month - 1, day, REMINDER_HOUR, 0, 0, 0);
}

export interface DateRemindersState {
  /** False until the saved choices are read. Until then nobody may be told a kind is off. */
  ready: boolean;
  choices: DateReminderChoices;
  permissionDenied: boolean;
}

export interface DateReminders extends ReminderTaps {
  /** False when this build cannot schedule notifications, so the switches are hidden. */
  readonly available: boolean;
  getState: () => DateRemindersState;
  subscribe: (listener: (state: DateRemindersState) => void) => () => void;
  /** Reads the saved choices once, asking for no permission. Rejects when they cannot be read now. */
  start(): Promise<void>;
  /**
   * Turns a kind on at a lead time, or changes it; asks the phone's permission. False when refused,
   * and then every kind is off. Scheduling follows with the next `sync`.
   */
  turnOn(kind: DateReminderKind, lead: DateReminderLead): Promise<boolean>;
  /** Turns a kind off and cancels its reminders at once. */
  turnOff(kind: DateReminderKind): Promise<void>;
  /**
   * Makes what the phone holds match `dates` and the choices: a date of a kind that is off, or whose
   * reminder time has gone by, has none. Notices a permission taken away in the phone's settings.
   * The reminders of a kind in `unread` stay as they are, as its dates could not be read.
   */
  sync(dates: ReadonlyArray<ReminderDate>, unread?: ReadonlyArray<DateReminderKind>): Promise<void>;
  /** Sign-out, session end, account deletion and data reset: nothing of these reminders is left. */
  clear(): Promise<void>;
}

export interface DateRemindersDeps {
  store: SecureStoreLike;
  accessible: number;
  notifications: LocalNotificationsAdapter;
  now?: () => Date;
  isAndroid?: boolean;
}

/** The saved choices, dropping anything this build does not know. */
function parseChoices(saved: string | null): DateReminderChoices {
  let value: unknown;
  try {
    value = JSON.parse(saved ?? "{}");
  } catch {
    return {};
  }
  if (typeof value !== "object" || value === null) {
    return {};
  }
  const entries = new Map<string, unknown>(Object.entries(value));
  const choices: Partial<Record<DateReminderKind, DateReminderLead>> = {};
  for (const kind of DATE_REMINDER_KINDS) {
    const lead = DATE_REMINDER_LEADS.find((known) => known === entries.get(kind));
    if (lead) {
      choices[kind] = lead;
    }
  }
  return choices;
}

export function createDateReminders(deps: DateRemindersDeps): DateReminders {
  const options = { keychainAccessible: deps.accessible };
  const now = deps.now ?? (() => new Date());
  let state: DateRemindersState = { ready: false, choices: {}, permissionDenied: false };
  /** What was last scheduled, so an unchanged sync does nothing. Null: not known. */
  let scheduledKey: string | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<(next: DateRemindersState) => void>();

  function serialise<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  function setState(next: DateRemindersState) {
    state = next;
    for (const listener of listeners) {
      listener(state);
    }
  }

  /** Throws, leaving the choices unknown, when the store cannot be read now (a locked iPhone). */
  async function read() {
    if (state.ready) {
      return;
    }
    const choices = parseChoices(await deps.store.getItemAsync(DATE_REMINDERS_KEY, options));
    setState({ ready: true, choices, permissionDenied: false });
  }

  async function save(choices: DateReminderChoices) {
    // A store that fails leaves the choice in force until the app is next started.
    await quietly(() =>
      Object.keys(choices).length === 0
        ? deps.store.deleteItemAsync(DATE_REMINDERS_KEY, options)
        : deps.store.setItemAsync(DATE_REMINDERS_KEY, JSON.stringify(choices), options),
    );
  }

  async function cancel(identifiers: ReadonlyArray<string>) {
    scheduledKey = null;
    for (const id of identifiers) {
      await quietly(() => deps.notifications.cancel(id));
    }
  }

  async function wipe(permissionDenied: boolean) {
    await cancel(DATE_REMINDER_IDENTIFIERS);
    await save({});
    setState({ ready: true, choices: {}, permissionDenied });
  }

  function requestsFor(dates: ReadonlyArray<ReminderDate>) {
    const wanted = new Map<string, LocalNotificationRequest & { at: Date }>();
    const counts = new Map<DateReminderKind, number>();
    for (const date of dates) {
      const lead = state.choices[date.kind];
      const at = lead && dateReminderMoment(date.date, lead);
      const n = (counts.get(date.kind) ?? 0) + 1;
      if (!at || at.getTime() <= now().getTime() || n > PER_KIND) {
        continue;
      }
      counts.set(date.kind, n);
      wanted.set(identifier(date.kind, n), {
        ...dateReminderNotification(date),
        route: DATE_REMINDER_ROUTE[date.kind],
        at,
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: at,
          ...(deps.isAndroid && { channelId: DATE_REMINDER_CHANNEL_ID }),
        },
      });
    }
    return wanted;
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
    start: () => serialise(read),
    turnOn: (kind, lead) =>
      serialise(async () => {
        await read();
        if (!(await deps.notifications.requestPermissionGranted())) {
          await wipe(true);
          return false;
        }
        const choices = { ...state.choices, [kind]: lead };
        await save(choices);
        setState({ ready: true, choices, permissionDenied: false });
        return true;
      }),
    turnOff: (kind) =>
      serialise(async () => {
        await read();
        const { [kind]: _off, ...choices } = state.choices;
        await cancel(identifiersOf(kind));
        await save(choices);
        setState({ ...state, choices });
      }),
    sync: (dates, unread = []) =>
      serialise(async () => {
        await read();
        if (Object.keys(state.choices).length === 0) {
          return;
        }
        if (!(await deps.notifications.getPermissionGranted())) {
          await wipe(true);
          return;
        }
        const wanted = requestsFor(dates);
        const key = [
          ...unread,
          ...[...wanted].map(([id, r]) => `${id}@${r.at.getTime()}:${r.body}`),
        ].join("|");
        if (key === scheduledKey) {
          return;
        }
        const kept = new Set(unread.flatMap(identifiersOf));
        await cancel(DATE_REMINDER_IDENTIFIERS.filter((id) => !wanted.has(id) && !kept.has(id)));
        if (wanted.size > 0) {
          await deps.notifications.ensureChannel(
            DATE_REMINDER_CHANNEL_ID,
            DATE_REMINDERS.channelName,
          );
        }
        for (const [id, { title, body, route, trigger }] of wanted) {
          await deps.notifications.schedule(id, { title, body, route, trigger });
        }
        scheduledKey = key;
      }),
    clear: () =>
      serialise(async () => {
        await wipe(false);
        await quietly(() => deps.notifications.clearLastTap());
        await quietly(() =>
          deps.notifications.dismissPresented((shown) =>
            DATE_REMINDER_IDENTIFIERS.includes(shown.identifier),
          ),
        );
      }),
    ...reminderTaps(deps.notifications, isDateReminderRoute),
  };
}

/** An in-memory controller for screen and hook tests. */
export function memoryDateReminders(
  over: {
    choices?: DateReminderChoices;
    granted?: boolean;
    available?: boolean;
    now?: () => Date;
    fakeNotifications?: MemoryLocalNotifications;
  } = {},
): DateReminders & { fakeNotifications: MemoryLocalNotifications; store: SecureStoreLike } {
  const store = memorySecureStore(
    over.choices ? { [DATE_REMINDERS_KEY]: JSON.stringify(over.choices) } : {},
  );
  const fakeNotifications =
    over.fakeNotifications ?? fakeLocalNotifications(over.granted ?? true, over.available ?? true);
  const controller = createDateReminders({
    store,
    accessible: 1,
    notifications: fakeNotifications.adapter,
    now: over.now,
  });
  return Object.assign(controller, { fakeNotifications, store });
}
