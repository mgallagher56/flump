import { light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, Linking, StyleSheet } from "react-native";
import { Button } from "../../components/Button/Button";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useAccountWrites } from "../../data/accountWrites";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { household, MONTH, NOW, routes } from "../../features/check-in/checkInTestData";
import type { BudgetSeed } from "../../features/check-in/checkInTestData";
import { taxRecord } from "../../features/tax/selfAssessmentTestData";
import { FocusedScreen } from "../../navigation/screenFocus";
import { ShellContext } from "../../navigation/shell";
import { bodyField } from "../../testing/bodies";
import { asElement, stringProp } from "../../testing/hostTree";
import type { HostElement } from "../../testing/hostTree";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { gridLines } from "../../testing/pageGrid";
import { refreshControl } from "../../testing/refresh";
import { expectScreenHoldsAtDoubleText } from "../../testing/screenTextScale";
import { textStyle, viewStyle } from "../../testing/styles";
import { Home } from "./Home";

/** Today 2026-11 (NOW): two accounts recorded in September, October and November. */
const RISING = [
  { name: "Current account", type: "Current", balance: 2100, sep: 1800, oct: 1900, nov: 2100 },
  {
    name: "Easy access savings",
    type: "Saving",
    balance: 50_000,
    sep: 49_000,
    oct: 49_880,
    nov: 50_000,
  },
] as const;

async function home(
  api: ReturnType<typeof fakeApi>,
  now: () => Date = NOW,
  onLogWork?: () => void,
) {
  const onSignOut = jest.fn();
  const onOpenCheckIn = jest.fn();
  const onOpenHistory = jest.fn();
  const onOpenAccounts = jest.fn();
  const onChangeWhatCounts = jest.fn();
  const onAddAccount = jest.fn();
  const onAddEstimate = jest.fn();
  const onAddBudget = jest.fn();
  const onAddSpending = jest.fn();
  const onOpenSetupStep = jest.fn();
  const { ui } = withApi(
    <Home
      onSignOut={onSignOut}
      onOpenCheckIn={onOpenCheckIn}
      onOpenHistory={onOpenHistory}
      onOpenAccounts={onOpenAccounts}
      onChangeWhatCounts={onChangeWhatCounts}
      onAddAccount={onAddAccount}
      onAddEstimate={onAddEstimate}
      onAddBudget={onAddBudget}
      onAddSpending={onAddSpending}
      onOpenSetupStep={onOpenSetupStep}
      onLogWork={onLogWork}
      marketingOrigin="https://m.test.invalid"
      now={now}
    />,
    api.client,
  );
  await render(ui);
  return {
    onSignOut,
    onOpenCheckIn,
    onOpenHistory,
    onOpenAccounts,
    onChangeWhatCounts,
    onAddAccount,
    onAddEstimate,
    onAddBudget,
    onAddSpending,
    onOpenSetupStep,
  };
}

/** Lets every read answer and the screen hear of it, inside act. */
const HIDDEN = { includeHiddenElements: true } as const;
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

const textColour = (words: string) => textStyle(screen.getByText(words).props.style).color;

// The first render in a file loads and transforms React Native's components and the engine, which
// on a cold CI cache took more than the first test's 5 s (as CheckIn, run 45850948864). Rendered
// once here, with its own time, each test's 5 s covers only its own work.
beforeAll(async () => {
  await home(fakeApi(routes(household(RISING))));
  await screen.findByTestId("home-hero");
  screen.unmount();
}, 30_000);

