import { SchedulableTriggerInputTypes } from "expo-notifications/build/Notifications.types";
import {
  buildCheckInSchedule,
  buildCheckInTrigger,
  CHECK_IN_REMINDER_CHANNEL_ID,
  CHECK_IN_REMINDER_IDENTIFIER,
  CHECK_IN_REMINDER_IDENTIFIERS,
  CHECK_IN_REMINDER_ROUTE,
  clampCheckInDay,
  createCheckInReminder,
  nextCheckInReminderDate,
} from "./checkInReminder";
import { fakeLocalNotifications, memorySecureStore } from "./localNotifications";
import { CHECK_IN_REMINDER_ID_KEY, CHECK_IN_REMINDER_KEY } from "./storageKeys";

function reminderWithAvailability(available: boolean) {
  return createCheckInReminder({
    store: memorySecureStore(),
    accessible: 1,
    notifications: fakeLocalNotifications(true, available).adapter,
  });
}

describe("clampCheckInDay", () => {
  it("clamps to the 1 to 31 range and defaults invalid numbers to 1", () => {
    expect(clampCheckInDay(0)).toBe(1);
    expect(clampCheckInDay(-5)).toBe(1);
    expect(clampCheckInDay(1)).toBe(1);
    expect(clampCheckInDay(28)).toBe(28);
    expect(clampCheckInDay(31)).toBe(31);
    expect(clampCheckInDay(45)).toBe(31);
    expect(clampCheckInDay(14.8)).toBe(14);
    expect(clampCheckInDay(Number.NaN)).toBe(1);
  });
});

describe("nextCheckInReminderDate", () => {
  it("picks 09:00 on the same day when called before 09:00, and advances after 09:00", () => {
    const beforeNine = new Date(2026, 3, 15, 8, 59, 0, 0);
    expect(nextCheckInReminderDate(15, beforeNine)).toEqual(new Date(2026, 3, 15, 9, 0, 0, 0));

    const atNine = new Date(2026, 3, 15, 9, 0, 0, 0);
    expect(nextCheckInReminderDate(15, atNine)).toEqual(new Date(2026, 4, 15, 9, 0, 0, 0));

    const afterNine = new Date(2026, 3, 15, 9, 1, 0, 0);
    expect(nextCheckInReminderDate(15, afterNine)).toEqual(new Date(2026, 4, 15, 9, 0, 0, 0));
  });

  it("clamps days 29, 30 and 31 to February 28 in a non-leap year and 29 in a leap year", () => {
    const jan31AfterNine2027 = new Date(2027, 0, 31, 10, 0, 0, 0);
    expect(nextCheckInReminderDate(31, jan31AfterNine2027)).toEqual(
      new Date(2027, 1, 28, 9, 0, 0, 0),
    );
    expect(nextCheckInReminderDate(29, jan31AfterNine2027)).toEqual(
      new Date(2027, 1, 28, 9, 0, 0, 0),
    );

    const jan31AfterNine2028 = new Date(2028, 0, 31, 10, 0, 0, 0);
    expect(nextCheckInReminderDate(31, jan31AfterNine2028)).toEqual(
      new Date(2028, 1, 29, 9, 0, 0, 0),
    );
    expect(nextCheckInReminderDate(29, jan31AfterNine2028)).toEqual(
      new Date(2028, 1, 29, 9, 0, 0, 0),
    );
  });

  it("clamps day 31 to 30 in 30-day months and rolls December over into January", () => {
    const apr1 = new Date(2026, 3, 1, 10, 0, 0, 0);
    expect(nextCheckInReminderDate(31, apr1)).toEqual(new Date(2026, 3, 30, 9, 0, 0, 0));

    const dec31AfterNine = new Date(2026, 11, 31, 12, 0, 0, 0);
    expect(nextCheckInReminderDate(31, dec31AfterNine)).toEqual(new Date(2027, 0, 31, 9, 0, 0, 0));
  });
});

