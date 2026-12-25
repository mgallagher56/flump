import { CLEAR_VIEW } from "@flump/copy/clearView";
import { HOME_TAX_NOT_READ } from "@flump/copy/homeCards";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { SELF_EMPLOYED, TRADING } from "../../features/tax/selfAssessmentTestData";
import { ShellContext } from "../../navigation/shell";
import { everyString } from "../../testing/everyString";
import { expectScreenHoldsAtDoubleText } from "../../testing/screenTextScale";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { ClearView } from "./ClearView";

/**
 * Owned £2,100 + £50,000 = £52,100, owed £1,800, so net worth £50,300. In £2,085, out £950 + £200
 * saved = £1,150, so £935 left over.
 */
const SAVED = household(
  [
    { name: "Current account", type: "Current", balance: 2100, oct: 1900 },
    { name: "Easy access savings", type: "Saving", balance: 50_000, oct: 49_880 },
    { name: "Credit card", type: "Credit Card", balance: -1800, oct: -1835 },
  ],
  { latestCompletedMonth: "2026-10", latestStartedMonth: "2026-10" },
  [
    { name: "Salary after tax", category: "income", amount: 2085, isIncome: true },
    { name: "Rent", category: "housing", amount: 950, isEssential: true },
    { name: "Holiday pot", category: "savings", amount: 200 },
  ],
);
const EMPTY = household([], { latestCompletedMonth: null, latestStartedMonth: null }, []);

/** £250 below zero on the everyday account, and £500 more going out than coming in. */
const SHORT = household(
  [
    { name: "Everyday account", type: "Current", balance: -250, oct: -250 },
    { name: "Credit card", type: "Credit Card", balance: -1800, oct: -1835 },
  ],
  { latestCompletedMonth: "2026-10", latestStartedMonth: "2026-10" },
  [
    { name: "Pay", category: "income", amount: 1000, isIncome: true },
    { name: "Rent", category: "housing", amount: 1500, isEssential: true },
  ],
);
const TAX_DOWN = () => fail("unavailable", 503, "service_unavailable");

/** The records after half a second: long enough for the loading block to show first. */
const SLOW_TRADING = () =>
  new Promise<typeof TRADING>((resolve) => {
    setTimeout(() => resolve(TRADING), 500);
  });

/** Someone who has the Self Assessment page on. */
const WITH_TAX = { "GET /user-profile": () => ({ ...SAVED.profile, enabledPages: ["tax"] }) };

const settle = (ms = 1000) => act(async () => jest.advanceTimersByTimeAsync(ms));

