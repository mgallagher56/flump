import {
  CHECK_IN_REMINDER_CONSENT,
  NEWS_EMAIL_CONSENT,
  UpdateCheckInRemindersRequest,
  UpdateNewsEmailsRequest,
} from "@flump/api-contract";
import { VIEW_CHOICE } from "@flump/copy/clearView";
import {
  CHECK_IN_REMINDER,
  NEWS_EMAILS,
  PHONE_TABS,
  QUICK_ACTIONS,
  SAVE,
} from "@flump/copy/settings";
import { appColours } from "@flump/tokens/app-colours";
import { durations, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, Linking, ScrollView, StyleSheet } from "react-native";
import { TOAST_MS } from "../../components/Toast/Toast";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { ACME } from "../../data/businessTestData";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import type { AppProfile } from "../../data/profile";
import { CHECK_IN_REMINDER_IDENTIFIER, memoryCheckInReminder } from "../../device/checkInReminder";
import { memoryDateReminders } from "../../device/dateReminders";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { asElement, stringProp } from "../../testing/hostTree";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { Home } from "../Home/Home";
import { SettingsPreferences } from "./SettingsPreferences";
import type { SettingsPreferencesProps } from "./SettingsPreferences";

/** A home owner: the property choice changes the figure, the student loan one does not. */
const OWNER = [
  { name: "Home", type: "Property", balance: 310_000, oct: 309_500 },
  { name: "Mortgage", type: "Mortgage", balance: -186_000, oct: -186_550 },
  { name: "Current account", type: "Current", balance: 3400, oct: 3360 },
] as const;

const props = (over: Partial<SettingsPreferencesProps> = {}): SettingsPreferencesProps => ({
  offline: false,
  onRetry: jest.fn(),
  onSignOut: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  onOpenPlus: jest.fn(),
  ...over,
});

async function preferencesPage(
  api: ReturnType<typeof fakeApi>,
  over: Partial<SettingsPreferencesProps> = {},
) {
  const { ui, queryClient } = withApi(<SettingsPreferences {...props(over)} />, api.client);
  await render(ui);
  return { queryClient };
}

const patchProfile = (profile: AppProfile, body: unknown, extra: Partial<AppProfile> = {}) =>
  Object.assign({}, profile, body, extra);

const emailSwitch = () => screen.queryByRole("switch", { name: CHECK_IN_REMINDER_CONSENT.label });
const pressEmailSwitch = (user: ReturnType<typeof userEvent.setup>) =>
  user.press(screen.getByRole("switch", { name: CHECK_IN_REMINDER_CONSENT.label }));

const newsSwitch = () => screen.queryByRole("switch", { name: NEWS_EMAIL_CONSENT.label });

const businessSwitch = () => screen.getByTestId("settings-date-reminder-business");

const pensionSwitch = () =>
  screen.getByRole("switch", { name: "Count your pensions in what you own" });

/** Lets every read answer and the screen hear of it, inside act. */
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
/** The flags read answers after the profile's: lets both arrive. */
const arrive = () => act(async () => jest.advanceTimersByTimeAsync(1000));
const patches = (api: ReturnType<typeof fakeApi>) => api.calls.filter((c) => c.method === "PATCH");
const gets = (api: ReturnType<typeof fakeApi>) => api.calls.filter((c) => c.method === "GET");

beforeAll(async () => {
  await preferencesPage(fakeApi(routes(household(OWNER))));
  await screen.unmount();
}, 30_000);

const propertySwitch = () =>
  screen.getByRole("switch", { name: "Count property you own minus its mortgage" });

const reminderSwitch = () => screen.getByRole("switch", { name: CHECK_IN_REMINDER.label });
const clearViewOption = () => screen.getByTestId("settings-view-choice-clear");
/** The check-in day's one row, which opens the days in a sheet. */
const checkInDayRow = () => screen.getByTestId("settings-check-in-day");
/** The days, once the row has opened its sheet. */
const dayRadios = () =>
  within(screen.getByTestId("settings-check-in-day-option")).getAllByRole("radio");
/** Opens the check-in day's sheet and chooses `day` ("12th"). */
async function chooseDay(user: ReturnType<typeof userEvent.setup>, day: string) {
  await user.press(checkInDayRow());
  await user.press(screen.getByRole("radio", { name: day }));
}
/** The second tab's field: its picker, and the switched-off note when it holds such a page. */
const taxSlot = () => within(screen.getByTestId("settings-phone-tab-field-2"));

const ownColourSave = () => screen.getByRole("button", { name: "Use this colour" });

