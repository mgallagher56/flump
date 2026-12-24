import { act, render } from "@testing-library/react-native";
import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import { SessionProvider } from "../../auth/SessionProvider";
import { ApiProvider } from "../../data/ApiProvider";
import { fakeApi, testQueryClient } from "../../data/fakeApi";
import type { AppProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import { CHECK_IN_REMINDER_IDENTIFIER, memoryCheckInReminder } from "../../device/checkInReminder";
import { CHECK_IN_REMINDER_ID_KEY } from "../../device/storageKeys";
import { fakeApp } from "../../testing/fakeAppSession";
import { household, routes } from "./checkInTestData";
import { useCheckInReminderSync } from "./useCheckInReminderSync";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  router: {
    push: (href: unknown) => {
      mockPush(href);
    },
  },
}));

function Bridge() {
  useCheckInReminderSync();
  return null;
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

describe("useCheckInReminderSync", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockPush.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("starts without requesting permission, syncs after profile loads and resyncs on foreground", async () => {
    let appStateListener: ((state: AppStateStatus) => void) | undefined;
    jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
      appStateListener = listener;
      return { remove: jest.fn() };
    });

    let clock = new Date(2027, 0, 31, 10, 0, 0, 0);
    const reminder = memoryCheckInReminder({
      initialEnabled: true,
      initialId: "old-id",
      now: () => clock,
    });
    const h = household([{ name: "Current account", type: "Current", balance: 1000 }]);
    h.profile.checkInDay = 31;
    const api = fakeApi(routes(h));
    const app = fakeApp({ status: "signedIn" }, { checkInReminder: reminder });

    await render(
      <SessionProvider app={app.app}>
        <ApiProvider client={api.client} queryClient={testQueryClient()}>
          <Bridge />
        </ApiProvider>
      </SessionProvider>,
    );
    await settle();
    await settle();

    const first = () =>
      reminder.fakeNotifications.pending.get(`${CHECK_IN_REMINDER_IDENTIFIER}-1`)?.trigger;
    expect(reminder.fakeNotifications.permissionRequests).toBe(0);
    expect(reminder.fakeNotifications.cancelled).toContain("old-id");
    expect(
      await reminder.store.getItemAsync(CHECK_IN_REMINDER_ID_KEY, {
        keychainAccessible: 1,
      }),
    ).toBeNull();
    expect(reminder.fakeNotifications.scheduled).toHaveLength(12);
    expect(first()).toEqual({
      type: "date",
      date: new Date(2027, 1, 28, 9, 0, 0, 0),
    });

    clock = new Date(2027, 1, 28, 10, 0, 0, 0);
    await act(async () => {
      appStateListener?.("active");
    });
    await settle();

    expect(reminder.fakeNotifications.scheduled).toHaveLength(24);
    expect(reminder.fakeNotifications.pending.size).toBe(12);
    expect(first()).toEqual({
      type: "date",
      date: new Date(2027, 2, 31, 9, 0, 0, 0),
    });
  });

  it("does not reschedule when the cached check-in day changes (Settings does that after its save)", async () => {
    const reminder = memoryCheckInReminder({ initialEnabled: true });
    const syncOnOpen = jest.spyOn(reminder, "syncOnOpen");
    const h = household([{ name: "Current account", type: "Current", balance: 1000 }]);
    h.profile.checkInDay = 10;
    const api = fakeApi(routes(h));
    const app = fakeApp({ status: "signedIn" }, { checkInReminder: reminder });
    const queryClient = testQueryClient();

    await render(
      <SessionProvider app={app.app}>
        <ApiProvider client={api.client} queryClient={queryClient}>
          <Bridge />
        </ApiProvider>
      </SessionProvider>,
    );
    await settle();
    await settle();
    expect(syncOnOpen).toHaveBeenCalledTimes(1);
    expect(reminder.fakeNotifications.scheduled).toHaveLength(1);

    await act(async () => {
      queryClient.setQueryData<AppProfile>(queryKeys.userProfile(), (old) =>
        old ? { ...old, checkInDay: 20 } : old,
      );
    });
    await settle();
    expect(syncOnOpen).toHaveBeenCalledTimes(1);
    expect(reminder.fakeNotifications.scheduled).toHaveLength(1);
  });

  it("cancels the reminders while the check-in is closed, and schedules them again once it opens", async () => {
    const reminder = memoryCheckInReminder({ initialEnabled: true });
    const h = household([{ name: "Current account", type: "Current", balance: 1000 }]);
    h.profile.checkInDay = 10;
    const api = fakeApi({
      ...routes(h),
      "GET /features": () => ({ features: ["accountsList", "checkIn"] }),
    });
    const app = fakeApp({ status: "signedIn" }, { checkInReminder: reminder });
    const queryClient = testQueryClient();
    await render(
      <SessionProvider app={app.app}>
        <ApiProvider client={api.client} queryClient={queryClient}>
          <Bridge />
        </ApiProvider>
      </SessionProvider>,
    );
    await settle();
    await settle();
    expect(reminder.fakeNotifications.pending.size).toBe(1);

    await act(async () => {
      queryClient.setQueryData(queryKeys.features(), { features: ["accountsList"] });
    });
    await settle();
    expect(reminder.fakeNotifications.pending.size).toBe(0);
    expect(reminder.getState().enabled).toBe(true);

    await act(async () => {
      queryClient.setQueryData(queryKeys.features(), { features: ["accountsList", "checkIn"] });
    });
    await settle();
    expect(reminder.fakeNotifications.pending.size).toBe(1);
  });

  it("navigates to /check-in on both live and cold-start notification taps", async () => {
    const reminder = memoryCheckInReminder();
    reminder.fakeNotifications.setLastTap("/check-in");
    const h = household([{ name: "Current account", type: "Current", balance: 1000 }]);
    const api = fakeApi(routes(h));
    const app = fakeApp({ status: "signedIn" }, { checkInReminder: reminder });

    await render(
      <SessionProvider app={app.app}>
        <ApiProvider client={api.client} queryClient={testQueryClient()}>
          <Bridge />
        </ApiProvider>
      </SessionProvider>,
    );
    await settle();

    expect(mockPush).toHaveBeenCalledWith("/check-in");
    mockPush.mockClear();

    await act(async () => {
      reminder.fakeNotifications.emitTap("/other");
      reminder.fakeNotifications.emitTap("/check-in");
    });
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/check-in");
  });

  it("never pushes /check-in twice for one tap, across a cold start and a remount", async () => {
    const reminder = memoryCheckInReminder();
    const h = household([{ name: "Current account", type: "Current", balance: 1000 }]);
    const api = fakeApi(routes(h));
    const app = fakeApp({ status: "signedIn" }, { checkInReminder: reminder });
    const tree = () => (
      <SessionProvider app={app.app}>
        <ApiProvider client={api.client} queryClient={testQueryClient()}>
          <Bridge />
        </ApiProvider>
      </SessionProvider>
    );

    // Cold start: the phone reports the opening tap as the last response and live.
    reminder.fakeNotifications.setLastTap("/check-in", "cold-tap");
    const first = await render(tree());
    await act(async () => {
      reminder.fakeNotifications.emitTap("/check-in", "cold-tap");
    });
    await settle();
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(reminder.fakeNotifications.lastTap).toBeNull();

    // Unmounted and mounted again (app lock unlock, or sign-out then sign-in) while the phone still
    // offers the same response: nothing is replayed.
    await first.unmount();
    reminder.fakeNotifications.setLastTap("/check-in", "cold-tap");
    await render(tree());
    await settle();
    expect(mockPush).toHaveBeenCalledTimes(1);
  });
});
