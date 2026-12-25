import type { ReminderDate } from "@flump/finance-engine/date-reminders";
import { SchedulableTriggerInputTypes } from "expo-notifications/build/Notifications.types";
import { memoryCheckInReminder } from "./checkInReminder";
import {
  createDateReminders,
  DATE_REMINDER_CHANNEL_ID,
  dateReminderMoment,
  memoryDateReminders,
} from "./dateReminders";
import { fakeLocalNotifications, memorySecureStore } from "./localNotifications";
import { DATE_REMINDERS_KEY } from "./storageKeys";

const NOON = new Date(2026, 11, 22, 12);
const now = () => NOON;
const FIX: ReminderDate = { kind: "fixedRate", date: "2027-03-31" };
const CARD: ReminderDate = { kind: "zeroPercent", date: "2027-02-10" };
const OPTIONS = { keychainAccessible: 1 };

const pending = (reminders: ReturnType<typeof memoryDateReminders>) =>
  Object.fromEntries(
    [...reminders.fakeNotifications.pending].map(([id, { trigger }]) => [
      id,
      "date" in trigger ? trigger.date : trigger,
    ]),
  );

describe("dateReminderMoment", () => {
  it("is 9am on the phone's clock, on the reminder's day", () => {
    expect(dateReminderMoment("2027-03-31", "1m")).toEqual(new Date(2027, 1, 28, 9));
  });
});

