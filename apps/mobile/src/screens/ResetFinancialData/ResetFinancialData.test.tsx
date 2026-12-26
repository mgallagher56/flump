import { typePhraseLabel, WEB_RESET } from "@flump/copy/accountData";
import { BUSINESS_HAS_PEOPLE, BUSINESS_HAS_PEOPLE_LINK } from "@flump/copy/businessPeople";
import { useQuery } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Alert, Dimensions } from "react-native";
import { Text } from "../../components/Text/Text";
import { CountryContext } from "../../country/ukRules";
import { ApiProvider } from "../../data/ApiProvider";
import { testQueryClient } from "../../data/fakeApi";
import type { OfflineCache } from "../../data/offlineCache";
import { queryKeys } from "../../data/queryKeys";
import { memoryCheckInReminder } from "../../device/checkInReminder";
import { memoryDateReminders } from "../../device/dateReminders";
import {
  CHECK_IN_REMINDER_ID_KEY,
  CHECK_IN_REMINDER_KEY,
  DATE_REMINDERS_KEY,
} from "../../device/storageKeys";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { fakeWidgetFigures } from "../../testing/fakeWidgetFigures";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ResetFinancialData } from "./ResetFinancialData";

const field = () => screen.getByLabelText(typePhraseLabel("RESET"));
const confirmButton = () => screen.getByRole("button", { name: WEB_RESET.confirm });

async function open(app = fakeApp(), offline = false) {
  const onReset = jest.fn();
  const onOpenBusiness = jest.fn();
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.accounts(), [{ id: "a" }]);
  await renderWithSession(
    <ApiProvider client={null} queryClient={queryClient}>
      <ResetFinancialData offline={offline} onReset={onReset} onOpenBusiness={onOpenBusiness} />
    </ApiProvider>,
    app,
  );
  return { app, onReset, onOpenBusiness, queryClient };
}

/** An open screen's read of the accounts, as Home's: it shows what the cache holds. */
function AccountsObserver({ read }: { read: () => Promise<Array<{ id: string }>> }) {
  const accounts = useQuery({ queryKey: queryKeys.accounts(), queryFn: read });
  return (
    <Text testID="observer">{(accounts.data ?? []).map((a) => a.id).join(",") || "none"}</Text>
  );
}

/** An offline copy that records when it is wiped, against the order of everything else. */
function recordingCache(order: Array<string>): OfflineCache {
  return {
    restore: jest.fn(async () => null),
    watch: jest.fn(() => () => undefined),
    isFresh: jest.fn(() => true),
    wipe: jest.fn(async () => {
      order.push("wipe");
    }),
  };
}

/** Presses a button of the platform alert the last Alert.alert call opened. */
async function pressAlert(alert: jest.SpyInstance, label: string) {
  const buttons: Array<{ text: string; onPress?: () => void | Promise<void> }> =
    alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => {
    await buttons.find((b) => b.text === label)?.onPress?.();
  });
}