describe("SettingsPreferences", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("shows the view, colour, Phone tabs, Quick actions, net worth choices and check-in day in order", async () => {
    await preferencesPage(fakeApi(routes(household(OWNER))));
    await arrive();
    expect(screen.getAllByRole("header").map((h) => stringProp(h, "children"))).toEqual([
      VIEW_CHOICE.title,
      "Colour",
      "Phone tabs",
      "Quick actions",
      "What counts in your net worth",
      "Monthly check-in",
    ]);
    expect(
      screen.getByText(
        "Other debts, including loans secured on your home, always count. Changes are saved straight away.",
      ),
    ).toBeOnTheScreen();
  });

  it("saves Clear view as soon as it is chosen", async () => {
    const saved = household(OWNER);
    const api = fakeApi(
      routes(saved, {
        "PATCH /user-profile": (body) => patchProfile(saved.profile, body),
      }),
    );
    await preferencesPage(api);
    await arrive();
    expect(clearViewOption()).not.toBeChecked();
    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(clearViewOption());
    await settle();
    expect(patches(api).map((c) => c.body)).toEqual([{ clearView: true }]);
    expect(clearViewOption()).toBeChecked();
  });

  it("saves a colour as soon as it is picked, for somebody on Flump Plus", async () => {
    const saved = household(OWNER);
    const profile = { ...saved.profile, plusLook: true, appColour: "rose" };
    const api = fakeApi(
      routes(
        { ...saved, profile },
        { "PATCH /user-profile": (body) => patchProfile(profile, body) },
      ),
    );
    await preferencesPage(api);
    await arrive();
    expect(screen.getByRole("radio", { name: "Rose" })).toBeChecked();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByRole("radio", { name: "Sky" }));
    await settle();
    await user.press(screen.getByRole("radio", { name: "Mint" }));
    await settle();
    expect(patches(api).map((c) => c.body)).toEqual([{ appColour: "sky" }, { appColour: null }]);
    expect(screen.getByRole("radio", { name: "Mint" })).toBeChecked();
  });

  it("saves a colour of the person's own, and keeps the wheel open when that fails", async () => {
    const saved = household(OWNER);
    const profile = { ...saved.profile, plusLook: true, appColour: "sky" };
    let up = false;
    const api = fakeApi(
      routes(
        { ...saved, profile },
        {
          "PATCH /user-profile": (body) => (up ? patchProfile(profile, body) : fail("unavailable")),
        },
      ),
    );
    await preferencesPage(api);
    await arrive();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByRole("radio", { name: "Your own" }));
    await user.press(ownColourSave());
    await settle();
    expect(screen.getByTestId("settings-colour")).toHaveTextContent(/could not/);
    expect(ownColourSave()).toBeEnabled();
    up = true;
    await user.press(ownColourSave());
    await settle();
    expect(patches(api).at(-1)?.body).toEqual({ appColour: appColours.sky.swatch[1] });
    expect(ownColourSave()).toBeDisabled();
  });

  it("shows mint once Plus has ended, whatever is saved, and opens the plan", async () => {
    const saved = household(OWNER);
    const profile = { ...saved.profile, plusLook: false, appColour: "rose" };
    const onOpenPlus = jest.fn();
    await preferencesPage(fakeApi(routes({ ...saved, profile })), { onOpenPlus });
    await arrive();
    expect(screen.getByRole("radio", { name: "Mint" })).toBeChecked();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("link", { name: "See Flump Plus" }));
    expect(onOpenPlus).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Plus", ["checkIn", "appColours"]],
    ["the colours", ["checkIn", "plus"]],
  ])("leaves the colours out until %s is known to be open", async (_what, features) => {
    await preferencesPage(
      fakeApi(routes(household(OWNER), { "GET /features": () => ({ features }) })),
    );
    await arrive();
    expect(screen.getByTestId("settings-phone-tabs")).toBeOnTheScreen();
    expect(screen.queryByTestId("settings-colour")).toBeNull();
  });

  it("offline shows the colour and saves none", async () => {
    const saved = household(OWNER);
    const profile = { ...saved.profile, plusLook: true, appColour: "rose" };
    const api = fakeApi(routes({ ...saved, profile }));
    const { queryClient } = await preferencesPage(api);
    await arrive();
    await screen.rerender(
      withApi(<SettingsPreferences {...props({ offline: true })} />, api.client, queryClient).ui,
    );
    await settle();
    expect(screen.getByRole("radio", { name: "Rose" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Sky" })).toBeDisabled();
  });

  it("leaves the view out until its area is known to be open", async () => {
    await preferencesPage(
      fakeApi(routes(household(OWNER), { "GET /features": () => ({ features: ["checkIn"] }) })),
    );
    await arrive();
    expect(screen.getByTestId("settings-phone-tabs")).toBeOnTheScreen();
    expect(screen.queryByTestId("settings-view")).toBeNull();
  });

  it("opened from Home's link, it scrolls to the net worth choices once", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    scrollTo.mockClear();
    await preferencesPage(fakeApi(routes(household(OWNER))), { focus: "netWorth" });
    await settle();
    const group = screen.getByTestId("settings-net-worth");
    await fireEvent(group, "layout", {
      nativeEvent: { layout: { x: 0, y: 640, width: 1, height: 1 } },
    });
    await fireEvent(group, "layout", {
      nativeEvent: { layout: { x: 0, y: 700, width: 1, height: 1 } },
    });
    expect(scrollTo.mock.calls).toEqual([[{ y: 640, animated: false }]]);
  });

  it("opened from Settings, it does not scroll", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    scrollTo.mockClear();
    await preferencesPage(fakeApi(routes(household(OWNER))));
    await settle();
    await fireEvent(screen.getByTestId("settings-net-worth"), "layout", {
      nativeEvent: { layout: { x: 0, y: 640, width: 1, height: 1 } },
    });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("only offers the net worth switches that change the person's accounts; hides the group when neither does", async () => {
    await preferencesPage(fakeApi(routes(household(OWNER))));
    await settle();
    expect(
      screen.getByRole("switch", { name: "Count property you own minus its mortgage" }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("switch", { name: "Count your student loan as a debt" })).toBeNull();

    await preferencesPage(
      fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 500 }]))),
    );
    await settle();
    expect(screen.queryByTestId("settings-net-worth")).toBeNull();
    expect(screen.getByTestId("settings-check-in")).toBeOnTheScreen();
  });

  it("when the accounts cannot be read, both net worth switches stay offered (never hidden as no)", async () => {
    const h = household(OWNER);
    await preferencesPage(fakeApi(routes(h, { "GET /accounts": () => fail("unavailable", 503) })));
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(
      screen.getByRole("switch", { name: "Count property you own minus its mortgage" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("switch", { name: "Count your student loan as a debt" }),
    ).toBeOnTheScreen();
  });

  it("turning off Count property you own sends PATCH with If-Match and updates Home with no second read", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) =>
          patchProfile(h.profile, body, { updatedAt: "2026-11-20T12:05:00.000Z" }),
      }),
    );
    const { ui } = withApi(
      <>
        <Home
          onSignOut={jest.fn()}
          onOpenCheckIn={jest.fn()}
          onOpenImports={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenConnectAi={jest.fn()}
          onOpenPlan={jest.fn()}
          onAddAccount={jest.fn()}
          onAddEstimate={jest.fn()}
          onAddBudget={jest.fn()}
          onOpenCard={jest.fn()}
          onOpenExtraCard={jest.fn()}
          onOpenSetupStep={jest.fn()}
          onFinishSetup={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />
        <SettingsPreferences {...props()} />
      </>,
      api.client,
    );
    await render(ui);
    await settle();
    expect(within(screen.getByTestId("home-hero")).getByText("£127,400")).toBeOnTheScreen();
    const readsBefore = gets(api).length;

    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("switch", { name: "Count property you own minus its mortgage" }));
    await settle();

    expect(patches(api)).toEqual([
      {
        method: "PATCH",
        path: "/user-profile",
        body: { netWorthCountsProperty: false },
        ifMatch: `"${NOW().toISOString()}"`,
      },
    ]);
    expect(within(screen.getByTestId("home-hero")).getByText("£3,400")).toBeOnTheScreen();
    expect(gets(api)).toHaveLength(readsBefore);
    expect(screen.getByTestId("settings-saved")).toHaveTextContent("Saved");
    expect(
      screen.getByRole("switch", { name: "Count property you own minus its mortgage" }).props
        .accessibilityState.checked,
    ).toBe(false);
  });

  it("pensions are left out by default; turning the pension switch on counts them on Home", async () => {
    const h = household([
      { name: "Current account", type: "Current", balance: 3400, oct: 3360 },
      { name: "Workplace pension", type: "Pension", balance: 40_000, oct: 39_500 },
    ]);
    // What a backend with the pension choice sends for someone who has not turned it on.
    h.profile.netWorthCountsPension = false;
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) =>
          patchProfile(h.profile, body, { updatedAt: "2026-11-20T12:05:00.000Z" }),
      }),
    );
    const { ui } = withApi(
      <>
        <Home
          onSignOut={jest.fn()}
          onOpenCheckIn={jest.fn()}
          onOpenImports={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenConnectAi={jest.fn()}
          onOpenPlan={jest.fn()}
          onAddAccount={jest.fn()}
          onAddEstimate={jest.fn()}
          onAddBudget={jest.fn()}
          onOpenCard={jest.fn()}
          onOpenExtraCard={jest.fn()}
          onOpenSetupStep={jest.fn()}
          onFinishSetup={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />
        <SettingsPreferences {...props()} />
      </>,
      api.client,
    );
    await render(ui);
    await settle();
    // 3,400 in the current account; the 40,000 pension is left out.
    expect(within(screen.getByTestId("home-hero")).getByText("£3,400")).toBeOnTheScreen();
    expect(pensionSwitch().props.accessibilityState.checked).toBe(false);

    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(pensionSwitch());
    await settle();

    expect(patches(api).map((p) => p.body)).toEqual([{ netWorthCountsPension: true }]);
    // 3,400 + 40,000.
    expect(within(screen.getByTestId("home-hero")).getByText("£43,400")).toBeOnTheScreen();
    expect(pensionSwitch().props.accessibilityState.checked).toBe(true);
  });

  it("while saving net worth choices, switches keep enabled colours and show the spinner only after 200 ms", async () => {
    const h = household([
      ...OWNER,
      { name: "Student loan", type: "Student Loan", balance: -12_000 },
    ]);
    h.profile.netWorthCountsStudentLoan = true;
    let resolvePatch: ((value: unknown) => void) | undefined;
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": () =>
          new Promise((resolve) => {
            resolvePatch = resolve;
          }),
      }),
    );
    await preferencesPage(api);
    await settle();

    const propertyName = "Count property you own minus its mortgage";
    const loanName = "Count your student loan as a debt";
    const loanSwitch = () => screen.getByRole("switch", { name: loanName });
    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(propertySwitch());

    expect(propertySwitch()).toBeBusy();
    expect(loanSwitch()).toBeBusy();
    expect(
      StyleSheet.flatten(within(propertySwitch()).getByText(propertyName).props.style).color,
    ).toBe(light.colors["text.primary"]);
    expect(StyleSheet.flatten(within(loanSwitch()).getByText(loanName).props.style).color).toBe(
      light.colors["text.primary"],
    );
    expect(
      StyleSheet.flatten(
        within(propertySwitch()).getByTestId("switch-track", { includeHiddenElements: true }).props
          .style,
      ),
    ).toMatchObject({
      backgroundColor: light.colors["surface.sunken"],
      borderColor: light.colors["border.input"],
    });
    expect(
      StyleSheet.flatten(
        within(loanSwitch()).getByTestId("switch-track", { includeHiddenElements: true }).props
          .style,
      ).backgroundColor,
    ).toBe(light.colors["primary.solid"]);
    expect(
      within(propertySwitch()).queryByTestId("switch-busy", { includeHiddenElements: true }),
    ).toBeNull();
    expect(
      within(loanSwitch()).queryByTestId("switch-busy", { includeHiddenElements: true }),
    ).toBeNull();

    await act(async () => jest.advanceTimersByTimeAsync(durations.pendingDelay));
    expect(
      within(propertySwitch()).queryByTestId("switch-busy", { includeHiddenElements: true }),
    ).not.toBeNull();
    expect(
      within(loanSwitch()).queryByTestId("switch-busy", { includeHiddenElements: true }),
    ).not.toBeNull();

    resolvePatch?.({
      ...h.profile,
      netWorthCountsProperty: false,
      updatedAt: "2026-11-20T12:05:00.000Z",
    });
    await settle();
    await act(async () => jest.advanceTimersByTimeAsync(durations.pendingMinimum));
    expect(
      within(propertySwitch()).queryByTestId("switch-busy", { includeHiddenElements: true }),
    ).toBeNull();
    expect(
      within(loanSwitch()).queryByTestId("switch-busy", { includeHiddenElements: true }),
    ).toBeNull();
  });

  it("a fast net worth save (< 200 ms) never shows the busy spinner", async () => {
    const h = household(OWNER);
    let resolvePatch: ((value: unknown) => void) | undefined;
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": () =>
          new Promise((resolve) => {
            resolvePatch = resolve;
          }),
      }),
    );
    await preferencesPage(api);
    await settle();

    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(propertySwitch());
    await act(async () => jest.advanceTimersByTimeAsync(durations.pendingDelay - 10));
    expect(propertySwitch()).toBeBusy();
    expect(
      within(propertySwitch()).queryByTestId("switch-busy", { includeHiddenElements: true }),
    ).toBeNull();

    resolvePatch?.({
      ...h.profile,
      netWorthCountsProperty: false,
      updatedAt: "2026-11-20T12:05:00.000Z",
    });
    await settle();
    expect(propertySwitch()).not.toBeBusy();
    await act(async () => jest.advanceTimersByTimeAsync(20));
    expect(
      within(propertySwitch()).queryByTestId("switch-busy", { includeHiddenElements: true }),
    ).toBeNull();
  });

  it("a failed save puts the switch back, says so in web's words, and changes nothing", async () => {
    const h = household(OWNER);
    const api = fakeApi(routes(h, { "PATCH /user-profile": () => fail("server", 500) }));
    await preferencesPage(api);
    await settle();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("switch", { name: "Count property you own minus its mortgage" }));
    await settle();
    expect(
      screen.getByRole("switch", { name: "Count property you own minus its mortgage" }).props
        .accessibilityState.checked,
    ).toBe(true);
    expect(screen.getByTestId("settings-net-worth-error")).toHaveTextContent(
      "We could not save that change. Nothing has changed. Try again.",
    );
    expect(screen.queryByTestId("settings-saved")).toBeNull();
  });

  it("a save kept on this phone (Flump could not be reached, network up) says kept, never Saved", async () => {
    const h = household(OWNER);
    const api = fakeApi(routes(h, { "PATCH /user-profile": () => fail("unavailable") }));
    const phone = memoryOutboxDevice();
    const queryClient = testQueryClient();
    const { ui } = withApi(
      <OutboxProvider
        device={phone.device}
        api={api.client}
        queryClient={queryClient}
        offline={false}
      >
        <SettingsPreferences {...props()} />
      </OutboxProvider>,
      api.client,
      queryClient,
    );
    await render(ui);
    await settle();
    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(propertySwitch());
    await settle();
    expect(phone.saved()).toHaveLength(1);
    expect(propertySwitch().props.accessibilityState.checked).toBe(false);
    expect(screen.getByTestId("settings-saved")).toHaveTextContent(OFFLINE_EDITS.kept);
    expect(screen.queryByTestId("settings-net-worth-error")).toBeNull();
  });

  it("a 412 says it changed somewhere else, reads the profile again and shows the saved value", async () => {
    const h = household(OWNER);
    let reads = 0;
    const api = fakeApi(
      routes(h, {
        "GET /user-profile": () => {
          reads += 1;
          return { ...h.profile, netWorthCountsProperty: reads === 1 };
        },
        "PATCH /user-profile": () => fail("client", 412, "precondition_failed"),
      }),
    );
    await preferencesPage(api);
    await settle();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("switch", { name: "Count property you own minus its mortgage" }));
    await settle();
    expect(reads).toBe(2);
    expect(screen.getByTestId("settings-net-worth-error")).toHaveTextContent(
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    );
    expect(
      screen.getByRole("switch", { name: "Count property you own minus its mortgage" }).props
        .accessibilityState.checked,
    ).toBe(false);
  });

  it("the check-in day is one row with web's hint, opening the 1st to the 31st in a sheet, and saves the one chosen", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, { "PATCH /user-profile": (body) => patchProfile(h.profile, body) }),
    );
    await preferencesPage(api);
    await settle();
    // Compact: one row naming the chosen day, no list of 31 days pushing the reminder down.
    expect(checkInDayRow().props.accessibilityRole).toBe("button");
    expect(checkInDayRow().props.accessibilityLabel).toBe("Check-in day, 1st");
    expect(screen.queryByTestId("settings-check-in-day-option")).toBeNull();
    expect(
      screen.getByText(
        "In months with fewer days, the check-in falls on the last day of the month.",
      ),
    ).toBeOnTheScreen();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(checkInDayRow());
    const radios = dayRadios();
    expect(radios).toHaveLength(31);
    expect(
      [radios[0], radios[1], radios[2], radios[10], radios[21], radios[30]].map((r) =>
        stringProp(r, "accessibilityLabel"),
      ),
    ).toEqual(["1st", "2nd", "3rd", "11th", "22nd", "31st"]);
    expect(radios[0]?.props.accessibilityState.checked).toBe(true);
    await user.press(screen.getByRole("radio", { name: "12th" }));
    await settle();
    expect(patches(api).map((c) => c.body)).toEqual([{ checkInDay: 12 }]);
    // The sheet closes on the choice and the row names the new day.
    expect(screen.queryByTestId("settings-check-in-day-option")).toBeNull();
    expect(checkInDayRow().props.accessibilityLabel).toBe("Check-in day, 12th");
  });

  it("restored offline: says so and sends no request", async () => {
    const api = fakeApi(routes(household(OWNER)));
    await preferencesPage(api, { offline: true });
    await settle();
    expect(screen.getByText("Try again")).toBeOnTheScreen();
    expect(api.request).not.toHaveBeenCalled();
  });

  it("open when the connection drops: switches and the check-in day are off, nothing is sent", async () => {
    const h = household(OWNER);
    const patch = jest.fn((body: unknown) => patchProfile(h.profile, body));
    const api = fakeApi(routes(h, { "PATCH /user-profile": patch }));
    const { ui, queryClient } = withApi(<SettingsPreferences {...props()} />, api.client);
    const { rerender } = await render(ui);
    await settle();
    const at = (offline: boolean) =>
      withApi(<SettingsPreferences {...props({ offline })} />, api.client, queryClient).ui;
    await act(async () => rerender(at(true)));
    expect(screen.getByTestId("settings-preferences-offline")).toHaveTextContent(
      SAVE_NEEDS_CONNECTION,
    );
    expect(propertySwitch().props.accessibilityState).toMatchObject({ disabled: true });
    // The day's row takes no press: it opens no sheet and sends nothing.
    expect(checkInDayRow().props.accessibilityState).toMatchObject({ disabled: true });
    expect(checkInDayRow().props.accessibilityLabel).toBe("Check-in day, 1st");
    await fireEvent.press(checkInDayRow());
    await settle();
    expect(screen.queryByTestId("settings-check-in-day-option")).toBeNull();
    expect(patch).not.toHaveBeenCalled();
  });

  it("with no profile yet, the way to set up", async () => {
    const h = household(OWNER);
    await preferencesPage(fakeApi(routes(h, { "GET /user-profile": () => undefined })));
    await settle();
    expect(screen.getByTestId("not-set-up-open")).toBeOnTheScreen();
  });

  it("terms changed: the terms screen in the page", async () => {
    const h = household(OWNER);
    await preferencesPage(
      fakeApi(
        routes(h, { "GET /user-profile": () => fail("forbidden", 403, "terms_not_accepted") }),
      ),
    );
    await settle();
    expect(screen.getByTestId("terms-required")).toBeOnTheScreen();
  });

  it("a failed read says so with Try again, which reads again", async () => {
    const h = household(OWNER);
    let down = true;
    const api = fakeApi(
      routes(h, { "GET /user-profile": () => (down ? fail("server", 503) : h.profile) }),
    );
    await preferencesPage(api);
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByTestId("settings-preferences-error")).toBeOnTheScreen();
    down = false;
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByTestId("settings-preferences-retry"));
    await settle();
    expect(screen.getByTestId("settings-check-in")).toBeOnTheScreen();
  });

  it("an answer it cannot read is out of step, never the connection", async () => {
    const h = household(OWNER);
    await preferencesPage(
      fakeApi(routes(h, { "GET /user-profile": () => ({ enabledPages: "tax" }) })),
    );
    await settle();
    expect(screen.getByTestId("settings-preferences-error")).toBeOnTheScreen();
    expect(screen.queryByText(/connection/i)).toBeNull();
  });

  it("loading: nothing for 200 ms, then a placeholder", async () => {
    const h = household(OWNER);
    await preferencesPage(fakeApi(routes(h, { "GET /user-profile": () => new Promise(() => {}) })));
    await act(async () => jest.advanceTimersByTimeAsync(150));
    expect(screen.queryByTestId("settings-preferences-loading")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(100));
    expect(screen.getByTestId("settings-preferences-loading")).toBeOnTheScreen();
  });

  it("an older backend (no updatedAt, no lists) still shows the page and sends no If-Match", async () => {
    const api = fakeApi({
      "GET /accounts": () => [],
      "GET /user-profile": () => ({ onboardingCompleted: true }),
      "PATCH /user-profile": () => ({}),
    });
    await preferencesPage(api);
    await settle();
    await chooseDay(userEvent.setup({ advanceTimers: jest.advanceTimersByTime }), "12th");
    await settle();
    expect(patches(api)).toEqual([
      {
        method: "PATCH",
        path: "/user-profile",
        body: { checkInDay: 12 },
      },
    ]);
  });

  it("saving shows Saved in an absolute overlay outside the scroll view without shifting or scrolling content", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) =>
          patchProfile(h.profile, body, { updatedAt: "2026-11-20T12:05:00.000Z" }),
      }),
    );
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    scrollTo.mockClear();
    await preferencesPage(api);
    await arrive();

    const root = screen.getByTestId("settings-preferences");
    const scrollView = asElement(root.children[0]);
    expect(scrollView?.type).toBe("RCTScrollView");
    const contentChildCountBefore = (asElement(scrollView?.children[0])?.children ?? []).length;
    expect(screen.queryByTestId("settings-preferences-overlay")).toBeNull();

    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("switch", { name: "Count property you own minus its mortgage" }));
    await settle();

    const scrollViewAfter = asElement(screen.getByTestId("settings-preferences").children[0]);
    const contentChildCountAfter = (asElement(scrollViewAfter?.children[0])?.children ?? []).length;
    expect(contentChildCountAfter).toBe(contentChildCountBefore);
    if (scrollViewAfter) {
      expect(within(scrollViewAfter).queryByTestId("settings-saved")).toBeNull();
    }

    const overlay = screen.getByTestId("settings-preferences-overlay");
    expect(StyleSheet.flatten(overlay.props.style)).toMatchObject({ position: "absolute" });
    expect(within(overlay).getByTestId("settings-saved")).toHaveTextContent("Saved");
    expect(scrollTo).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTimeAsync(TOAST_MS));
    expect(screen.queryByTestId("settings-preferences-overlay")).toBeNull();
  });

  it("check-in reminder starts off, asks permission only when switched on, and handles grant or refusal", async () => {
    const h = household(OWNER);
    h.profile.checkInDay = 15;
    const reminder = memoryCheckInReminder({ granted: false });
    await preferencesPage(fakeApi(routes(h)), { reminder });
    await settle();

    expect(reminderSwitch().props.accessibilityState.checked).toBe(false);
    expect(reminder.fakeNotifications.permissionRequests).toBe(0);
    expect(screen.queryByTestId("settings-check-in-reminder-denied")).toBeNull();

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(reminderSwitch());
    await settle();

    expect(reminder.fakeNotifications.permissionRequests).toBe(1);
    expect(reminderSwitch().props.accessibilityState.checked).toBe(false);
    expect(screen.getByTestId("settings-check-in-reminder-denied")).toHaveTextContent(
      CHECK_IN_REMINDER.permissionDenied,
    );
    expect(reminder.fakeNotifications.scheduled).toEqual([]);

    reminder.fakeNotifications.setGranted(true);
    await user.press(reminderSwitch());
    await settle();

    expect(reminderSwitch().props.accessibilityState.checked).toBe(true);
    expect(screen.queryByTestId("settings-check-in-reminder-denied")).toBeNull();
    expect(reminder.fakeNotifications.scheduled).toHaveLength(1);
    expect(reminder.fakeNotifications.scheduled[0]?.request.trigger).toEqual({
      type: "monthly",
      day: 15,
      hour: 9,
      minute: 0,
    });

    await user.press(reminderSwitch());
    await settle();
    expect(reminderSwitch().props.accessibilityState.checked).toBe(false);
    expect(reminder.fakeNotifications.pending.size).toBe(0);
  });

  it("changing the check-in day reschedules only when the reminder is on and the save succeeds", async () => {
    const h = household(OWNER);
    h.profile.checkInDay = 10;
    let failPatch = false;
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) =>
          failPatch ? fail("server", 500) : patchProfile(h.profile, body),
      }),
    );
    const reminder = memoryCheckInReminder({ granted: true });
    await preferencesPage(api, { reminder });
    await settle();

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await chooseDay(user, "12th");
    await settle();
    expect(reminder.fakeNotifications.scheduled).toEqual([]);

    await user.press(screen.getByRole("switch", { name: CHECK_IN_REMINDER.label }));
    await settle();
    expect(reminder.fakeNotifications.scheduled).toHaveLength(1);
    expect(reminder.fakeNotifications.scheduled[0]?.request.trigger).toMatchObject({ day: 12 });

    failPatch = true;
    await chooseDay(user, "20th");
    await settle();
    expect(reminder.fakeNotifications.scheduled).toHaveLength(1);

    failPatch = false;
    await chooseDay(user, "20th");
    await settle();
    expect(reminder.fakeNotifications.scheduled).toHaveLength(2);
    expect(reminder.fakeNotifications.scheduled[1]?.request.trigger).toMatchObject({ day: 20 });
    expect([...reminder.fakeNotifications.pending.keys()]).toEqual([CHECK_IN_REMINDER_IDENTIFIER]);
  });

  it("the notifications-off message offers a button that opens the phone's settings", async () => {
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    const h = household(OWNER);
    const reminder = memoryCheckInReminder({ granted: false });
    await preferencesPage(fakeApi(routes(h)), { reminder });
    await settle();
    expect(screen.queryByRole("button", { name: CHECK_IN_REMINDER.openPhoneSettings })).toBeNull();

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(reminderSwitch());
    await settle();
    await user.press(screen.getByRole("button", { name: CHECK_IN_REMINDER.openPhoneSettings }));
    expect(openSettings).toHaveBeenCalledTimes(1);
    openSettings.mockRestore();
  });

  it("date reminders: a kind turned on starts a month before, can be changed, and turned off", async () => {
    const reminders = memoryDateReminders({ now: NOW });
    const h = household(OWNER);
    h.accounts = h.accounts.map((account) =>
      account.type === "Mortgage" ? { ...account, fixedRateEndDate: "2027-06-30" } : account,
    );
    await preferencesPage(fakeApi(routes(h)), { dateReminders: reminders, now: NOW });
    await arrive();
    const card = within(screen.getByTestId("settings-date-reminders"));
    // No credit card and no Self Assessment section: the mortgage's date is the only one offered.
    expect(card.getAllByRole("switch")).toHaveLength(1);
    expect(reminders.fakeNotifications.permissionRequests).toBe(0);

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTimeAsync });
    const toggle = () => card.getByRole("switch", { name: "When a fixed mortgage rate ends" });
    await user.press(toggle());
    await settle();
    expect(reminders.getState().choices).toEqual({ fixedRate: "1m" });
    expect(card.getByText("Ends 30 June 2027. Reminder on 30 May 2027.")).toBeOnTheScreen();

    await user.press(screen.getByTestId("settings-date-reminder-fixedRate-lead"));
    await user.press(screen.getByRole("radio", { name: "3 months before" }));
    await settle();
    expect(reminders.getState().choices).toEqual({ fixedRate: "3m" });
    expect(card.getByText("Ends 30 June 2027. Reminder on 30 March 2027.")).toBeOnTheScreen();

    await user.press(toggle());
    await settle();
    expect(reminders.getState().choices).toEqual({});
  });

  it("date reminders: a business's dates are offered once it is read, and can be turned off when it cannot be", async () => {
    const reminders = memoryDateReminders({ now: NOW });
    const h = household(OWNER);
    h.profile.enabledPages = [...(h.profile.enabledPages ?? []), "business"];
    const business = { "GET /business": () => ({ ...ACME }) };
    await preferencesPage(fakeApi(routes(h, business)), { dateReminders: reminders, now: NOW });
    await arrive();
    await arrive();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTimeAsync });
    await user.press(businessSwitch());
    await settle();
    expect(reminders.getState().choices).toEqual({ business: "1m" });
    await screen.unmount();

    const down = { "GET /business": () => fail("client", 400) };
    await preferencesPage(fakeApi(routes(h, down)), { dateReminders: reminders, now: NOW });
    await arrive();
    await arrive();
    expect(screen.queryByTestId("settings-date-reminder-business-none")).toBeNull();
    await user.press(businessSwitch());
    await settle();
    expect(reminders.getState().choices).toEqual({});
  });

  it("date reminders: a failed change says so", async () => {
    const reminders = memoryDateReminders({ now: NOW });
    jest
      .spyOn(reminders.fakeNotifications.adapter, "requestPermissionGranted")
      .mockRejectedValueOnce(new Error("native"));
    await preferencesPage(fakeApi(routes(household(OWNER))), { dateReminders: reminders });
    await arrive();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTimeAsync });
    await user.press(screen.getByRole("switch", { name: "When a fixed mortgage rate ends" }));
    await settle();
    expect(screen.getByTestId("settings-date-reminders-error")).toHaveTextContent(SAVE.failed);
    expect(reminders.getState().choices).toEqual({});
  });

  it("date reminders: unread choices show no switches", async () => {
    const reminders = memoryDateReminders({ now: NOW });
    jest.spyOn(reminders.store, "getItemAsync").mockRejectedValue(new Error("locked"));
    await preferencesPage(fakeApi(routes(household(OWNER))), { dateReminders: reminders });
    await arrive();
    expect(screen.getByTestId("settings-phone-tabs")).toBeOnTheScreen();
    expect(screen.queryByTestId("settings-date-reminders")).toBeNull();
  });

  it("date reminders: a refused permission says so and offers the phone's settings", async () => {
    const reminders = memoryDateReminders({ granted: false, now: NOW });
    await preferencesPage(fakeApi(routes(household(OWNER))), { dateReminders: reminders });
    await arrive();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTimeAsync });
    await user.press(screen.getByRole("switch", { name: "When a fixed mortgage rate ends" }));
    await settle();
    expect(screen.getByTestId("settings-date-reminders-denied")).toHaveTextContent(
      CHECK_IN_REMINDER.permissionDenied,
    );
    expect(screen.getByTestId("settings-date-reminders-open-settings")).toBeOnTheScreen();
  });

  it.each([
    ["the area is off", {}, { "GET /features": () => ({ features: ["mortgage", "debt"] }) }],
    ["the areas cannot be read", {}, { "GET /features": () => fail("client", 400) }],
    ["the build cannot send notifications", { available: false }, {}],
  ])("date reminders: nothing shows while %s", async (_name, options, over) => {
    await preferencesPage(fakeApi(routes(household(OWNER), over)), {
      dateReminders: memoryDateReminders(options),
    });
    await arrive();
    expect(screen.getByTestId("settings-preferences")).toBeOnTheScreen();
    expect(screen.queryByTestId("settings-date-reminders")).toBeNull();
  });

  it("a build without the notification modules shows no reminder switch and no notifications-off message", async () => {
    const h = household(OWNER);
    const reminder = memoryCheckInReminder({ available: false });
    await preferencesPage(fakeApi(routes(h)), { reminder });
    await settle();
    expect(screen.getByRole("button", { name: "Check-in day, 1st" })).toBeOnTheScreen();
    expect(screen.queryByRole("switch", { name: CHECK_IN_REMINDER.label })).toBeNull();
    expect(screen.queryByTestId("settings-check-in-reminder-denied")).toBeNull();
  });

  it("Phone tabs saves a new tab straight away with If-Match and swaps duplicates", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) =>
          Object.assign(h.profile, body, { updatedAt: "2026-11-20T12:05:00.000Z" }),
      }),
    );
    await preferencesPage(api);
    await settle();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    // The default tabs are Budget, Pay and Savings (12 Dec 2026).
    await user.press(screen.getByTestId("settings-phone-tab-3"));
    await user.press(screen.getByRole("radio", { name: "Debt" }));
    await settle();
    expect(patches(api)).toEqual([
      {
        method: "PATCH",
        path: "/user-profile",
        body: { phoneTabs: ["budget", "debt", "savings"] },
        ifMatch: `"${NOW().toISOString()}"`,
      },
    ]);
    expect(screen.getByTestId("settings-saved")).toHaveTextContent("Saved");
    expect(screen.getByRole("button", { name: "Third tab, Debt" })).toBeOnTheScreen();

    await user.press(screen.getByTestId("settings-phone-tab-2"));
    await user.press(screen.getByRole("radio", { name: "Savings" }));
    await settle();
    expect(patches(api)[1]?.body).toEqual({ phoneTabs: ["savings", "debt", "budget"] });
    expect(screen.getByRole("button", { name: "Second tab, Savings" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Fourth tab, Budget" })).toBeOnTheScreen();
  });

  it("Phone tabs Use the default tabs sends null and disables the button again", async () => {
    const h = household(OWNER);
    h.profile.phoneTabs = ["debt", "pension", "mortgage"];
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) =>
          Object.assign(h.profile, body, { updatedAt: "2026-11-20T12:05:00.000Z" }),
      }),
    );
    await preferencesPage(api);
    await settle();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByTestId("settings-phone-tabs-default"));
    await settle();

    expect(patches(api)).toEqual([
      {
        method: "PATCH",
        path: "/user-profile",
        body: { phoneTabs: null },
        ifMatch: `"${NOW().toISOString()}"`,
      },
    ]);
    expect(screen.getByRole("button", { name: "Second tab, Budget" })).toBeOnTheScreen();
    expect(
      screen.getByTestId("settings-phone-tabs-default").props.accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it("Phone tabs shows SAVE.conflict on 412 and reloads the profile", async () => {
    const h = household(OWNER);
    let reads = 0;
    const api = fakeApi(
      routes(h, {
        "GET /user-profile": () => {
          reads += 1;
          return {
            ...h.profile,
            phoneTabs: reads === 1 ? null : ["debt", "pension", "mortgage"],
          };
        },
        "PATCH /user-profile": () => fail("client", 412, "precondition_failed"),
      }),
    );
    await preferencesPage(api);
    await settle();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByTestId("settings-phone-tab-2"));
    await user.press(screen.getByRole("radio", { name: "Savings" }));
    await settle();

    expect(reads).toBe(2);
    expect(screen.getByTestId("settings-phone-tabs-error")).toHaveTextContent(SAVE.conflict);
    expect(screen.getByRole("button", { name: "Second tab, Debt" })).toBeOnTheScreen();
  });

  it("Phone tabs reverts and shows SAVE.failed when saving fails", async () => {
    const h = household(OWNER);
    h.profile.phoneTabs = ["debt", "pension", "mortgage"];
    const api = fakeApi(routes(h, { "PATCH /user-profile": () => fail("server", 500) }));
    await preferencesPage(api);
    await settle();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByTestId("settings-phone-tab-4"));
    await user.press(screen.getByRole("radio", { name: "Budget" }));
    await settle();

    expect(screen.getByTestId("settings-phone-tabs-error")).toHaveTextContent(SAVE.failed);
    expect(screen.getByRole("button", { name: "Fourth tab, Mortgage" })).toBeOnTheScreen();
  });

  it("Phone tabs disables pickers and reset when offline mid-session and marks a switched-off page", async () => {
    const h = household(OWNER);
    h.profile.phoneTabs = ["tax", "accounts", "budget"];
    const patch = jest.fn((body: unknown) => Object.assign(h.profile, body));
    const api = fakeApi(routes(h, { "PATCH /user-profile": patch }));
    const { ui, queryClient } = withApi(<SettingsPreferences {...props()} />, api.client);
    const { rerender } = await render(ui);
    await settle();

    // Tax is off by default, so its slot carries the note until it is switched on in What you use.
    expect(taxSlot().getByText(PHONE_TABS.switchedOffNote)).toBeOnTheScreen();
    const at = (offline: boolean) =>
      withApi(<SettingsPreferences {...props({ offline })} />, api.client, queryClient).ui;
    await act(async () => rerender(at(true)));

    for (const id of [
      "settings-phone-tab-2",
      "settings-phone-tab-3",
      "settings-phone-tab-4",
      "settings-phone-tabs-default",
    ]) {
      expect(screen.getByTestId(id).props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.press(screen.getByTestId(id));
    }
    expect(screen.queryByTestId("settings-phone-tab-2-sheet")).toBeNull();
    expect(patch).not.toHaveBeenCalled();
  });

  it("Quick actions says what the plus does and saves a pick straight away with If-Match", async () => {
    const h = household(OWNER);
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) =>
          Object.assign(h.profile, body, { updatedAt: "2026-11-20T12:05:00.000Z" }),
      }),
    );
    await preferencesPage(api);
    await settle();
    expect(screen.getByText(QUICK_ACTIONS.description)).toBeOnTheScreen();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(screen.getByTestId("settings-quick-action-4"));
    await user.press(screen.getByRole("radio", { name: "Add a debt" }));
    await settle();
    expect(patches(api)).toEqual([
      {
        method: "PATCH",
        path: "/user-profile",
        body: { quickActions: ["addExpense", "addAccount", "checkIn", "addDebt"] },
        ifMatch: `"${NOW().toISOString()}"`,
      },
    ]);
    expect(screen.getByTestId("settings-saved")).toHaveTextContent("Saved");
    expect(screen.getByRole("button", { name: "Fourth action, Add a debt" })).toBeOnTheScreen();
    expect(
      screen.getByTestId("settings-quick-actions-default").props.accessibilityState,
    ).toMatchObject({ disabled: false });
  });

  it("Quick actions Use the default actions sends null with If-Match", async () => {
    const h = household(OWNER);
    Object.assign(h.profile, { quickActions: ["checkIn"] });
    const api = fakeApi(
      routes(h, {
        "PATCH /user-profile": (body) =>
          Object.assign(h.profile, body, { updatedAt: "2026-11-20T12:05:00.000Z" }),
      }),
    );
    await preferencesPage(api);
    await settle();
    expect(screen.getByRole("button", { name: "Second action, None" })).toBeOnTheScreen();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByTestId("settings-quick-actions-default"));
    await settle();
    expect(patches(api)).toEqual([
      {
        method: "PATCH",
        path: "/user-profile",
        body: { quickActions: null },
        ifMatch: `"${NOW().toISOString()}"`,
      },
    ]);
    expect(screen.getByRole("button", { name: "Second action, Add an account" })).toBeOnTheScreen();
    expect(
      screen.getByTestId("settings-quick-actions-default").props.accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it("opened from the plus menu's Choose quick actions, it scrolls to Quick actions once", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    scrollTo.mockClear();
    await preferencesPage(fakeApi(routes(household(OWNER))), { focus: "quickActions" });
    await settle();
    await fireEvent(screen.getByTestId("settings-net-worth"), "layout", {
      nativeEvent: { layout: { x: 0, y: 900, width: 1, height: 1 } },
    });
    const group = screen.getByTestId("settings-quick-actions");
    await fireEvent(group, "layout", {
      nativeEvent: { layout: { x: 0, y: 420, width: 1, height: 1 } },
    });
    await fireEvent(group, "layout", {
      nativeEvent: { layout: { x: 0, y: 480, width: 1, height: 1 } },
    });
    expect(scrollTo.mock.calls).toEqual([[{ y: 420, animated: false }]]);
  });

  it("Quick actions shows the saved pick, disabled, when the connection drops", async () => {
    const h = household(OWNER);
    Object.assign(h.profile, { quickActions: ["addDebt", "checkIn"] });
    const patch = jest.fn((body: unknown) => Object.assign(h.profile, body));
    const api = fakeApi(routes(h, { "PATCH /user-profile": patch }));
    const { ui, queryClient } = withApi(<SettingsPreferences {...props()} />, api.client);
    const { rerender } = await render(ui);
    await settle();
    await act(async () =>
      rerender(
        withApi(<SettingsPreferences {...props({ offline: true })} />, api.client, queryClient).ui,
      ),
    );
    expect(screen.getByRole("button", { name: "First action, Add a debt" })).toBeOnTheScreen();
    for (const id of ["settings-quick-action-1", "settings-quick-actions-default"]) {
      expect(screen.getByTestId(id).props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.press(screen.getByTestId(id));
    }
    expect(screen.queryByTestId("settings-quick-action-1-sheet")).toBeNull();
    expect(patch).not.toHaveBeenCalled();
  });

  it("check-in reminder email: no switch while Flump cannot send them, or when the read fails", async () => {
    await preferencesPage(
      fakeApi(
        routes(household(OWNER), {
          "GET /check-in-reminders": () => ({ available: false, optedIn: true }),
        }),
      ),
    );
    await arrive();
    await arrive();
    expect(screen.getByTestId("settings-check-in")).toBeOnTheScreen();
    expect(emailSwitch()).toBeNull();

    await preferencesPage(
      fakeApi(
        routes(household(OWNER), {
          "GET /check-in-reminders": () => fail("unavailable", 503),
        }),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByTestId("settings-check-in")).toBeOnTheScreen();
    expect(emailSwitch()).toBeNull();
  });

  it("check-in reminder email: turning it on sends PUT with the consent version, then off with none", async () => {
    let optedIn = false;
    const put = jest.fn((body: unknown) => {
      optedIn = UpdateCheckInRemindersRequest.parse(body).optedIn;
      return { available: true, optedIn };
    });
    const api = fakeApi(
      routes(household(OWNER), {
        "GET /check-in-reminders": () => ({ available: true, optedIn }),
        "PUT /check-in-reminders": put,
      }),
    );
    await preferencesPage(api);
    await arrive();
    expect(emailSwitch()?.props.accessibilityState.checked).toBe(false);

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await pressEmailSwitch(user);
    await settle();
    expect(emailSwitch()?.props.accessibilityState.checked).toBe(true);
    await pressEmailSwitch(user);
    await settle();
    expect(emailSwitch()?.props.accessibilityState.checked).toBe(false);
    expect(put.mock.calls).toEqual([
      [{ optedIn: true, consentVersion: CHECK_IN_REMINDER_CONSENT.version }],
      [{ optedIn: false }],
    ]);
    expect(screen.queryByTestId("settings-check-in-email-reminder-error")).toBeNull();
  });

  it("check-in reminder email: a refused change says so and keeps the switch as the server holds it", async () => {
    const api = fakeApi(
      routes(household(OWNER), {
        "GET /check-in-reminders": () => ({ available: true, optedIn: false }),
        "PUT /check-in-reminders": () => fail("client", 409, "consent_outdated"),
      }),
    );
    await preferencesPage(api);
    await arrive();
    await pressEmailSwitch(userEvent.setup({ advanceTimers: jest.advanceTimersByTime }));
    await settle();
    expect(screen.getByTestId("settings-check-in-email-reminder-error")).toHaveTextContent(
      SAVE.failed,
    );
    expect(emailSwitch()?.props.accessibilityState.checked).toBe(false);
  });

  it.each([
    [{ available: false, subscribed: false }, false],
    [null, false],
    [{ available: true, subscribed: false }, true],
    // The list has closed, but someone on it can still leave.
    [{ available: false, subscribed: true }, true],
  ])("news by email, %o: shows the switch %s", async (answer, shows) => {
    await preferencesPage(
      fakeApi(
        routes(household(OWNER), {
          "GET /news-emails": () => answer ?? fail("client", 404),
        }),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByTestId("settings-check-in")).toBeOnTheScreen();
    expect(newsSwitch() !== null).toBe(shows);
  });

  it("news by email: joining sends the consent version, leaving sends none", async () => {
    let subscribed = false;
    const put = jest.fn((body: unknown) => {
      subscribed = UpdateNewsEmailsRequest.parse(body).subscribed;
      return { available: true, subscribed };
    });
    await preferencesPage(
      fakeApi(
        routes(household(OWNER), {
          "GET /news-emails": () => ({ available: true, subscribed }),
          "PUT /news-emails": put,
        }),
      ),
    );
    await arrive();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    for (const on of [true, false]) {
      await user.press(screen.getByRole("switch", { name: NEWS_EMAIL_CONSENT.label }));
      await settle();
      expect(newsSwitch()?.props.accessibilityState.checked).toBe(on);
    }
    expect(put.mock.calls).toEqual([
      [{ subscribed: true, consentVersion: NEWS_EMAIL_CONSENT.version, source: "settings" }],
      [{ subscribed: false }],
    ]);
  });

  it.each([
    ["email_unverified", NEWS_EMAILS.unverified],
    ["news_unavailable", SAVE.failed],
  ])("news by email: refused with %s, says why and stays off", async (code, words) => {
    await preferencesPage(
      fakeApi(
        routes(household(OWNER), {
          "GET /news-emails": () => ({ available: true, subscribed: false }),
          "PUT /news-emails": () => fail("client", 409, code),
        }),
      ),
    );
    await arrive();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("switch", { name: NEWS_EMAIL_CONSENT.label }));
    await settle();
    expect(screen.getByTestId("settings-news-emails-error")).toHaveTextContent(words);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(words);
    expect(newsSwitch()?.props.accessibilityState.checked).toBe(false);
  });
});