describe("Home", () => {
  // On Jest's clock a press's 130 ms hold costs nothing, and a read that answers after the last
  // assertion is never delivered to Home outside act: its 0 ms notify timer is dropped with the
  // fake clock. A test that needs the reads waits for them.
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("the hero is the heading now; Sign out is in the More list, not here (S4)", async () => {
    const { onSignOut } = await home(fakeApi(routes(household())));
    expect(await screen.findByTestId("home-hero")).toBeOnTheScreen();
    expect(screen.queryByText("You are signed in")).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Device check" })).toBeNull();
    expect(onSignOut).not.toHaveBeenCalled();
  });

  it("shows net worth, the change since last month and the bars, read out as one item", async () => {
    await home(fakeApi(routes(household(RISING))));
    // 2,100 + 50,000 today; 1,900 + 49,880 in October.
    expect(await screen.findByText("£52,100")).toBeOnTheScreen();
    expect(screen.getByText("Net worth", HIDDEN)).toBeTruthy();
    expect(screen.getByText("£320 since October")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Net worth, £52,100, up £320 since October").props.accessible,
    ).toBe(true);
    // The bars rise once per visit.
    expect(screen.getByTestId("net-worth-trend-draw", HIDDEN)).toBeTruthy();
    // Three recorded months: September, October and November, the latest solid.
    expect(screen.getByTestId("net-worth-trend").props.accessibilityLabel).toBe(
      "Net worth at your last 3 monthly check-ins, oldest first. September 2026: £50,800. October 2026: £51,780. November 2026, the latest: £52,100.",
    );
    // Nothing is left out under the default choices with these accounts.
    expect(screen.queryByTestId("net-worth-basis-line")).toBeNull();
  });

  it("explains net worth with its working beside the label (W5)", async () => {
    await home(fakeApi(routes(household(RISING))));
    await screen.findByText("£52,100");
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("button", { name: "How net worth is worked out" }));
    // By hand: 2,100 + 50,000 owned, nothing owed, so 52,100 - 0 = 52,100.
    expect(screen.getByTestId("home-hero-working-body")).toHaveTextContent(
      /^How this is worked outWhat you own£52,100−What you owe£0=Net worth£52,100(?![\d.,])/,
    );
  });

  it("a fall reads like a rise and keeps the ordinary text colour; a negative figure too", async () => {
    // The fixture household: £112,746 owed more than held, the same as October.
    await home(
      fakeApi(
        routes(
          household([
            { name: "Mortgage", type: "Mortgage", balance: -185_000, oct: -184_500, sep: -185_400 },
            { name: "Current account", type: "Current", balance: 1204, oct: 1204 },
          ]),
        ),
      ),
    );
    expect(await screen.findByText("-£183,796")).toBeOnTheScreen();
    expect(screen.getByText("£500 since October")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Net worth, minus £183,796, down £500 since October"),
    ).toBeOnTheScreen();
    expect(textColour("-£183,796")).toBe(light.colors["text.primary"]);
    expect(textColour("£500 since October")).toBe(light.colors["text.primary"]);
  });

  it("the same as last month says so, with no figure", async () => {
    await home(fakeApi(routes(household())));
    expect(await screen.findByText("Same as October")).toBeOnTheScreen();
    expect(screen.getByLabelText("Net worth, minus £112,746, same as October")).toBeOnTheScreen();
  });

  it("no change line when no earlier month is recorded, and no bars below three months", async () => {
    await home(
      fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
    );
    expect(await screen.findByText("£900")).toBeOnTheScreen();
    expect(screen.getByLabelText("Net worth, £900")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-hero-change")).toBeNull();
    expect(screen.queryByTestId("net-worth-trend")).toBeNull();
  });

  it("student loan not counted: left out of the figure, and the line says so and links to settings", async () => {
    // The fixture profile counts property and not the student loan.
    const { onChangeWhatCounts } = await home(
      fakeApi(
        routes(
          household([
            { name: "Current account", type: "Current", balance: 3000, oct: 2800 },
            { name: "Student loan", type: "Student Loan", balance: -38_500, oct: -38_620 },
          ]),
        ),
      ),
    );
    expect(await screen.findByText("£3,000")).toBeOnTheScreen();
    expect(screen.getByText("£200 since October")).toBeOnTheScreen();
    expect(screen.getByText("Not counting your student loan.")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("link", { name: "Change what counts" }));
    // The app's own setting (S9): no browser.
    expect(onChangeWhatCounts).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("property not counted: the home and its mortgage are left out, figure and change alike", async () => {
    const h = household([
      { name: "Home", type: "Property", balance: 310_000, oct: 309_500 },
      { name: "Mortgage", type: "Mortgage", balance: -186_000, oct: -186_550 },
      { name: "Current account", type: "Current", balance: 3400, oct: 3360 },
    ]);
    await home(
      fakeApi(
        routes(h, {
          "GET /user-profile": () => ({ ...h.profile, netWorthCountsProperty: false }),
        }),
      ),
    );
    expect(await screen.findByText("£3,400")).toBeOnTheScreen();
    expect(screen.getByText("£40 since October")).toBeOnTheScreen();
    expect(screen.getByText("Not counting your property or mortgage.")).toBeOnTheScreen();
    expect(screen.getByText("Net worth", HIDDEN)).toBeTruthy();
  });

  it("a counted home estimate is named in the label", async () => {
    await home(
      fakeApi(
        routes(
          household([
            { name: "Home (your estimate)", type: "Property", balance: 250_000 },
            { name: "Current account", type: "Current", balance: 1000 },
          ]),
        ),
      ),
    );
    expect(await screen.findByText("Net worth, including your home estimate", HIDDEN)).toBeTruthy();
    expect(screen.getByText("£251,000")).toBeOnTheScreen();
  });

  it("a home estimate that is not counted leaves the plain label", async () => {
    const h = household([
      { name: "Home (your estimate)", type: "Property", balance: 250_000 },
      { name: "Current account", type: "Current", balance: 1000 },
    ]);
    await home(
      fakeApi(
        routes(h, { "GET /user-profile": () => ({ ...h.profile, netWorthCountsProperty: false }) }),
      ),
    );
    expect(await screen.findByText("£1,000")).toBeOnTheScreen();
    expect(screen.getByText("Net worth", HIDDEN)).toBeTruthy();
    expect(screen.queryByText("Net worth, including your home estimate", HIDDEN)).toBeNull();
  });

  it("no accounts: the prompt and a way to add one in the app (S8), never £0", async () => {
    const { onAddAccount } = await home(fakeApi(routes(household([]))));
    expect(await screen.findByText("Add an account to see your net worth.")).toBeOnTheScreen();
    expect(screen.getByText("Not set")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    await userEvent.setup().press(screen.getByRole("link", { name: "Add an account" }));
    expect(onAddAccount).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
    // The check-in row keeps its S3 state.
    expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
  });

  it("early access (Accounts, history and check-in not open): no way into a closed area", async () => {
    await home(
      fakeApi(routes(household([]), { "GET /features": () => ({ features: ["pay", "budget"] }) })),
    );
    expect(
      await screen.findByText("Your net worth shows here once accounts open in Flump."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "Add an account" })).toBeNull();
    expect(screen.queryByTestId("check-in-row")).toBeNull();
  });

  it("with accounts but Accounts and history not open, no links under the figure", async () => {
    await home(
      fakeApi(
        routes(household(RISING), { "GET /features": () => ({ features: ["pay", "budget"] }) }),
      ),
    );
    await screen.findByTestId("home-hero");
    expect(screen.queryByTestId("home-open-accounts")).toBeNull();
    expect(screen.queryByTestId("home-view-history")).toBeNull();
  });

  it("the hero's two links share one line, in one style, wrapping when they do not fit", async () => {
    await home(fakeApi(routes(household(RISING))));
    const row = await screen.findByTestId("home-hero-links");
    expect(viewStyle(row.props.style)).toMatchObject({ flexDirection: "row", flexWrap: "wrap" });
    const links = within(row).getAllByRole("link");
    expect(links).toHaveLength(2);
    const [first, second] = links.map((link) => viewStyle(link.props.style));
    expect(first).toEqual(second);
  });

  it("with only closed accounts, the empty page still leads to the history", async () => {
    const h = household([
      { name: "Old saver", type: "Saving", balance: 0, oct: 700, nov: 0, closedOn: "2026-11-02" },
    ]);
    const { onOpenHistory } = await home(fakeApi(routes(h)));
    expect(await screen.findByTestId("home-empty")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("link", { name: "See how it has changed" }));
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
  });

  it("empty accounts still offer Add an account in the app, never the website (S8)", async () => {
    const { onAddAccount } = await home(fakeApi(routes(household([]))));
    await userEvent.setup().press(await screen.findByRole("link", { name: "Add an account" }));
    expect(onAddAccount).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("loading: nothing for 200 ms, then blocks that stay 400 ms, then the hero", async () => {
    let answer: (value: unknown) => void = () => {};
    const h = household(RISING);
    await home(
      fakeApi(
        routes(h, {
          "GET /accounts": () =>
            new Promise((resolve) => {
              answer = resolve;
            }),
        }),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(199));
    expect(screen.queryByTestId("home-hero-loading")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.getByLabelText("Loading your net worth")).toBeOnTheScreen();
    // Room for the trend bars too, so the hero that arrives takes the same frame.
    expect(
      StyleSheet.flatten(
        screen.getByTestId("home-hero-loading-skeleton-slot", { includeHiddenElements: true }).props
          .style,
      ).height,
      // The plot is drawn 76 points high, web's 4.75rem.
    ).toBe(76);
    // The answer comes 50 ms later; the blocks stay until 400 ms after they showed.
    await act(async () => {
      answer(h.accounts);
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId("home-hero-loading")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-hero")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(349));
    expect(screen.getByTestId("home-hero-loading")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.queryByTestId("home-hero-loading")).toBeNull();
    expect(screen.getByText("£52,100")).toBeOnTheScreen();
  });

  it("a quick answer never shows the blocks", async () => {
    await home(fakeApi(routes(household(RISING))));
    await settle();
    expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(screen.queryByTestId("home-hero-loading")).toBeNull();
  });

  it("out of step: the out-of-step words with Try again, never the connection, never £0", async () => {
    const h = household(RISING);
    // An account with no balance: the one thing Home cannot do without.
    const { balance: _left, ...noBalance } = h.accounts[0] as (typeof h.accounts)[number];
    await home(fakeApi(routes(h, { "GET /accounts": () => [noBalance, ...h.accounts.slice(1)] })));
    expect(
      await screen.findByText(
        "This version of the app did not understand Flump's answer. Try again later, or update the app if an update is available.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/connection/)).toBeNull();
    expect(screen.queryByText(/Add an account/)).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.getByTestId("home-retry")).toBeOnTheScreen();
  });

  it("unavailable after the retries: could not load, with Try again that reads again", async () => {
    let down = true;
    const h = household(RISING);
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts),
      }),
    );
    await home(api);
    // Two retries, about a second and two seconds apart, then the failure shows.
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText("We could not load your accounts")).toBeOnTheScreen();
    expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    expect(api.calls.filter((c) => c.path === "/accounts")).toHaveLength(3);
    down = false;
    await userEvent.setup().press(screen.getByTestId("home-retry"));
    await settle();
    expect(screen.getByText("£52,100")).toBeOnTheScreen();
  });

  it("an older backend (fields missing) and a newer one (fields added) still show the hero", async () => {
    const h = household(RISING);
    const older = h.accounts.map(
      ({ accountSubtype: _a, creditLimit: _c, isCurrent: _i, ...a }) => a,
    );
    const newer = h.details.map((d) => ({ ...d, fieldFromALaterBackend: "something new" }));
    await home(
      fakeApi(
        routes(h, {
          "GET /accounts": () => older,
          "GET /account-details": () => newer,
          "GET /snapshots/check-ins": () => ({ latestCompletedMonth: "2026-10", extra: 1 }),
        }),
      ),
    );
    expect(await screen.findByText("£52,100")).toBeOnTheScreen();
    expect(screen.getByText("£320 since October")).toBeOnTheScreen();
  });

  it("shows the check-in row when the month is due, and opens the check-in", async () => {
    const { onOpenCheckIn } = await home(fakeApi(routes(household())));
    expect(await screen.findByText("Last check-in: October 2026")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Start monthly check-in" }));
    expect(onOpenCheckIn).toHaveBeenCalledTimes(1);
  });

  it("shows the Log work row after the check-in row only when given, and opens the add sheet", async () => {
    await home(fakeApi(routes(household())));
    await screen.findByText("Last check-in: October 2026");
    expect(screen.queryByTestId("work-log-row")).toBeNull();
    await screen.unmount();

    const onLogWork = jest.fn();
    await home(fakeApi(routes(household())), NOW, onLogWork);
    expect(
      await screen.findByText("Log hours as you go, then invoice from them."),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Log work" }));
    expect(onLogWork).toHaveBeenCalledTimes(1);
  });

  it("no row once this month is checked in, and one request per read", async () => {
    const h = household(undefined, { latestCompletedMonth: MONTH, latestStartedMonth: MONTH });
    const api = fakeApi(routes(h));
    await home(api);
    await screen.findByTestId("home-hero");
    await settle();
    // The check-in's four reads, the budget and the rollout flags (shared with the tab bar).
    expect(api.request).toHaveBeenCalledTimes(6);
    expect(screen.queryByTestId("check-in-row")).toBeNull();
  });

  it("terms not agreed mid-session: the terms screen instead of a home without a way on", async () => {
    const api = fakeApi({
      ...routes(household()),
      "GET /accounts": () => fail("forbidden", 403, "terms_not_accepted"),
    });
    const { onSignOut } = await home(api);
    expect(
      await screen.findByRole("header", {
        name: "Please check our terms and privacy notice",
      }),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("no profile yet: the way to set up, not a hero or a check-in row", async () => {
    await home(fakeApi({ ...routes(household()), "GET /user-profile": () => undefined }));
    expect(
      await screen.findByRole("header", { name: "Finish setting up Flump" }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("check-in-row")).toBeNull();
    expect(screen.queryByTestId("home-hero")).toBeNull();
    expect(screen.queryByText("Add an account to see your net worth.")).toBeNull();
  });

  it("when the reads fail, the row still offers the check-in under the failure", async () => {
    const api = fakeApi({
      ...routes(household()),
      "GET /snapshots/check-ins": () => fail("forbidden", 403),
    });
    await home(api);
    expect(await screen.findByText("Record your November balances")).toBeOnTheScreen();
    expect(screen.getByTestId("home-error")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("links Your accounts under the hero, as Accounts is not a default tab (owner, 12 Dec 2026)", async () => {
    const { onOpenAccounts } = await home(fakeApi(routes(household(RISING))));
    const link = await screen.findByRole("link", { name: "Your accounts" });
    await userEvent.setup().press(link);
    expect(onOpenAccounts).toHaveBeenCalledTimes(1);
  });

  it("the link under the bars opens net worth history; a tap on the bars reads a month instead", async () => {
    const { onOpenHistory } = await home(fakeApi(routes(household(RISING))));
    const link = await screen.findByRole("link", { name: "See how it has changed" });
    const user = userEvent.setup();
    await user.press(link);
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("link", { name: "See how it has changed" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "See how it has changed" })).toBeNull();
    // Marc, 10 Dec 2026: the bars' touch shows a month's figure and no longer opens history.
    const bars = screen.getByTestId("net-worth-trend-touch", { includeHiddenElements: true });
    expect(bars.props.accessible).toBe(false);
    await fireEvent(
      screen.getByTestId("net-worth-trend-drawing", { includeHiddenElements: true }),
      "layout",
      {
        nativeEvent: { layout: { width: 280, height: 76 } },
      },
    );
    // The right-hand end of the drawing is the latest bar.
    await fireEvent.press(bars, { nativeEvent: { locationX: 270 } });
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
    expect(
      screen.getByTestId("net-worth-trend-readout", { includeHiddenElements: true }),
    ).toHaveTextContent(/^[A-Z][a-z]+ \d{4}: £[\d,]+$/);
  });

  it("the names a screen reader reaches on Home are unique, and the bars' touch adds none", async () => {
    await home(fakeApi(routes(household(RISING))));
    await screen.findByTestId("home-hero");
    const labels: Array<string> = [];
    const walk = (node: HostElement | string) => {
      if (typeof node === "string") {
        return;
      }
      const { props } = node;
      // A hidden subtree is never reached; a node that is not accessible itself still has children.
      if (
        props.accessibilityElementsHidden === true ||
        props["aria-hidden"] === true ||
        props.importantForAccessibility === "no-hide-descendants"
      ) {
        return;
      }
      const reached = props.accessible !== false && props.importantForAccessibility !== "no";
      const label = stringProp(node, "accessibilityLabel") ?? stringProp(node, "aria-label");
      if (reached && label?.trim()) {
        labels.push(label);
      }
      for (const child of node.children) {
        walk(child);
      }
    };
    const root = screen.toJSON();
    for (const node of Array.isArray(root) ? root : root ? [root] : []) {
      walk(node);
    }
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.filter((label, i) => labels.indexOf(label) !== i)).toEqual([]);
    const barsTouch = screen.getByTestId("net-worth-trend-touch", { includeHiddenElements: true });
    expect(barsTouch.props.accessible).toBe(false);
    expect(barsTouch.props.accessibilityRole).toBeUndefined();
    // Never announced, so it has no name to give.
    expect(barsTouch.props.accessibilityLabel).toBeUndefined();
  });

  it("no bars below three months, and no history link beside nothing", async () => {
    await home(
      fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
    );
    expect(await screen.findByText("£900")).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "See how it has changed" })).toBeNull();
  });

  describe("pull to refresh", () => {
    it("reads all five again and keeps the figures on screen, with no blocks", async () => {
      let answer: (value: unknown) => void = () => {};
      let slow = false;
      const h = household(RISING);
      const api = fakeApi(
        routes(h, {
          "GET /accounts": () =>
            slow
              ? new Promise((resolve) => {
                  answer = resolve;
                })
              : h.accounts,
        }),
      );
      await home(api);
      expect(await screen.findByText("£52,100")).toBeOnTheScreen();
      await settle();
      // The check-in's four reads, the budget (S5b) and the rollout flags.
      expect(api.request).toHaveBeenCalledTimes(6);
      slow = true;
      await act(async () => {
        void refreshControl()?.onRefresh();
      });
      // Pull to refresh reads the five again; the flags keep their own schedule.
      expect(api.request).toHaveBeenCalledTimes(11);
      const paths = jest
        .mocked(api.request)
        .mock.calls.slice(6)
        .map((call) => call[0]);
      expect(paths).toContain("/budget-entries");
      expect(refreshControl()?.refreshing).toBe(true);
      // Long after the skeleton's 200 ms the figures are still there, and no blocks.
      await act(async () => jest.advanceTimersByTimeAsync(1000));
      expect(screen.getByText("£52,100")).toBeOnTheScreen();
      expect(screen.queryByTestId("home-hero-loading")).toBeNull();
      await act(async () => {
        answer(h.accounts);
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(refreshControl()?.refreshing).toBe(false);
      expect(screen.getByText("£52,100")).toBeOnTheScreen();
    });

    it("a failed refresh keeps the figures and shows no failure over them", async () => {
      let down = false;
      const h = household(RISING);
      const api = fakeApi(
        routes(h, { "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts) }),
      );
      await home(api);
      expect(await screen.findByText("£52,100")).toBeOnTheScreen();
      down = true;
      await act(async () => {
        void refreshControl()?.onRefresh();
      });
      // The refresh and its two retries fail.
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(refreshControl()?.refreshing).toBe(false);
      expect(screen.getByText("£52,100")).toBeOnTheScreen();
      expect(screen.queryByTestId("home-error")).toBeNull();
    });
  });
});

/**
 * The renting household of apps/e2e/support/personas.ts: a current account, savings, a pension, a
 * credit card and a Plan 2 student loan (debts stored negative).
 */
const RENTER = [
  { name: "Current account", type: "Current", balance: 1300, oct: 1280 },
  { name: "Easy access savings", type: "Saving", balance: 3200, oct: 3050 },
  { name: "Workplace pension", type: "Pension", balance: 9000, oct: 8740 },
  { name: "Credit card", type: "Credit Card", balance: -1800, oct: -1835 },
  { name: "Student loan", type: "Student Loan", balance: -38_500, oct: -38_380 },
] as const;
const NO_DEBT = RENTER.slice(0, 3);

/** personas.ts's renter budget, none of it linked. */
const SALARY: BudgetSeed = {
  name: "Salary after tax",
  category: "income",
  amount: 2085,
  isIncome: true,
};
const SPENDING: ReadonlyArray<BudgetSeed> = [
  { name: "Rent", category: "housing", amount: 950, isEssential: true },
  { name: "Council tax", category: "bills", amount: 115, isEssential: true },
  { name: "Energy", category: "bills", amount: 80, isEssential: true },
  { name: "Phone and broadband", category: "bills", amount: 40, isEssential: true },
  { name: "Groceries", category: "expenses", amount: 250, isEssential: true },
  { name: "Travel", category: "expenses", amount: 120, isEssential: true },
  { name: "Eating out", category: "expenses", amount: 90 },
  { name: "Subscriptions", category: "expenses", amount: 25 },
  { name: "Everything else", category: "expenses", amount: 80 },
  { name: "Credit card payment", category: "bills", amount: 60, isEssential: true },
  { name: "Easy access savings", category: "savings", amount: 150 },
];
const RENTER_BUDGET = [SALARY, ...SPENDING];
/** The same budget with the income line linked to take-home pay, worked out from the salary. */
const LINKED_BUDGET = [{ ...SALARY, linkKind: "take_home" } as BudgetSeed, ...SPENDING];
/** personas.ts's renter profile facts: what a linked take-home line is worked out from. */
const RENTER_FACTS = {
  employmentType: "employed",
  annualSalary: 32_000,
  taxRegion: "ENGLAND",
  studentLoanPlans: ["PLAN_2"],
  pensionPercent: 5,
  isSalarySacrifice: false,
} as const;

/** 10 May 2027, London: the 2027/28 tax year, whose rates are provisional (no Scottish rates). */
const MAY_2027 = () => new Date("2027-05-10T12:00:00Z");
/** 1 June 2028: after the latest tax year in Flump, so 2027/28 rates are used. */
const JUNE_2028 = () => new Date("2028-06-01T12:00:00Z");

const LEFT_OVER_EXPLAINED = "Left over each month, £125, From your budget";

/** The given test ids in the order they are drawn, top to bottom. */
function testIdOrder(ids: ReadonlyArray<string>): Array<string> {
  const found: Array<string> = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") {
      return;
    }
    if (Array.isArray(node)) {
      return node.forEach(walk);
    }
    const { props, children } = node as { props?: { testID?: string }; children?: unknown };
    const id = props?.testID;
    if (id && ids.includes(id) && !found.includes(id)) {
      found.push(id);
    }
    walk(children);
  };
  walk(screen.toJSON());
  return found;
}

function withFacts(
  h: ReturnType<typeof household>,
  facts: Record<string, unknown>,
  overrides: Parameters<typeof routes>[1] = {},
) {
  return routes(h, { "GET /user-profile": () => ({ ...h.profile, ...facts }), ...overrides });
}

/** Lays Home out at a width, as the tablet does on first draw or a turn. */
const layOut = (width: number) =>
  act(async () => {
    await fireEvent(screen.getByTestId("home"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 1000 } },
    });
  });
const trend = () => screen.getByTestId("net-worth-trend");
/** The height the loading hero keeps for the trend bars. */
const loadingSlot = () =>
  viewStyle(screen.getByTestId("home-hero-loading-skeleton-slot", HIDDEN).props.style).height;
const drawing = () => viewStyle(screen.getByTestId("net-worth-trend-drawing", HIDDEN).props.style);
/** The phone's page: the bars under the figure at 76 points, the rows one under the other. */
const expectPhonePage = () => {
  // The hero's boxes in the phone's one column with its 12 point gap, the bars after the figure.
  expect(viewStyle(screen.getByTestId("home-hero-body").props.style)).toEqual({ gap: 12 });
  expect(viewStyle(screen.getByTestId("home-hero-aside").props.style)).toEqual({});
  expect(screen.getByTestId("home-hero-aside")).toContainElement(trend());
  expect(drawing()).toMatchObject({ width: 213, height: 76 });
  expect(screen.queryByTestId("home-rows")).toBeNull();
  expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
  expect(screen.getByTestId("work-log-row")).toBeOnTheScreen();
  expect(viewStyle(screen.getByTestId("check-in-row").props.style).flexGrow).toBeUndefined();
  expect(viewStyle(screen.getByTestId("work-log-row").props.style).flexGrow).toBeUndefined();
};

describe("Home on a tablet (tablet plan, piece 3)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // A 1024 point window at the normal text size (Jest's window reads 750 at 200%).
    jest.spyOn(Dimensions, "get").mockReturnValue({
      width: 1024,
      height: 768,
      scale: 2,
      fontScale: 1,
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("from 840 the bars sit beside the figure, larger, and the rows side by side; at 839 the phone's page", async () => {
    await home(fakeApi(routes(household(RISING))), NOW, jest.fn());
    await screen.findByTestId("home-hero");
    await screen.findByTestId("check-in-row");
    await layOut(840);
    // The figure first, then the bars at the hero's end, read in that order.
    const [content, aside] = screen.getByTestId("home-hero-body").children.map(asElement);
    expect(content).toContainElement(screen.getByTestId("home-hero-figure"));
    expect(aside).toBe(screen.getByTestId("home-hero-aside"));
    expect(aside).toContainElement(trend());
    expect(drawing()).toMatchObject({ width: "100%", aspectRatio: 2.8 });
    // The check-in row, then Log work, in one row of two.
    const [cells = []] = gridLines("home-rows");
    expect(gridLines("home-rows")).toHaveLength(1);
    expect(cells).toHaveLength(2);
    expect(cells[0]).toContainElement(screen.getByTestId("check-in-row"));
    expect(cells[1]).toContainElement(screen.getByTestId("work-log-row"));
    // Each card as tall as the row, so the two end on one line.
    expect(viewStyle(screen.getByTestId("check-in-row").props.style).flexGrow).toBe(1);
    expect(viewStyle(screen.getByTestId("work-log-row").props.style).flexGrow).toBe(1);
    await layOut(839);
    expectPhonePage();
  });

  it("a lone row takes the whole width on a wide page", async () => {
    await home(fakeApi(routes(household(RISING))));
    await screen.findByTestId("check-in-row");
    await layOut(1024);
    expect(gridLines("home-rows")).toHaveLength(1);
    const [cells = []] = gridLines("home-rows");
    expect(cells).toHaveLength(1);
    expect(cells[0]).toContainElement(screen.getByTestId("check-in-row"));
  });

  it("no rows to show: no grid at all on a wide page", async () => {
    const h = household(RISING, { latestCompletedMonth: MONTH, latestStartedMonth: MONTH });
    await home(fakeApi(routes(h)));
    await screen.findByTestId("home-hero");
    await settle();
    await layOut(1024);
    expect(screen.queryByTestId("check-in-row")).toBeNull();
    expect(screen.queryByTestId("home-rows")).toBeNull();
  });

  it("a tap on the bars beside the figure names the month, under the bars in the aside", async () => {
    await home(fakeApi(routes(household(RISING))));
    await screen.findByTestId("home-hero");
    await layOut(1376);
    await fireEvent(screen.getByTestId("net-worth-trend-drawing", HIDDEN), "layout", {
      nativeEvent: { layout: { width: 313.6, height: 112 } },
    });
    // Three bars at 12, 134 and 256 units, October's share running to (134 + 256) / 2 = 195.
    // 1.12 points a unit, so 210 points is 187.5 units: October (210 units would be November).
    await fireEvent.press(screen.getByTestId("net-worth-trend-touch", HIDDEN), {
      nativeEvent: { locationX: 210 },
    });
    const readout = screen.getByTestId("net-worth-trend-readout", HIDDEN);
    expect(readout).toHaveTextContent("October 2026: £51,780");
    expect(screen.getByTestId("home-hero-aside")).toContainElement(readout);
  });

  it("loading: the bars' room is the height the loaded bars take, at 840 and from about 906", async () => {
    let answer: ((value: unknown) => void) | undefined;
    const h = household(RISING);
    await home(
      fakeApi(
        routes(h, {
          "GET /accounts": () =>
            new Promise((resolve) => {
              answer = resolve;
            }),
        }),
      ),
    );
    await layOut(840);
    await act(async () => jest.advanceTimersByTimeAsync(200));
    // 840: the aside is 40% of 718, 287.2 wide, so the bars are 287.2 / 2.8 = 102.57 high (not
    // 112), with the readout's kept line under them: 4 + 16.8.
    expect(loadingSlot()).toBe(123.37);
    // From about 906 the bars reach their 112 points: 1024's aside is 360.8 wide, held at 313.6.
    await layOut(1024);
    expect(loadingSlot()).toBe(132.8);
    await act(async () => {
      answer?.(h.accounts);
      await jest.advanceTimersByTimeAsync(400);
    });
    // The loaded bars at 1024 fill the aside in the drawing's proportion, up to the same 313.6.
    expect(viewStyle(screen.getByTestId("net-worth-trend").props.style)).toMatchObject({
      maxWidth: 313.6,
    });
    expect(screen.getByTestId("net-worth-trend-readout-kept", HIDDEN)).toBeTruthy();
  });

  it("on a 390 point phone the page is today's", async () => {
    jest.spyOn(Dimensions, "get").mockReturnValue({
      width: 390,
      height: 844,
      scale: 3,
      fontScale: 1,
    });
    await home(fakeApi(routes(household(RISING))), NOW, jest.fn());
    await screen.findByTestId("check-in-row");
    await layOut(390);
    expectPhonePage();
  });
});

describe("Home's two-figure strip (S5b)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("the renter: £125 left over and £1,800 owed, under the hero and above the check-in row", async () => {
    await home(fakeApi(routes(household(RENTER, undefined, RENTER_BUDGET))));
    // Income 2,085. Essentials 950 + 115 + 80 + 40 + 250 + 120 + 60 = 1,615; other spending
    // 90 + 25 + 80 = 195; savings 150. Left over 2,085 - 1,615 - 195 - 150 = 125.
    expect(await screen.findByLabelText(LEFT_OVER_EXPLAINED)).toBeOnTheScreen();
    // Owed: the credit card's 1,800. The student loan is not consumer debt, and with debt the
    // pension pots are not shown.
    expect(
      screen.getByLabelText("What you owe, £1,800, Cards, loans and overdrafts"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Pension pots")).toBeNull();
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
    // Under the hero and above the check-in row, in that order.
    const order = testIdOrder(["home-hero", "kpi-strip", "check-in-row"]);
    expect(order).toEqual(["home-hero", "kpi-strip", "check-in-row"]);
  });

  it("short: the label says so and the figure keeps the ordinary text colour", async () => {
    await home(
      fakeApi(
        routes(
          household(NO_DEBT, undefined, [
            { name: "Pay", category: "income", amount: 1000, isIncome: true },
            { name: "Rent", category: "housing", amount: 1200, isEssential: true },
          ]),
        ),
      ),
    );
    // 1,000 - 1,200 = -200.
    expect(
      await screen.findByText("Short each month", { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    // The shortfall with no minus, as Budget's hero (Marc, 16 Dec 2026).
    expect(screen.getByText("£200")).toBeOnTheScreen();
    expect(screen.queryByText("-£200")).toBeNull();
    expect(textColour("£200")).toBe(light.colors["text.primary"]);
    expect(screen.queryByText("Left over each month")).toBeNull();
  });

  it("income only: the income and a link to add spending in the app", async () => {
    const { onAddSpending } = await home(fakeApi(routes(household(NO_DEBT, undefined, [SALARY]))));
    expect(await screen.findByLabelText("Income in your budget, £2,085")).toBeOnTheScreen();
    await userEvent.setup().press(
      screen.getByRole("link", {
        name: "Add your spending to see what is left over each month",
      }),
    );
    expect(onAddSpending).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
    // No debt: 9,000 in the one pension.
    expect(screen.getByLabelText("Pension pots, £9,000, From your accounts")).toBeOnTheScreen();
  });

  it("no budget: one prompt in place of the strip, which hides what is owed too", async () => {
    const { onAddBudget } = await home(fakeApi(routes(household(RENTER))));
    expect(
      await screen.findByText("Add your budget to see what is left over each month"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("What you owe", { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
    await userEvent.setup().press(screen.getByRole("link", { name: "Add your budget" }));
    expect(onAddBudget).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("spending and no income row: the prompt, never minus the spending as left over", async () => {
    await home(fakeApi(routes(household(RENTER, undefined, SPENDING))));
    expect(await screen.findByTestId("kpi-strip-prompt")).toBeOnTheScreen();
    expect(screen.queryByText("Left over each month")).toBeNull();
    expect(screen.queryByText("-£1,960")).toBeNull();
  });

  it("pension and no debt: the pension pots in the second card", async () => {
    await home(fakeApi(routes(household(NO_DEBT, undefined, RENTER_BUDGET))));
    expect(await screen.findByLabelText(LEFT_OVER_EXPLAINED)).toBeOnTheScreen();
    expect(screen.getByLabelText("Pension pots, £9,000, From your accounts")).toBeOnTheScreen();
    expect(screen.queryByText("What you owe", { includeHiddenElements: true })).toBeNull();
  });

  it("neither debt nor pension: the one figure", async () => {
    await home(fakeApi(routes(household(RENTER.slice(0, 2), undefined, RENTER_BUDGET))));
    expect(await screen.findByLabelText(LEFT_OVER_EXPLAINED)).toBeOnTheScreen();
    expect(screen.queryByTestId("kpi-strip-second")).toBeNull();
    expect(screen.queryByText("Not set")).toBeNull();
  });

  it("a linked take-home: worked out from the salary, with no rates notice in a confirmed year", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    await home(fakeApi(withFacts(h, RENTER_FACTS)));
    // 2026/27, salary 32,000: pension 5% = 1,600 (net pay). Tax (32,000 - 1,600 - 12,570) x 20%
    // = 3,566. NI (32,000 - 12,570) x 8% = 1,554.40. Plan 2 (32,000 - 29,385) x 9% = 235.35.
    // Take-home 32,000 - 1,600 - 3,566 - 1,554.40 - 235.35 = 25,044.25 a year, 2,087 a month.
    // Left over 2,087 - 1,615 - 195 - 150 = 127.
    expect(
      await screen.findByLabelText("Left over each month, £127, From your budget"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
  });

  it("provisional rates: the notice above the strip when the budget counts a worked-out take-home", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    await home(fakeApi(withFacts(h, RENTER_FACTS)), MAY_2027);
    expect(
      await screen.findByText(
        "2027/28 rates are provisional: announced but not yet confirmed. Figures may change.",
      ),
    ).toBeOnTheScreen();
    // Above the hero, where web's dashboard puts TaxRatesStatusBanner.
    const order = testIdOrder(["tax-rates-status-banner", "home-hero", "kpi-strip"]);
    expect(order).toEqual(["tax-rates-status-banner", "home-hero", "kpi-strip"]);
  });

  it("after the latest year in Flump: the year whose rates are used", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    await home(fakeApi(withFacts(h, RENTER_FACTS)), JUNE_2028);
    expect(
      await screen.findByText(
        "Using 2027/28 rates. The 2028/29 rates are not in Flump yet, so figures may be out of date.",
      ),
    ).toBeOnTheScreen();
  });

  it("a typed income in a provisional year: no rates notice, since no rates are used", async () => {
    await home(
      fakeApi(withFacts(household(RENTER, undefined, RENTER_BUDGET), RENTER_FACTS)),
      MAY_2027,
    );
    expect(await screen.findByLabelText(LEFT_OVER_EXPLAINED)).toBeOnTheScreen();
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
  });

  it("refused: no Scottish rates for the year, so the notice in place of the figure", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    await home(fakeApi(withFacts(h, { ...RENTER_FACTS, taxRegion: "SCOTLAND" })), MAY_2027);
    const notice =
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.";
    expect(await screen.findByText(notice)).toBeOnTheScreen();
    expect(screen.getByLabelText(`Left over each month, ${notice}`)).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.queryByTestId("kpi-strip-prompt")).toBeNull();
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
    expect(screen.getByText("What you owe", { includeHiddenElements: true })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "How what you owe is worked out" }),
    ).toBeOnTheScreen();
  });

  it("a student loan plan with no threshold for the year: the figure stands and says what it leaves out", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    await home(fakeApi(withFacts(h, { ...RENTER_FACTS, studentLoanPlans: ["PLAN_1"] })), MAY_2027);
    // 2027/28, Plan 1 left out: pension 1,600; tax 3,566; NI 1,554.40 (the 2027/28 allowance and
    // rates are 2026/27's). Take-home 32,000 - 1,600 - 3,566 - 1,554.40 = 25,279.60 a year,
    // 2,107 a month. Left over 2,107 - 1,960 = 147.
    const leavesOut =
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.";
    expect(
      await screen.findByLabelText(`Left over each month, £147, ${leavesOut}`),
    ).toBeOnTheScreen();
    expect(screen.queryByText("From your budget")).toBeNull();
  });

  it("a failed budget read is Home's error with Try again, never the budget prompt", async () => {
    let down = true;
    const h = household(RENTER, undefined, RENTER_BUDGET);
    const api = fakeApi(
      routes(h, {
        "GET /budget-entries": () => (down ? fail("unavailable", 503) : h.budgetEntries),
      }),
    );
    await home(api);
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByTestId("home-error")).toBeOnTheScreen();
    expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
    expect(screen.queryByTestId("kpi-strip-prompt")).toBeNull();
    expect(screen.queryByTestId("home-hero")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
    // The check-in row keeps working under the failure (S5).
    expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
    down = false;
    await userEvent.setup().press(screen.getByTestId("home-retry"));
    await settle();
    expect(screen.getByLabelText(LEFT_OVER_EXPLAINED)).toBeOnTheScreen();
  });

  it("a budget row with no amount is out of step, never the connection or the prompt", async () => {
    const h = household(RENTER, undefined, RENTER_BUDGET);
    const [first, ...rest] = h.budgetEntries;
    const { amount: _amount, ...noAmount } = first as (typeof h.budgetEntries)[number];
    await home(fakeApi(routes(h, { "GET /budget-entries": () => [noAmount, ...rest] })));
    expect(
      await screen.findByText(
        "This version of the app did not understand Flump's answer. Try again later, or update the app if an update is available.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/connection/)).toBeNull();
    expect(screen.queryByTestId("kpi-strip-prompt")).toBeNull();
  });

  it("terms not agreed on the budget read: the terms screen", async () => {
    await home(
      fakeApi(
        routes(household(RENTER, undefined, RENTER_BUDGET), {
          "GET /budget-entries": () => fail("forbidden", 403, "terms_not_accepted"),
        }),
      ),
    );
    expect(
      await screen.findByRole("header", {
        name: "Please check our terms and privacy notice",
      }),
    ).toBeOnTheScreen();
  });

  it("an older backend (no link or share columns) and a newer one (fields added) still show the strip", async () => {
    const h = household(RENTER, undefined, RENTER_BUDGET);
    const older = h.budgetEntries.map(
      ({ ownership: _o, sharePercent: _s, linkKind: _l, linkAccountId: _a, ...row }) => row,
    );
    await home(fakeApi(routes(h, { "GET /budget-entries": () => older })));
    expect(await screen.findByLabelText(LEFT_OVER_EXPLAINED)).toBeOnTheScreen();
    await act(async () => {
      await screen.unmount();
    });
    const newer = h.budgetEntries.map((row) => ({ ...row, fieldFromALaterBackend: "new" }));
    await home(fakeApi(routes(h, { "GET /budget-entries": () => newer })));
    expect(await screen.findByLabelText(LEFT_OVER_EXPLAINED)).toBeOnTheScreen();
  });

  it("loading: the strip's blocks come and go with the hero's, and wait for the budget", async () => {
    let answer: (value: unknown) => void = () => {};
    const h = household(RENTER, undefined, RENTER_BUDGET);
    await home(
      fakeApi(
        routes(h, {
          "GET /budget-entries": () =>
            new Promise((resolve) => {
              answer = resolve;
            }),
        }),
      ),
    );
    // Every other read has answered; Home still waits for the budget.
    await act(async () => jest.advanceTimersByTimeAsync(199));
    expect(screen.queryByTestId("home-hero")).toBeNull();
    expect(screen.queryByTestId("kpi-strip-loading", { includeHiddenElements: true })).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.getByLabelText("Loading your net worth")).toBeOnTheScreen();
    expect(screen.getByTestId("kpi-strip-loading", { includeHiddenElements: true })).toBeTruthy();
    await act(async () => {
      answer(h.budgetEntries);
      await jest.advanceTimersByTimeAsync(50);
    });
    // The blocks stay 400 ms from when they showed, both together.
    expect(screen.getByTestId("home-hero-loading")).toBeOnTheScreen();
    expect(screen.getByTestId("kpi-strip-loading", { includeHiddenElements: true })).toBeTruthy();
    await act(async () => jest.advanceTimersByTimeAsync(349));
    expect(screen.getByTestId("kpi-strip-loading", { includeHiddenElements: true })).toBeTruthy();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.queryByTestId("kpi-strip-loading", { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId("home-hero-loading")).toBeNull();
    expect(screen.getByLabelText(LEFT_OVER_EXPLAINED)).toBeOnTheScreen();
    expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
  });

  it("a budget row with no frequency is out of step, never read as monthly", async () => {
    const h = household(RENTER, undefined, RENTER_BUDGET);
    const [first, ...rest] = h.budgetEntries;
    const { frequency: _f, ...noFrequency } = first as (typeof h.budgetEntries)[number];
    await home(fakeApi(routes(h, { "GET /budget-entries": () => [noFrequency, ...rest] })));
    expect(await screen.findByTestId("home-error")).toBeOnTheScreen();
    expect(screen.getByText(/did not understand Flump's answer/)).toBeOnTheScreen();
    expect(screen.queryByLabelText(LEFT_OVER_EXPLAINED)).toBeNull();
  });

  it("a profile answer the app does not know (a newer backend) puts only the strip out of step", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    const api = fakeApi(withFacts(h, { ...RENTER_FACTS, taxRegion: "ATLANTIS" }));
    await home(api);
    // The hero and the check-in row stay: neither reads the region.
    expect(await screen.findByTestId("home-hero")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-error")).toBeNull();
    expect(screen.getByTestId("kpi-strip-error")).toBeOnTheScreen();
    expect(screen.getByText(/did not understand Flump's answer/)).toBeOnTheScreen();
    expect(screen.queryByTestId("kpi-strip")).toBeNull();
    expect(screen.queryByTestId("kpi-strip-prompt")).toBeNull();
    const profileReads = () => api.calls.filter((c) => c.path === "/user-profile").length;
    const before = profileReads();
    await userEvent.setup().press(screen.getByTestId("kpi-strip-retry"));
    await settle();
    expect(profileReads()).toBe(before + 1);
  });

  it("when the check-in reads and the budget both fail, one Try again reads both again", async () => {
    let down = true;
    const h = household(RENTER, undefined, RENTER_BUDGET);
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts),
        "GET /budget-entries": () => (down ? fail("unavailable", 503) : h.budgetEntries),
      }),
    );
    await home(api);
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByTestId("home-error")).toBeOnTheScreen();
    down = false;
    await userEvent.setup().press(screen.getByTestId("home-retry"));
    await settle();
    expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
    expect(screen.getByLabelText(LEFT_OVER_EXPLAINED)).toBeOnTheScreen();
  });

  it("not set up wins over a failed budget read: the set-up screen, not an error", async () => {
    const h = household(RENTER);
    await home(
      fakeApi(
        routes(h, {
          "GET /user-profile": () => ({ ...h.profile, onboardingCompleted: false }),
          "GET /budget-entries": () => fail("unavailable", 503),
        }),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByRole("header", { name: "Finish setting up Flump" })).toBeOnTheScreen();
    expect(screen.queryByTestId("home-error")).toBeNull();
  });

  it("opens once set-up is left with Save and exit, with a way to carry on", async () => {
    const h = household(RENTER);
    const profile = {
      ...h.profile,
      onboardingCompleted: false,
      introsSeen: ["tour", "setup"],
      setupChecklistDismissed: false,
    };
    await home(
      fakeApi(
        routes(h, {
          "GET /user-profile": () => profile,
          "GET /accounts": () => [],
          "GET /budget-entries": () => [],
        }),
      ),
    );
    expect(screen.queryByRole("header", { name: "Finish setting up Flump" })).toBeNull();
    expect(await screen.findByText("Next: Finish setting up")).toBeOnTheScreen();
  });

  it("explains Left over each month with its working, in place of the info tip (W5, G15)", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await home(fakeApi(routes(household(RENTER, undefined, RENTER_BUDGET))));
    const trigger = await screen.findByRole("button", {
      name: "How left over each month is worked out",
    });
    expect(screen.queryByRole("button", { name: "About Left over each month" })).toBeNull();
    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(trigger);
    // By hand, as Budget's: 2,085 money in - 1,810 going out (spending only) - 150 saved = 125
    // left over each month (owner answer 3B, 21 Dec 2026).
    expect(screen.getByTestId("kpi-strip-first-working-body")).toHaveTextContent(
      /^How this is worked outMoney in£2,085−Going out£1,810−Saved£150=Left over each month£125(?![\d.,])/,
    );
    expect(announce).toHaveBeenCalledWith(
      expect.stringMatching(/^How this is worked out\. Money in £2,085/),
    );
  });
});

describe("Home with saved figures offline (E12 S7 with S8)", () => {
  it("no accounts: the prompt with no way to add while offline", async () => {
    jest.useFakeTimers();
    const { ui } = withApi(
      <ShellContext.Provider value={{ offline: true } as never}>
        <Home
          onSignOut={jest.fn()}
          onOpenCheckIn={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenAccounts={jest.fn()}
          onChangeWhatCounts={jest.fn()}
          onAddAccount={jest.fn()}
          onAddEstimate={jest.fn()}
          onAddBudget={jest.fn()}
          onAddSpending={jest.fn()}
          onOpenSetupStep={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />
      </ShellContext.Provider>,
      fakeApi(routes(household([]))).client,
    );
    await render(ui);
    expect(await screen.findByText("Add an account to see your net worth.")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-add-account")).toBeNull();
    jest.useRealTimers();
  });
});

/** Home with the checklist's tax step on, the given tax records, and checklist saves kept. */
function setUpWith(
  records: ReadonlyArray<unknown>,
  over: Record<string, FakeRoute> = {},
  profile: { setupChecklistDismissed?: boolean; setupChecklistCompletedSteps?: Array<string> } = {},
) {
  const h = household();
  let saved = { ...h.profile, enabledPages: ["accounts", "budget", "tax"], ...profile };
  return fakeApi(
    routes(h, {
      "GET /user-profile": () => saved,
      "GET /tax-records": () => records,
      "PATCH /user-profile/checklist": (body) => {
        const step = bodyField(body, "step");
        saved =
          bodyField(body, "dismissed") === true
            ? { ...saved, setupChecklistDismissed: true }
            : { ...saved, setupChecklistCompletedSteps: typeof step === "string" ? [step] : [] };
        return saved;
      },
      ...over,
    }),
  );
}

/** The checklist's first "Not for me" button and its name. */
function firstSkip() {
  const skip = screen.getAllByRole("button", { name: /^Not for me, skip / })[0];
  const name = stringProp(skip, "accessibilityLabel");
  if (!skip || !name) {
    throw new Error("No Not for me button");
  }
  return { skip, name };
}

describe("Home's setup checklist (S15)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  /** A record active every tax year since 2020, and a one-off in 2021/22 only. */
  const ACTIVE = taxRecord({
    id: "00000000-0000-4000-8000-000000000001",
    date: "2020-04-06",
    frequency: "monthly",
  });
  const PAST = taxRecord({
    id: "00000000-0000-4000-8000-000000000002",
    date: "2021-05-01",
    frequency: "one-off",
  });
  const TAX_STEP = "Add self-employed or rental income";

  it.each([
    ["a record active this tax year", [ACTIVE, PAST], "Done"],
    ["only an earlier year's record", [PAST], "Not done"],
  ])("the tax step with %s: %s, as web counts it", async (_case, records, state) => {
    await home(setUpWith(records));
    await settle();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("setup-checklist-toggle"));
    expect(screen.getByLabelText(`${TAX_STEP}, ${state}`)).toBeOnTheScreen();
  });

  it("Not for me saves the step and shows it done at once", async () => {
    const api = setUpWith([]);
    await home(api);
    await settle();
    const u = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await u.press(await screen.findByTestId("setup-checklist-toggle"));
    const { skip, name } = firstSkip();
    await u.press(skip);
    await settle();
    const patches = api.calls.filter((c) => c.path === "/user-profile/checklist");
    expect(patches).toHaveLength(1);
    expect(patches[0]?.body).toMatchObject({ completed: true });
    expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("a Not for me that does not save is undone, with web's message", async () => {
    await home(setUpWith([], { "PATCH /user-profile/checklist": () => fail("server", 500) }));
    await settle();
    const u = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await u.press(await screen.findByTestId("setup-checklist-toggle"));
    const { skip, name } = firstSkip();
    await u.press(skip);
    await settle();
    expect(screen.getByText("We could not save that step change. Try again.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name })).toBeOnTheScreen();
  });

  it("Hide closes it and saves the closing", async () => {
    const api = setUpWith([]);
    await home(api);
    await settle();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByRole("button", { name: "Hide setup checklist" }));
    await settle();
    expect(screen.queryByTestId("setup-checklist")).toBeNull();
    expect(api.calls.find((c) => c.path === "/user-profile/checklist")?.body).toEqual({
      dismissed: true,
    });
  });

  it("a step's action opens its page in the app", async () => {
    const { onOpenSetupStep } = await home(setUpWith([]));
    await settle();
    jest.mocked(Linking.openURL).mockClear();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("setup-checklist-next-action"));
    expect(onOpenSetupStep).toHaveBeenCalledWith(expect.stringMatching(/^(budget|accounts|tax)$/));
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("a tax read that fails guesses nothing: the step goes by the saved steps", async () => {
    await home(setUpWith([], { "GET /tax-records": () => fail("server", 500) }));
    // The query client's own retries come first.
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("setup-checklist-toggle"));
    expect(screen.getByLabelText(`${TAX_STEP}, Not done`)).toBeOnTheScreen();
  });

  it.each([
    ["closed", { setupChecklistDismissed: true }],
    ["with the tax step already marked done", { setupChecklistCompletedSteps: ["tax"] }],
  ])("%s, the tax records are not read", async (_case, profile) => {
    const api = setUpWith([ACTIVE], {}, profile);
    await home(api);
    await settle();
    await screen.findByTestId("home-hero");
    expect(api.calls.some((c) => c.path === "/tax-records")).toBe(false);
  });

  it("open, the tax records are read", async () => {
    const api = setUpWith([]);
    await home(api);
    await settle();
    await screen.findByTestId("setup-checklist");
    expect(api.calls.some((c) => c.path === "/tax-records")).toBe(true);
  });

  it.each([false, true])(
    "with the checklist, holds at 200%% text (320 points wide: %s)",
    async (narrow) => {
      const api = setUpWith([]);
      await expectScreenHoldsAtDoubleText(
        api,
        <Home
          onSignOut={jest.fn()}
          onOpenCheckIn={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenAccounts={jest.fn()}
          onChangeWhatCounts={jest.fn()}
          onAddAccount={jest.fn()}
          onAddEstimate={jest.fn()}
          onAddBudget={jest.fn()}
          onAddSpending={jest.fn()}
          onOpenSetupStep={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />,
        { narrow, readyTestID: "setup-checklist" },
      );
      expect(screen.getByTestId("setup-checklist")).toBeOnTheScreen();
    },
  );
});

/** Whether Home is in front, as the navigator would say (`FocusedScreen`). */
const mockFocus = { value: true };
jest.mock("expo-router", () => ({
  ...jest.requireActual<typeof import("expo-router")>("expo-router"),
  useIsFocused: () => mockFocus.value,
}));

/** The form's save over Home: "Add an estimate" links the mortgage to its new property. */
function LinkSave({ id, property }: { id: string; property: string }) {
  const writes = useAccountWrites();
  return (
    <Button
      label="Link from the form"
      onPress={() => void writes.update(id, { linkedAccountId: property }, undefined)}
    />
  );
}

/** The household of the kept-notice tests: a mortgage and the flat it is linked to. */
function mortgageHome() {
  const h = household([
    ...RISING,
    {
      name: "Home loan",
      type: "Mortgage",
      balance: -200_000,
      sep: -201_000,
      oct: -200_500,
      nov: -200_000,
    },
    {
      name: "Flat",
      type: "Property",
      balance: 310_000,
      sep: 310_000,
      oct: 310_000,
      nov: 310_000,
    },
  ]);
  return { h, mortgage: h.idOf("Home loan"), flat: h.idOf("Flat") };
}

/**
 * Home over an outbox whose link save finds Flump out of reach (so the change is kept), with the
 * terms and set-up screens switchable and a button that saves as the edit form does.
 */
async function keptHome(start: { terms?: boolean; notSetUp?: boolean } = {}) {
  const { h, mortgage, flat } = mortgageHome();
  const gate = {
    terms: start.terms === true,
    notSetUp: start.notSetUp === true,
  };
  const api = fakeApi(
    routes(h, {
      [`PATCH /accounts/${mortgage}`]: () => fail("unavailable"),
      "GET /accounts": () =>
        gate.terms ? fail("forbidden", 403, "terms_not_accepted") : h.accounts,
      "GET /user-profile": () => ({
        ...h.profile,
        onboardingCompleted: !gate.notSetUp,
      }),
    }),
  );
  const phone = memoryOutboxDevice();
  const queryClient = testQueryClient();
  const tree = (page: boolean) =>
    withApi(
      <OutboxProvider
        device={phone.device}
        api={api.client}
        queryClient={queryClient}
        offline={false}
      >
        {page ? (
          <FocusedScreen>
            <Home
              onSignOut={jest.fn()}
              onOpenCheckIn={jest.fn()}
              onOpenHistory={jest.fn()}
              onOpenAccounts={jest.fn()}
              onChangeWhatCounts={jest.fn()}
              onAddAccount={jest.fn()}
              onAddEstimate={jest.fn()}
              onAddBudget={jest.fn()}
              onAddSpending={jest.fn()}
              onOpenSetupStep={jest.fn()}
              marketingOrigin="https://m.test.invalid"
              now={NOW}
            />
          </FocusedScreen>
        ) : null}
        <LinkSave id={mortgage} property={flat} />
      </OutboxProvider>,
      api.client,
      queryClient,
    ).ui;
  const view = await render(tree(true));
  await settle();
  return {
    phone,
    mortgage,
    flat,
    gate,
    /** Renders Home again, a new element so focus is read again. */
    show: async (page = true) => {
      await view.rerender(tree(page));
      await settle();
    },
    /** Reads everything again, after a gate changed. */
    reread: async () => {
      await act(async () => queryClient.invalidateQueries());
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
    },
    save: async () => {
      await fireEvent.press(screen.getByRole("button", { name: "Link from the form" }));
      await settle();
    },
  };
}

describe("Home after an account change kept on this phone (review 16 December 2026)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockFocus.value = true;
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("says the change was kept once the form goes back to Home, and not on a later visit", async () => {
    const k = await keptHome();
    expect(screen.getByTestId("home")).toBeOnTheScreen();
    // The edit form covers Home while it saves through the account update path (`router.back`
    // then returns to the tab): nothing is said under it.
    mockFocus.value = false;
    await k.show();
    await k.save();
    expect(k.phone.saved()).toMatchObject([
      {
        kind: "account.update",
        target: k.mortgage,
        body: { linkedAccountId: k.flat },
      },
    ]);
    expect(screen.queryByTestId("home-kept")).toBeNull();
    // Back on Home: said there, once.
    mockFocus.value = true;
    await k.show();
    expect(screen.getByTestId("home-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
    await k.show(false);
    await k.show();
    expect(k.phone.saved()).toHaveLength(1);
    expect(screen.queryByTestId("home-kept")).toBeNull();
  });

  it("does not take the notice while another page covers Home", async () => {
    const k = await keptHome();
    mockFocus.value = false;
    await k.show();
    await k.save();
    await k.show();
    expect(screen.queryByTestId("home-kept")).toBeNull();
    // Still there to be taken: not consumed under the cover.
    mockFocus.value = true;
    await k.show();
    expect(screen.getByTestId("home-kept")).toBeOnTheScreen();
  });

  it("keeps the notice through the terms and set-up screens for the Home that shows it", async () => {
    const k = await keptHome({ terms: true });
    expect(
      screen.getByRole("header", {
        name: "Please check our terms and privacy notice",
      }),
    ).toBeOnTheScreen();
    await k.save();
    k.gate.terms = false;
    k.gate.notSetUp = true;
    await k.reread();
    expect(screen.getByRole("header", { name: "Finish setting up Flump" })).toBeOnTheScreen();
    expect(screen.queryByTestId("home-kept")).toBeNull();
    k.gate.notSetUp = false;
    await k.reread();
    expect(screen.getByTestId("home")).toBeOnTheScreen();
    expect(screen.getByTestId("home-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
  });

  it("announces again for a second kept save", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const k = await keptHome();
    announce.mockClear();
    await k.save();
    await k.save();
    const said = announce.mock.calls.filter(([text]) => text === OFFLINE_EDITS.kept);
    expect(said).toHaveLength(2);
  });
});