describe("buildCheckInTrigger", () => {
  it("uses MONTHLY for days 1 to 28 and DATE for days 29 to 31", () => {
    const now = new Date(2026, 1, 10, 12, 0, 0, 0);
    expect(buildCheckInTrigger(28, now, CHECK_IN_REMINDER_CHANNEL_ID)).toEqual({
      type: SchedulableTriggerInputTypes.MONTHLY,
      day: 28,
      hour: 9,
      minute: 0,
      channelId: CHECK_IN_REMINDER_CHANNEL_ID,
    });
    expect(buildCheckInTrigger(5, now)).toEqual({
      type: SchedulableTriggerInputTypes.MONTHLY,
      day: 5,
      hour: 9,
      minute: 0,
    });
    expect(buildCheckInTrigger(30, now)).toEqual({
      type: SchedulableTriggerInputTypes.DATE,
      date: new Date(2026, 1, 28, 9, 0, 0, 0),
    });
  });
});

const STORE_OPTIONS = { keychainAccessible: 1 };

describe("createCheckInReminder", () => {
  it("starts off by default and reads stored state without asking for permission", async () => {
    const store = memorySecureStore();
    const fake = fakeLocalNotifications(true);
    const reminder = createCheckInReminder({
      store,
      accessible: 1,
      notifications: fake.adapter,
    });

    await reminder.start();
    expect(reminder.getState()).toEqual({ ready: true, enabled: false, permissionDenied: false });
    expect(fake.permissionRequests).toBe(0);
    expect(fake.permissionChecks).toBe(0);
    expect(fake.scheduled).toEqual([]);
  });

  it("enables on permission grant, creates Android channel and schedules under Flump's own identifier", async () => {
    const store = memorySecureStore();
    const fake = fakeLocalNotifications(true);
    const reminder = createCheckInReminder({
      store,
      accessible: 1,
      notifications: fake.adapter,
      now: () => new Date(2026, 4, 10, 12, 0, 0, 0),
      isAndroid: true,
    });

    const allowed = await reminder.enable(14);
    expect(allowed).toBe(true);
    expect(fake.permissionRequests).toBe(1);
    expect(fake.channelsCreated).toBe(1);
    expect(fake.scheduled).toEqual([
      {
        id: CHECK_IN_REMINDER_IDENTIFIER,
        request: {
          title: "Time for your monthly check-in",
          body: "Update your balances to see how your net worth has changed.",
          route: CHECK_IN_REMINDER_ROUTE,
          trigger: {
            type: SchedulableTriggerInputTypes.MONTHLY,
            day: 14,
            hour: 9,
            minute: 0,
            channelId: CHECK_IN_REMINDER_CHANNEL_ID,
          },
        },
      },
    ]);
    expect(reminder.getState()).toEqual({ ready: true, enabled: true, permissionDenied: false });
    expect([...fake.pending.keys()]).toEqual([CHECK_IN_REMINDER_IDENTIFIER]);
    expect(await store.getItemAsync(CHECK_IN_REMINDER_KEY, STORE_OPTIONS)).toBe("on");
    // The identifier is fixed, so nothing needs storing.
    expect(await store.getItemAsync(CHECK_IN_REMINDER_ID_KEY, STORE_OPTIONS)).toBeNull();
  });

  it("reverts off, schedules nothing and flags permissionDenied when permission is refused", async () => {
    const store = memorySecureStore();
    const fake = fakeLocalNotifications(false);
    const reminder = createCheckInReminder({
      store,
      accessible: 1,
      notifications: fake.adapter,
    });

    const allowed = await reminder.enable(10);
    expect(allowed).toBe(false);
    expect(fake.permissionRequests).toBe(1);
    expect(fake.scheduled).toEqual([]);
    expect(reminder.getState()).toEqual({ ready: true, enabled: false, permissionDenied: true });
    expect(await store.getItemAsync(CHECK_IN_REMINDER_KEY, STORE_OPTIONS)).toBeNull();
    expect(await store.getItemAsync(CHECK_IN_REMINDER_ID_KEY, STORE_OPTIONS)).toBeNull();
  });

  it("reschedules when check-in day changes, cancelling only Flump's own identifiers", async () => {
    const store = memorySecureStore();
    const fake = fakeLocalNotifications(true);
    const reminder = createCheckInReminder({
      store,
      accessible: 1,
      notifications: fake.adapter,
    });

    await reminder.enable(5);
    await reminder.reschedule(19);
    expect(fake.cancelled.every((id) => CHECK_IN_REMINDER_IDENTIFIERS.includes(id))).toBe(true);
    expect(fake.scheduled).toHaveLength(2);
    expect(fake.scheduled[1]).toEqual({
      id: CHECK_IN_REMINDER_IDENTIFIER,
      request: expect.objectContaining({
        trigger: {
          type: SchedulableTriggerInputTypes.MONTHLY,
          day: 19,
          hour: 9,
          minute: 0,
        },
      }),
    });
    expect([...fake.pending.keys()]).toEqual([CHECK_IN_REMINDER_IDENTIFIER]);

    await reminder.disable();
    expect(fake.pending.size).toBe(0);
    expect(await store.getItemAsync(CHECK_IN_REMINDER_KEY, STORE_OPTIONS)).toBeNull();
    expect(await store.getItemAsync(CHECK_IN_REMINDER_ID_KEY, STORE_OPTIONS)).toBeNull();

    await reminder.reschedule(22);
    expect(fake.scheduled).toHaveLength(2);
  });

  it("a reschedule and an open-sync for the new day together leave exactly one of Flump's reminders", async () => {
    const fake = fakeLocalNotifications(true);
    const reminder = createCheckInReminder({
      store: memorySecureStore(),
      accessible: 1,
      notifications: fake.adapter,
      now: () => new Date(2027, 0, 10, 12, 0, 0, 0),
    });
    await reminder.enable(10);

    await Promise.all([reminder.reschedule(20), reminder.syncOnOpen(20)]);
    expect([...fake.pending.keys()]).toEqual([CHECK_IN_REMINDER_IDENTIFIER]);
    expect(fake.pending.get(CHECK_IN_REMINDER_IDENTIFIER)?.trigger).toMatchObject({ day: 20 });

    // Moving to the 31st swaps the repeating reminder for the dated ones, with nothing left over.
    await Promise.all([reminder.reschedule(31), reminder.syncOnOpen(31)]);
    expect([...fake.pending.keys()].sort()).toEqual(
      CHECK_IN_REMINDER_IDENTIFIERS.filter((id) => id !== CHECK_IN_REMINDER_IDENTIFIER).sort(),
    );

    await reminder.disable();
    expect(fake.pending.size).toBe(0);
  });

  it("clear() while a schedule is running leaves nothing of Flump's scheduled", async () => {
    const fake = fakeLocalNotifications(true);
    const reminder = createCheckInReminder({
      store: memorySecureStore(),
      accessible: 1,
      notifications: fake.adapter,
    });

    const enabling = reminder.enable(14);
    const clearing = reminder.clear();
    await Promise.all([enabling, clearing]);

    expect(fake.scheduled).toHaveLength(1);
    expect(fake.pending.size).toBe(0);
    expect(reminder.getState()).toEqual({ ready: true, enabled: false, permissionDenied: false });
  });

  it("cancels an older install's stored identifier and removes its key", async () => {
    const store = memorySecureStore({
      [CHECK_IN_REMINDER_KEY]: "on",
      [CHECK_IN_REMINDER_ID_KEY]: "legacy-random-id",
    });
    const fake = fakeLocalNotifications(true);
    fake.pending.set("legacy-random-id", {
      title: "t",
      body: "b",
      route: CHECK_IN_REMINDER_ROUTE,
      trigger: buildCheckInTrigger(3),
    });
    fake.pending.set("someone-elses-notification", {
      title: "t",
      body: "b",
      route: "/elsewhere",
      trigger: buildCheckInTrigger(3),
    });
    const reminder = createCheckInReminder({ store, accessible: 1, notifications: fake.adapter });

    await reminder.reschedule(3);
    expect([...fake.pending.keys()].sort()).toEqual(
      [CHECK_IN_REMINDER_IDENTIFIER, "someone-elses-notification"].sort(),
    );
    expect(await store.getItemAsync(CHECK_IN_REMINDER_ID_KEY, STORE_OPTIONS)).toBeNull();
    expect(fake.cancelled).not.toContain("someone-elses-notification");
  });

  it("days 29 to 31 schedule the next 12 dates, clamped to each month's end, and top up on open", async () => {
    let clock = new Date(2027, 0, 31, 10, 0, 0, 0);
    const store = memorySecureStore();
    const fake = fakeLocalNotifications(true);
    const reminder = createCheckInReminder({
      store,
      accessible: 1,
      notifications: fake.adapter,
      now: () => clock,
    });

    await reminder.enable(31);
    const dates = (ids: Array<string>) =>
      ids.map((id) => {
        const trigger = fake.pending.get(id)?.trigger;
        return trigger && "date" in trigger ? trigger.date : undefined;
      });
    const dated = CHECK_IN_REMINDER_IDENTIFIERS.slice(1);
    expect(fake.pending.size).toBe(12);
    expect(dates(dated)).toEqual([
      new Date(2027, 1, 28, 9, 0, 0, 0),
      new Date(2027, 2, 31, 9, 0, 0, 0),
      new Date(2027, 3, 30, 9, 0, 0, 0),
      new Date(2027, 4, 31, 9, 0, 0, 0),
      new Date(2027, 5, 30, 9, 0, 0, 0),
      new Date(2027, 6, 31, 9, 0, 0, 0),
      new Date(2027, 7, 31, 9, 0, 0, 0),
      new Date(2027, 8, 30, 9, 0, 0, 0),
      new Date(2027, 9, 31, 9, 0, 0, 0),
      new Date(2027, 10, 30, 9, 0, 0, 0),
      new Date(2027, 11, 31, 9, 0, 0, 0),
      new Date(2028, 0, 31, 9, 0, 0, 0),
    ]);

    // Same day, nothing passed: no new schedule calls.
    await reminder.syncOnOpen(31);
    expect(fake.scheduled).toHaveLength(12);
    expect(fake.permissionRequests).toBe(1);

    // After the February one fires, opening the app tops the list back up to a year ahead.
    clock = new Date(2027, 1, 28, 10, 0, 0, 0);
    await reminder.syncOnOpen(31);
    expect(fake.pending.size).toBe(12);
    expect(dates(dated)[0]).toEqual(new Date(2027, 2, 31, 9, 0, 0, 0));
    expect(dates(dated)[11]).toEqual(new Date(2028, 1, 29, 9, 0, 0, 0));
  });

  it("buildCheckInSchedule uses one repeating reminder for days 1 to 28", () => {
    expect(buildCheckInSchedule(28, new Date(2027, 0, 1))).toEqual([
      {
        identifier: CHECK_IN_REMINDER_IDENTIFIER,
        trigger: { type: SchedulableTriggerInputTypes.MONTHLY, day: 28, hour: 9, minute: 0 },
      },
    ]);
  });

  it("a permission revoked in the phone's settings switches off and shows the message, on open as on reschedule", async () => {
    for (const run of ["syncOnOpen", "reschedule"] as const) {
      const fake = fakeLocalNotifications(true);
      const reminder = createCheckInReminder({
        store: memorySecureStore(),
        accessible: 1,
        notifications: fake.adapter,
      });
      await reminder.enable(12);
      fake.setGranted(false);
      await reminder[run](12);
      expect(fake.pending.size).toBe(0);
      expect(reminder.getState()).toEqual({ ready: true, enabled: false, permissionDenied: true });
      expect(fake.permissionRequests).toBe(1);
    }
  });

  it("clear() cancels Flump's reminders even before start(), wipes keys, forgets the last tap and empties Flump's tray entries", async () => {
    const store = memorySecureStore();
    await store.setItemAsync(CHECK_IN_REMINDER_KEY, "on", STORE_OPTIONS);
    await store.setItemAsync(CHECK_IN_REMINDER_ID_KEY, "persisted-id-42", STORE_OPTIONS);
    const fake = fakeLocalNotifications(true);
    fake.setLastTap(CHECK_IN_REMINDER_ROUTE);
    fake.presented.push(
      { identifier: CHECK_IN_REMINDER_IDENTIFIER, route: CHECK_IN_REMINDER_ROUTE },
      { identifier: "persisted-id-42", route: CHECK_IN_REMINDER_ROUTE },
      { identifier: "another-app-thing", route: null },
    );
    const reminder = createCheckInReminder({
      store,
      accessible: 1,
      notifications: fake.adapter,
    });

    await reminder.clear();
    expect(fake.cancelled).toContain("persisted-id-42");
    expect(fake.cancelled.filter((id) => id !== "persisted-id-42").sort()).toEqual(
      [...CHECK_IN_REMINDER_IDENTIFIERS].sort(),
    );
    expect(fake.lastTap).toBeNull();
    expect(fake.presented).toEqual([{ identifier: "another-app-thing", route: null }]);
    expect(await store.getItemAsync(CHECK_IN_REMINDER_KEY, STORE_OPTIONS)).toBeNull();
    expect(await store.getItemAsync(CHECK_IN_REMINDER_ID_KEY, STORE_OPTIONS)).toBeNull();
    expect(reminder.getState()).toEqual({ ready: true, enabled: false, permissionDenied: false });
  });

  it("reports whether this build can schedule notifications", () => {
    expect(reminderWithAvailability(true).available).toBe(true);
    expect(reminderWithAvailability(false).available).toBe(false);
  });

  it("only forwards tap events and cold-start taps for the check-in route", async () => {
    const store = memorySecureStore();
    const fake = fakeLocalNotifications(true);
    const reminder = createCheckInReminder({
      store,
      accessible: 1,
      notifications: fake.adapter,
    });

    const seen: Array<string> = [];
    const unsubscribe = reminder.subscribeToTap((route) => seen.push(route));
    fake.emitTap("/other");
    fake.emitTap(CHECK_IN_REMINDER_ROUTE);
    unsubscribe();
    fake.emitTap(CHECK_IN_REMINDER_ROUTE);
    expect(seen).toEqual([CHECK_IN_REMINDER_ROUTE]);

    fake.setLastTap("/other");
    expect(await reminder.consumeLastTap()).toBeNull();
    // Left for the reminder it belongs to.
    expect(fake.lastTap?.route).toBe("/other");
    fake.setLastTap(CHECK_IN_REMINDER_ROUTE);
    expect(await reminder.consumeLastTap()).toBe(CHECK_IN_REMINDER_ROUTE);
    expect(await reminder.consumeLastTap()).toBeNull();
  });

  it("handles each tap once: a live tap clears the last response and is never replayed", async () => {
    const fake = fakeLocalNotifications(true);
    const reminder = createCheckInReminder({
      store: memorySecureStore(),
      accessible: 1,
      notifications: fake.adapter,
    });
    const seen: Array<string> = [];

    // Cold start: the phone reports the tap both live and as the last response.
    fake.setLastTap(CHECK_IN_REMINDER_ROUTE, "tap-a");
    const first = reminder.subscribeToTap((route) => seen.push(route));
    fake.emitTap(CHECK_IN_REMINDER_ROUTE, "tap-a");
    expect(fake.lastTap).toBeNull();
    fake.setLastTap(CHECK_IN_REMINDER_ROUTE, "tap-a");
    expect(await reminder.consumeLastTap()).toBeNull();
    expect(seen).toEqual([CHECK_IN_REMINDER_ROUTE]);
    first();

    // Remounted later (an unlock, or sign-out then sign-in): the same response is not replayed,
    // even by a new controller.
    const again = createCheckInReminder({
      store: memorySecureStore(),
      accessible: 1,
      notifications: fake.adapter,
    });
    const second = again.subscribeToTap((route) => seen.push(route));
    fake.setLastTap(CHECK_IN_REMINDER_ROUTE, "tap-a");
    expect(await again.consumeLastTap()).toBeNull();
    fake.emitTap(CHECK_IN_REMINDER_ROUTE, "tap-a");
    expect(seen).toEqual([CHECK_IN_REMINDER_ROUTE]);

    // A new delivery is a new tap.
    fake.emitTap(CHECK_IN_REMINDER_ROUTE, "tap-b");
    expect(seen).toEqual([CHECK_IN_REMINDER_ROUTE, CHECK_IN_REMINDER_ROUTE]);
    second();
  });
});