describe("date reminders", () => {
  it("start off, and reading the choices asks for no permission", async () => {
    const reminders = memoryDateReminders({ now });
    await reminders.start();
    await reminders.sync([FIX, CARD]);
    expect(reminders.getState()).toEqual({ ready: true, choices: {}, permissionDenied: false });
    expect(reminders.fakeNotifications.permissionRequests).toBe(0);
    expect(reminders.fakeNotifications.scheduled).toEqual([]);
  });

  it("schedules only the kinds turned on, naming the date and opening its page", async () => {
    const fake = fakeLocalNotifications(true);
    const store = memorySecureStore();
    const reminders = createDateReminders({
      store,
      accessible: 1,
      notifications: fake.adapter,
      now,
      isAndroid: true,
    });
    expect(await reminders.turnOn("fixedRate", "1m")).toBe(true);
    await reminders.sync([FIX, CARD]);
    expect(await store.getItemAsync(DATE_REMINDERS_KEY, OPTIONS)).toBe('{"fixedRate":"1m"}');
    expect(fake.channelsCreated).toBe(1);
    expect(fake.scheduled).toEqual([
      {
        id: "date-reminder-fixedRate-1",
        request: {
          title: "Fixed rate end date",
          body: "A fixed mortgage rate you saved in Flump ends on 31 March 2027.",
          route: "/page/mortgage",
          trigger: {
            type: "date",
            date: new Date(2027, 1, 28, 9),
            channelId: DATE_REMINDER_CHANNEL_ID,
          },
        },
      },
    ]);
  });

  it("a reminder time that has gone by, to the minute, is not scheduled", async () => {
    // One week before 29 December 2026 is 22 December, 9am.
    const soon: ReminderDate = { kind: "zeroPercent", date: "2026-12-29" };
    for (const [at, count] of [
      [new Date(2026, 11, 22, 8, 59), 1],
      [new Date(2026, 11, 22, 9, 0), 0],
    ] as const) {
      const reminders = memoryDateReminders({ choices: { zeroPercent: "1w" }, now: () => at });
      await reminders.sync([soon]);
      expect(reminders.fakeNotifications.pending.size).toBe(count);
    }
  });

  it("a later date is reminded of when eight nearer ones have no reminder left to come", async () => {
    const reminders = memoryDateReminders({ choices: { business: "6m" }, now });
    const near = Array.from({ length: 8 }, (_, i): ReminderDate => ({
      kind: "business",
      date: `2027-01-1${i}`,
    }));
    await reminders.sync([...near, { kind: "business", date: "2027-12-20" }]);
    expect(pending(reminders)).toEqual({ "date-reminder-business-1": new Date(2027, 5, 20, 9) });
  });

  it("a changed lead time, date or list replaces what was scheduled; an unchanged one does nothing", async () => {
    const reminders = memoryDateReminders({
      choices: { fixedRate: "1m", zeroPercent: "2w" },
      now,
    });
    await reminders.sync([FIX, CARD]);
    expect(pending(reminders)).toEqual({
      "date-reminder-fixedRate-1": new Date(2027, 1, 28, 9),
      "date-reminder-zeroPercent-1": new Date(2027, 0, 27, 9),
    });
    await reminders.sync([FIX, CARD]);
    expect(reminders.fakeNotifications.scheduled).toHaveLength(2);

    await reminders.turnOn("fixedRate", "1w");
    await reminders.sync([{ kind: "fixedRate", date: "2027-05-31" }]);
    expect(pending(reminders)).toEqual({
      "date-reminder-fixedRate-1": new Date(2027, 4, 24, 9),
    });
  });

  it("turning a kind off cancels its reminders at once and keeps the others", async () => {
    const reminders = memoryDateReminders({
      choices: { fixedRate: "1m", zeroPercent: "2w" },
      now,
    });
    await reminders.sync([FIX, CARD]);
    await reminders.turnOff("fixedRate");
    expect(Object.keys(pending(reminders))).toEqual(["date-reminder-zeroPercent-1"]);
    expect(await reminders.store.getItemAsync(DATE_REMINDERS_KEY, OPTIONS)).toBe(
      '{"zeroPercent":"2w"}',
    );
    await reminders.turnOff("zeroPercent");
    expect(pending(reminders)).toEqual({});
    expect(await reminders.store.getItemAsync(DATE_REMINDERS_KEY, OPTIONS)).toBeNull();
  });

  it("a refused permission leaves every kind off and says so", async () => {
    const reminders = memoryDateReminders({ granted: false, now });
    expect(await reminders.turnOn("fixedRate", "1m")).toBe(false);
    expect(reminders.getState()).toEqual({ ready: true, choices: {}, permissionDenied: true });
    reminders.fakeNotifications.setGranted(true);
    expect(await reminders.turnOn("fixedRate", "1m")).toBe(true);
    expect(reminders.getState().permissionDenied).toBe(false);
  });

  it("a permission taken away in the phone's settings switches off at the next sync", async () => {
    const reminders = memoryDateReminders({ choices: { fixedRate: "1m" }, now });
    await reminders.sync([FIX]);
    reminders.fakeNotifications.setGranted(false);
    await reminders.sync([FIX]);
    expect(reminders.getState()).toEqual({ ready: true, choices: {}, permissionDenied: true });
    expect(pending(reminders)).toEqual({});
  });

  it("a failed schedule is tried again at the next sync", async () => {
    const reminders = memoryDateReminders({ choices: { fixedRate: "1m" }, now });
    jest
      .spyOn(reminders.fakeNotifications.adapter, "schedule")
      .mockRejectedValueOnce(new Error("busy"));
    await expect(reminders.sync([FIX])).rejects.toThrow("busy");
    await reminders.sync([FIX]);
    expect(Object.keys(pending(reminders))).toEqual(["date-reminder-fixedRate-1"]);
  });

  it.each([
    ["not JSON", "{"],
    ["not a map", "null"],
    ["a kind and a time this build does not know", '{"pension":"1m","fixedRate":"9y"}'],
  ])("saved choices that are %s read as off", async (_name, saved) => {
    const reminders = createDateReminders({
      store: memorySecureStore({ [DATE_REMINDERS_KEY]: saved }),
      accessible: 1,
      notifications: fakeLocalNotifications(true).adapter,
      now,
    });
    await reminders.start();
    expect(reminders.getState()).toEqual({ ready: true, choices: {}, permissionDenied: false });
  });

  it("choices that cannot be read stay unknown, and are neither shown off nor written over", async () => {
    const store = memorySecureStore({ [DATE_REMINDERS_KEY]: '{"zeroPercent":"2w"}' });
    const reminders = createDateReminders({
      store,
      accessible: 1,
      notifications: fakeLocalNotifications(true).adapter,
      now,
    });
    const read = jest.spyOn(store, "getItemAsync").mockRejectedValue(new Error("locked"));
    await expect(reminders.start()).rejects.toThrow("locked");
    await expect(reminders.turnOn("fixedRate", "1m")).rejects.toThrow("locked");
    expect(reminders.getState().ready).toBe(false);
    read.mockRestore();
    await reminders.turnOn("fixedRate", "1m");
    expect(reminders.getState().choices).toEqual({ zeroPercent: "2w", fixedRate: "1m" });
  });

  it("clear() during a sync still ends with nothing scheduled", async () => {
    const reminders = memoryDateReminders({ choices: { fixedRate: "1m" }, now });
    const { adapter } = reminders.fakeNotifications;
    const schedule = adapter.schedule.bind(adapter);
    let cleared: Promise<void> | undefined;
    // Signed out while the phone is still taking the reminder.
    jest.spyOn(adapter, "schedule").mockImplementationOnce(async (id, request) => {
      cleared = reminders.clear();
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 5);
      });
      await schedule(id, request);
    });
    await reminders.sync([FIX]);
    expect(cleared).toBeDefined();
    await cleared;
    expect(pending(reminders)).toEqual({});
    expect(reminders.getState().choices).toEqual({});
  });

  it("clear() leaves nothing scheduled, shown or saved, and not the check-in reminder's", async () => {
    const fake = fakeLocalNotifications(true);
    const reminders = memoryDateReminders({
      choices: { fixedRate: "1m" },
      now,
      fakeNotifications: fake,
    });
    await reminders.sync([FIX]);
    fake.pending.set("monthly-check-in-reminder", {
      title: "",
      body: "",
      route: "/check-in",
      trigger: { type: SchedulableTriggerInputTypes.MONTHLY, day: 1, hour: 9, minute: 0 },
    });
    fake.presented = [
      { identifier: "date-reminder-zeroPercent-1", route: "/page/debt" },
      { identifier: "monthly-check-in-reminder", route: "/check-in" },
    ];
    await reminders.clear();
    expect([...fake.pending.keys()]).toEqual(["monthly-check-in-reminder"]);
    expect(fake.presented.map((p) => p.identifier)).toEqual(["monthly-check-in-reminder"]);
    expect(await reminders.store.getItemAsync(DATE_REMINDERS_KEY, OPTIONS)).toBeNull();
  });

  it("each reminder takes only its own taps, whichever asks first", async () => {
    const reminders = memoryDateReminders({ now });
    const fake = reminders.fakeNotifications;
    const checkIn = memoryCheckInReminder();
    // Both read the phone's one last response, as the two do in the app.
    jest.spyOn(checkIn.fakeNotifications.adapter, "getLastTap").mockImplementation(async () => {
      return fake.lastTap;
    });
    jest.spyOn(checkIn.fakeNotifications.adapter, "clearLastTap").mockImplementation(async () => {
      fake.lastTap = null;
    });

    fake.setLastTap("/page/mortgage");
    expect(await checkIn.consumeLastTap()).toBeNull();
    expect(await reminders.consumeLastTap()).toBe("/page/mortgage");
    expect(fake.lastTap).toBeNull();

    fake.setLastTap("/check-in");
    expect(await reminders.consumeLastTap()).toBeNull();
    expect(await checkIn.consumeLastTap()).toBe("/check-in");
  });
});