describe("ResetFinancialData", () => {
  let alert: jest.SpyInstance;
  beforeEach(() => {
    alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  it("names no tax year outside the UK", async () => {
    await renderWithSession(
      <CountryContext.Provider value="IE">
        <ApiProvider client={null} queryClient={testQueryClient()}>
          <ResetFinancialData offline={false} onReset={jest.fn()} />
        </ApiProvider>
      </CountryContext.Provider>,
      fakeApp(),
    );
    expect(screen.getByText("All income and cost records")).toBeOnTheScreen();
    expect(screen.queryByText(/tax/i)).toBeNull();
  });

  it("lists what goes in web's words and sends nothing until the phrase is typed", async () => {
    const { app } = await open();
    for (const line of [
      WEB_RESET.confirmTitle,
      WEB_RESET.listIntro,
      ...WEB_RESET.list(true),
      WEB_RESET.final,
    ]) {
      expect(screen.getAllByText(line).length).toBeGreaterThan(0);
    }
    expect(confirmButton()).toBeDisabled();
    await fireEvent.press(confirmButton());
    expect(alert).not.toHaveBeenCalled();
    expect(app.accountData.resetFinancialData).not.toHaveBeenCalled();
  });

  it("asks once more in web's words; Cancel sends nothing", async () => {
    const { app } = await open();
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    expect(alert).toHaveBeenCalledWith(
      WEB_RESET.confirmTitle,
      WEB_RESET.final,
      expect.any(Array),
      expect.anything(),
    );
    await pressAlert(alert, "Cancel");
    expect(app.accountData.resetFinancialData).not.toHaveBeenCalled();
  });

  it("confirmed: the endpoint once, the cached rows gone, the reset profile kept, and back to setup", async () => {
    const { app, onReset, queryClient } = await open();
    queryClient.setQueryData(queryKeys.savedPlans(), []);
    queryClient.setQueryData(queryKeys.workLogs(), []);
    queryClient.setQueryData(queryKeys.business(), {});
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    await pressAlert(alert, WEB_RESET.confirm);
    expect(app.accountData.resetFinancialData).toHaveBeenCalledTimes(1);
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(queryKeys.accounts())).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.savedPlans())).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.workLogs())).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.business())).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.userProfile())).toEqual({
      onboardingCompleted: false,
    });
    // Read out once on iOS, by the success line's InlineAlert.
    expect(
      jest
        .mocked(AccessibilityInfo.announceForAccessibility)
        .mock.calls.filter(([words]) => words === WEB_RESET.success),
    ).toHaveLength(1);
    // Done: nothing more to press on this page.
    expect(screen.getByRole("button", { name: WEB_RESET.pending })).toBeDisabled();
  });

  it("confirmed reset cancels the check-in reminder and clears its device keys", async () => {
    const reminder = memoryCheckInReminder();
    await reminder.enable(18);
    expect(
      await reminder.store.getItemAsync(CHECK_IN_REMINDER_KEY, { keychainAccessible: 1 }),
    ).toBe("on");
    const app = fakeApp(undefined, { checkInReminder: reminder });
    await open(app);
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    await pressAlert(alert, WEB_RESET.confirm);
    expect(reminder.fakeNotifications.scheduled).toHaveLength(1);
    expect(reminder.fakeNotifications.pending.size).toBe(0);
    expect(reminder.getState().enabled).toBe(false);
    expect(
      await reminder.store.getItemAsync(CHECK_IN_REMINDER_KEY, { keychainAccessible: 1 }),
    ).toBeNull();
    expect(
      await reminder.store.getItemAsync(CHECK_IN_REMINDER_ID_KEY, { keychainAccessible: 1 }),
    ).toBeNull();
  });

  it("confirmed reset cancels the date reminders and forgets the choices", async () => {
    const reminders = memoryDateReminders({ now: () => new Date(2026, 11, 22, 12) });
    await reminders.turnOn("fixedRate", "1m");
    await reminders.sync([{ kind: "fixedRate", date: "2027-03-31" }]);
    expect(reminders.fakeNotifications.pending.size).toBe(1);
    await open(fakeApp(undefined, { dateReminders: reminders }));
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    await pressAlert(alert, WEB_RESET.confirm);
    expect(reminders.fakeNotifications.pending.size).toBe(0);
    expect(reminders.getState().choices).toEqual({});
    expect(
      await reminders.store.getItemAsync(DATE_REMINDERS_KEY, { keychainAccessible: 1 }),
    ).toBeNull();
  });

  it("confirmed reset takes the figures off the home screen widgets", async () => {
    const { figures, shown } = await fakeWidgetFigures({ figures: true });
    await open(fakeApp(undefined, { widgetFigures: figures }));
    expect(shown.get("oneFigure")?.value).not.toBe("Off");
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    await pressAlert(alert, WEB_RESET.confirm);
    expect(shown.get("oneFigure")?.value).toBe("Off");
    expect(figures.getState().choices.figures).toBe(false);
  });

  it("an open screen drops the old rows and reads again before the offline copy is wiped", async () => {
    const order: Array<string> = [];
    const app = fakeApp(undefined, { offlineCache: recordingCache(order) });
    const queryClient = testQueryClient();
    let answer = [{ id: "old" }];
    const read = jest.fn(async () => {
      order.push("read");
      return answer;
    });
    await renderWithSession(
      <ApiProvider client={null} queryClient={queryClient}>
        <AccountsObserver read={read} />
        <ResetFinancialData offline={false} onReset={() => {}} />
      </ApiProvider>,
      app,
    );
    expect(await screen.findByText("old")).toBeOnTheScreen();
    const cancel = jest.spyOn(queryClient, "cancelQueries");
    const reset = jest.spyOn(queryClient, "resetQueries");
    order.length = 0;
    answer = [];
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    await pressAlert(alert, WEB_RESET.confirm);
    // The open screen read again and holds nothing old.
    expect(await screen.findByText("none")).toBeOnTheScreen();
    expect(cancel).toHaveBeenCalledWith({ queryKey: queryKeys.accounts() });
    expect(reset).toHaveBeenCalledWith({ queryKey: queryKeys.accounts() });
    // Cancelled before the reset, and the read again started before the wipe.
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(reset.mock.invocationCallOrder[0] ?? 0);
    expect(order.indexOf("read")).toBeLessThan(order.indexOf("wipe"));
  });

  it("no answer in time: everything is read again, and nothing is wiped on a guess", async () => {
    const order: Array<string> = [];
    const app = fakeApp(undefined, { offlineCache: recordingCache(order) });
    app.accountData.resetFinancialData.mockResolvedValueOnce({ status: "noAnswer" });
    const { onReset, queryClient } = await open(app);
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    await pressAlert(alert, WEB_RESET.confirm);
    expect(queryClient.getQueryState(queryKeys.accounts())?.isInvalidated).toBe(true);
    expect(order).toEqual([]);
    expect(onReset).not.toHaveBeenCalled();
  });

  it("a confirm pressed twice at once deletes once", async () => {
    const { app } = await open();
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    const buttons: Array<{ text: string; onPress?: () => void | Promise<void> }> =
      alert.mock.calls.at(-1)?.[2] ?? [];
    const confirm = buttons.find((b) => b.text === WEB_RESET.confirm)?.onPress;
    await act(async () => {
      await Promise.all([confirm?.(), confirm?.()]);
    });
    expect(app.accountData.resetFinancialData).toHaveBeenCalledTimes(1);
  });

  it("a recent sign-in needed: web's message and Sign in again; nothing deleted", async () => {
    const app = fakeApp();
    app.accountData.resetFinancialData.mockResolvedValueOnce({ status: "recentLoginRequired" });
    const { onReset } = await open(app);
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    await pressAlert(alert, WEB_RESET.confirm);
    expect(screen.getByText(WEB_RESET.recentLogin)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: WEB_RESET.signInAgain })).toBeOnTheScreen();
    expect(onReset).not.toHaveBeenCalled();
  });

  it("others use the business: says what to do first, and nothing changed", async () => {
    const app = fakeApp();
    app.accountData.resetFinancialData.mockResolvedValueOnce({ status: "businessHasPeople" });
    const { onReset, onOpenBusiness } = await open(app);
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    await pressAlert(alert, WEB_RESET.confirm);
    expect(screen.getByText(BUSINESS_HAS_PEOPLE)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: BUSINESS_HAS_PEOPLE_LINK }));
    expect(onOpenBusiness).toHaveBeenCalledTimes(1);
    expect(onReset).not.toHaveBeenCalled();
  });

  it("any other failure: web's words, and nothing changed", async () => {
    const app = fakeApp();
    app.accountData.resetFinancialData.mockResolvedValueOnce({ status: "failed" });
    const { onReset } = await open(app);
    await fireEvent.changeText(field(), "RESET");
    await fireEvent.press(confirmButton());
    await pressAlert(alert, WEB_RESET.confirm);
    expect(screen.getByText(WEB_RESET.failed)).toBeOnTheScreen();
    expect(onReset).not.toHaveBeenCalled();
  });

  it("offline: says why and offers nothing to press", async () => {
    await open(fakeApp(), true);
    await fireEvent.changeText(field(), "RESET");
    expect(confirmButton()).toBeDisabled();
  });

  it.each([false, true])("offline %s holds at 200%% text", async (offline) => {
    await expectHoldsAtDoubleText(
      <ApiProvider client={null} queryClient={testQueryClient()}>
        <ResetFinancialData offline={offline} onReset={() => {}} />
      </ApiProvider>,
    );
  });

  it.each([false, true])(
    "offline %s holds at 200%% text on a 320 point wide phone",
    async (offline) => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
      await expectHoldsAtDoubleText(
        <ApiProvider client={null} queryClient={testQueryClient()}>
          <ResetFinancialData offline={offline} onReset={() => {}} />
        </ApiProvider>,
      );
    },
  );
});