async function clearView({
  saved = SAVED,
  overrides = {},
  hidden = false,
  offline = false,
  savedAt,
  settleFor,
}: {
  saved?: typeof SAVED;
  overrides?: Record<string, FakeRoute>;
  hidden?: boolean;
  offline?: boolean;
  savedAt?: number;
  settleFor?: number;
} = {}) {
  const opens = {
    onOpenCheckIn: jest.fn(),
    onOpenAccounts: jest.fn(),
    onOpenBudget: jest.fn(),
    onAddAccount: jest.fn(),
  };
  const api = fakeApi(routes(saved, { "GET /tax-records": () => [], ...overrides }));
  const queryClient = testQueryClient();
  const page = (offlineNow: boolean) =>
    withApi(
      <ShellContext.Provider
        value={{
          offline: offlineNow,
          saved: offlineNow && savedAt !== undefined ? { savedAt } : null,
          signOut: jest.fn(),
          retry: jest.fn(),
          marketingOrigin: "https://m.test.invalid",
          webAppOrigin: "https://app.test.invalid",
        }}
      >
        <HideAmountsChoiceContext.Provider value={{ on: hidden, setOn: jest.fn() }}>
          <ClearView
            {...opens}
            onSignOut={jest.fn()}
            marketingOrigin="https://m.test.invalid"
            now={NOW}
          />
        </HideAmountsChoiceContext.Provider>
      </ShellContext.Provider>,
      api.client,
      queryClient,
    ).ui;
  const { rerender } = await render(page(false));
  await settle(settleFor);
  if (offline) {
    // The connection drops with these figures read.
    await act(async () => rerender(page(true)));
    await settle();
  }
  return { api, ...opens };
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

const breathingRoom = () => within(screen.getByTestId("clear-view-figure-breathingRoom"));

describe("ClearView", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("shows the main figures, and lists that add up to their totals", async () => {
    await clearView();
    expect(screen.getByLabelText(/^Net worth, £50,300\. /)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Left over each month, £935\. /)).toBeOnTheScreen();
    expect(screen.getByLabelText("Easy access savings, £50,000")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total, £52,100")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total, £1,800")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total, £2,085")).toBeOnTheScreen();
    expect(screen.getByLabelText(`Total, £1,150, ${CLEAR_VIEW.savingsCount}`)).toBeOnTheScreen();
  });

  it("opens the pages where each list is changed, and the check-in while one is due", async () => {
    const opened = await clearView();
    const u = user();
    await u.press(screen.getByRole("link", { name: "Update what you owe" }));
    expect(opened.onOpenAccounts).toHaveBeenCalledTimes(1);
    await u.press(screen.getByRole("link", { name: "Update money in each month" }));
    expect(opened.onOpenBudget).toHaveBeenCalledTimes(1);
    await u.press(screen.getByRole("button", { name: CLEAR_VIEW.startCheckIn }));
    expect(opened.onOpenCheckIn).toHaveBeenCalledTimes(1);
  });

  it("offers no way into an area that is closed to the person", async () => {
    await clearView({
      overrides: { "GET /features": () => ({ features: ["clearView", "accountsList"] }) },
    });
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.queryByTestId("clear-view-moneyIn-update")).toBeNull();
    expect(screen.queryByTestId("clear-view-check-in")).toBeNull();
  });

  it("hides every amount, on screen and read out, and keeps the names", async () => {
    await clearView({ hidden: true });
    expect(everyString().filter((words) => /£\s*\d/.test(words))).toEqual([]);
    expect(screen.getByLabelText(`Credit card, ${HIDE_AMOUNTS.spoken}`)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Net worth, Hidden\. /)).toBeOnTheScreen();
  });

  it("hides breathing room without a £ sign, because it is a number of months", async () => {
    await clearView();
    expect(breathingRoom().getByText(/months?$/)).toBeOnTheScreen();
    await screen.unmount();
    await clearView({ hidden: true });
    expect(breathingRoom().getByText("••••")).toBeOnTheScreen();
  });

  it("never says what is below zero while amounts are hidden", async () => {
    await clearView({ saved: SHORT });
    expect(screen.getByLabelText("Everyday account (below zero), £250")).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Short each month, £500\. /)).toBeOnTheScreen();
    await screen.unmount();

    await clearView({ saved: SHORT, hidden: true });
    const own = within(screen.getByTestId("clear-view-own"));
    expect(own.getByLabelText("Everyday account, Hidden")).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Balance each month, Hidden\. /)).toBeOnTheScreen();
    expect(everyString().filter((words) => /below zero|short each/i.test(words))).toEqual([]);
  });

  it("offline, carries the day the figures were saved and says the estimate is missing", async () => {
    await clearView({
      offline: true,
      // Three days before NOW, 20 Nov 2026.
      savedAt: Date.parse("2026-11-17T12:00:00.000Z"),
      overrides: { ...WITH_TAX, "GET /tax-records": TAX_DOWN },
    });
    expect(screen.getByText("Your figures on 17 Nov 2026")).toBeOnTheScreen();
    expect(screen.getByText(HOME_TAX_NOT_READ.offline)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Net worth, £50,300\. /)).toBeOnTheScreen();
  });

  it("says nothing of tax records to a person without the tax page", async () => {
    await clearView({
      overrides: {
        ...WITH_TAX,
        "GET /tax-records": TAX_DOWN,
        "GET /features": () => ({ features: ["clearView", "accountsList", "budget"] }),
      },
    });
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.queryByText(HOME_TAX_NOT_READ.failed)).toBeNull();
    expect(screen.getByTestId("clear-view-figures")).toBeOnTheScreen();
  });

  it("saves the switch back to Full view", async () => {
    let sent: unknown;
    await clearView({
      overrides: {
        "PATCH /user-profile": (body) => {
          sent = body;
          return { ...SAVED.profile, clearView: false };
        },
      },
    });
    await user().press(screen.getByRole("button", { name: CLEAR_VIEW.toFullView }));
    await settle();
    expect(sent).toEqual({ clearView: false });
  });

  it("says why when the switch is not saved", async () => {
    await clearView({
      overrides: { "PATCH /user-profile": () => fail("unavailable", 503, "service_unavailable") },
    });
    await user().press(screen.getByRole("button", { name: CLEAR_VIEW.toFullView }));
    await settle();
    expect(screen.getByText(CLEAR_VIEW.switchFailed)).toBeOnTheScreen();
  });

  it("asks for the first account when nothing is saved, and never shows £0", async () => {
    const { onAddAccount } = await clearView({ saved: EMPTY });
    expect(screen.getByText(CLEAR_VIEW.nothingSaved)).toBeOnTheScreen();
    expect(everyString().some((words) => words.includes("£0"))).toBe(false);
    expect(screen.queryByTestId("clear-view-check-in")).toBeNull();
    await user().press(screen.getByRole("button", { name: CLEAR_VIEW.addAccount }));
    expect(onAddAccount).toHaveBeenCalledTimes(1);
  });

  it("lists the tax estimate with its whole notice", async () => {
    await clearView({
      overrides: {
        "GET /tax-records": () => TRADING,
        "GET /user-profile": () => ({ ...SAVED.profile, ...SELF_EMPLOYED }),
      },
    });
    const others = within(screen.getByTestId("clear-view-others"));
    expect(others.getByLabelText(/^Estimated tax bill, £.*Unverified estimate/)).toBeOnTheScreen();
  });

  it("takes the loading block away as soon as a slow tax estimate arrives", async () => {
    await clearView({
      overrides: {
        "GET /tax-records": SLOW_TRADING,
        "GET /user-profile": () => ({ ...SAVED.profile, ...SELF_EMPLOYED, enabledPages: ["tax"] }),
      },
      settleFor: 400,
    });
    expect(screen.getByTestId("clear-view-tax-loading")).toBeOnTheScreen();
    await settle(120);
    expect(screen.getByLabelText(/^Estimated tax bill, £/)).toBeOnTheScreen();
    expect(screen.queryByTestId("clear-view-tax-loading")).toBeNull();
  });

  it("keeps the other figures when the tax records cannot be read, and says so", async () => {
    await clearView({
      overrides: { ...WITH_TAX, "GET /tax-records": TAX_DOWN },
    });
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText(HOME_TAX_NOT_READ.failed)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Net worth, £50,300\. /)).toBeOnTheScreen();
  });

  it("holds at double text size", async () => {
    await expectScreenHoldsAtDoubleText(
      fakeApi(routes(SAVED, { "GET /tax-records": () => TRADING })),
      <ClearView
        onSignOut={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        onOpenCheckIn={jest.fn()}
        onOpenAccounts={jest.fn()}
        onOpenBudget={jest.fn()}
        onAddAccount={jest.fn()}
        now={NOW}
      />,
      { narrow: true, readyTestID: "clear-view-figures" },
    );
  });
});
