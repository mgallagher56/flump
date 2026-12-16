import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { HOMEOWNER, personaHousehold, RENTER } from "../../features/accounts/accountsTestData";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { stringProp } from "../../testing/hostTree";
import { styleOf } from "../../testing/pageLayout";
import { layOutScreen } from "../../testing/pageWidth";
import { refreshControl } from "../../testing/refresh";
import { NetWorthHistory } from "./NetWorthHistory";
import type { NetWorthHistoryWebLinks } from "./NetWorthHistory";

const LINKS: NetWorthHistoryWebLinks = {
  addEarlierMonths: { url: "https://app.test.invalid/app/accounts/history", exact: true },
};

/** A build with no web app address: every website link opens the marketing home page. */
const MARKETING = { url: "https://m.test.invalid", exact: false };
const NO_WEB_APP: NetWorthHistoryWebLinks = {
  addEarlierMonths: MARKETING,
};

const ON_WEBSITE = "Adding earlier months is on the Flump website for now.";

/** Every test id on screen, in the order drawn. */
function idsInOrder(): Array<string> {
  const ids: Array<string> = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") {
      return;
    }
    const n = node as { props?: { testID?: string }; children?: Array<unknown> };
    if (n.props?.testID) {
      ids.push(n.props.testID);
    }
    for (const child of n.children ?? []) {
      walk(child);
    }
  };
  const json = screen.toJSON();
  for (const root of Array.isArray(json) ? json : [json]) {
    walk(root);
  }
  return ids;
}

/** Lays the chart out this wide, as the device does. */
const chartAt = (width: number) =>
  act(async () => {
    await fireEvent(screen.getByTestId("history-chart"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 120 } },
    });
  });

async function history(api: ReturnType<typeof fakeApi>, links = LINKS) {
  const props = { onSignOut: jest.fn(), onOpenCheckIn: jest.fn(), onAddAccount: jest.fn() };
  const { ui } = withApi(
    <NetWorthHistory {...props} marketingOrigin="https://m.test.invalid" links={links} now={NOW} />,
    api.client,
  );
  await render(ui);
  return props;
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

// The first render in a file loads and transforms React Native's components and the engine, which
// on a cold CI cache took more than the first test's 5 s (as CheckIn, run 45850948864). Rendered
// once here, with its own time, each test's 5 s covers only its own work.
beforeAll(async () => {
  await history(fakeApi(routes(personaHousehold(RENTER))));
  await screen.findByTestId("history-hero");
  screen.unmount();
}, 30_000);

describe("NetWorthHistory", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("the home owner: +£2,575 September to October, the chart and £15,450 since May (acceptance 2)", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    // October 228,825 less September 226,250.
    expect(
      await screen.findByLabelText("Net worth change, plus £2,575, September to October 2026."),
    ).toBeOnTheScreen();
    expect(screen.getByText("+£2,575")).toBeOnTheScreen();
    // May 215,950 to November's 231,400.
    // The chart's name carries the summary, so the text under it is skipped by a screen reader.
    expect(screen.queryByTestId("history-chart-summary")).toBeNull();
    expect(
      screen.getByTestId("history-chart-summary", { includeHiddenElements: true }),
    ).toHaveTextContent(
      "Up £15,450 since May 2026. The dashed end is this month's saved balances, not yet recorded.",
    );
    // One image named as web's figure: its title, then its summary; the end labelled as web's.
    expect(screen.getByTestId("history-chart").props.accessibilityLabel).toBe(
      "Net worth over time. Up £15,450 since May 2026. The dashed end is this month's saved balances, not yet recorded.",
    );
    expect(
      screen.getByTestId("history-chart-end-label", { includeHiddenElements: true }),
    ).toHaveTextContent("£231,400");
    // The months sit behind "Show data", closed until pressed.
    expect(screen.queryByTestId("history-months-row-2026-10")).toBeNull();
    expect(screen.getByText("Show data")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("history-data-toggle"));
    expect(screen.getByText("Hide data")).toBeOnTheScreen();
    expect(screen.getByTestId("history-months-row-2026-10").props.accessibilityLabel).toBe(
      "October 2026, £228,825, Recorded",
    );
    expect(screen.getByTestId("history-months-row-2026-11").props.accessibilityLabel).toBe(
      "November 2026, £231,400, Carried forward",
    );
    expect(screen.queryByTestId("history-few-months")).toBeNull();
  });

  it("explains the change with its working (W5)", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("history-hero");
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("button", { name: /^How net worth change is worked out$/ }));
    // By hand: October 228,825 - September 226,250 = +2,575, the hero's figure.
    expect(screen.getByTestId("history-hero-working-body")).toHaveTextContent(
      /^How this is worked outIn October 2026£228,825−In September 2026£226,250=Net worth change\+£2,575(?![\d.,])/,
    );
  });

  it("opens as the prototype: web's line, the one primary check-in above the hero once the chart shows, the chart section's tile", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("history-hero");
    expect(screen.getByTestId("history-description")).toHaveTextContent(
      "Your net worth, recorded once a month.",
    );
    const order = ["history-description", "history-check-in", "history-hero", "history-chart"];
    expect(idsInOrder().filter((id) => order.includes(id))).toEqual(order);
    expect(screen.getAllByTestId("history-check-in")).toHaveLength(1);
    expect(
      screen.getByTestId("history-chart-section-tile", { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.getByRole("header", { name: "Net worth over time" })).toBeOnTheScreen();
  });

  it("before the chart, the check-in follows the third-check-in prompt instead", async () => {
    await history(
      fakeApi(
        routes(
          household([
            { name: "Current account", type: "Current", balance: 900, sep: 700, oct: 800 },
          ]),
        ),
      ),
    );
    await screen.findByTestId("history-few-months");
    const order = ["history-description", "history-hero", "history-few-months", "history-check-in"];
    expect(idsInOrder().filter((id) => order.includes(id))).toEqual(order);
  });

  it("not checked in this month: the button starts the check-in", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    expect(await screen.findByTestId("history-check-in")).toHaveTextContent(
      "Start monthly check-in",
    );
  });

  it("the renter: +£465, the student loan left out, changes by account behind the control", async () => {
    const props = await history(fakeApi(routes(personaHousehold(RENTER))));
    // October 11,235 less September 10,770.
    expect(
      await screen.findByLabelText(
        "Net worth change, plus £465, September to October 2026. Not counting your student loan.",
      ),
    ).toBeOnTheScreen();
    // May 8,910 to November 11,700.
    expect(
      screen.getByTestId("history-chart-summary", { includeHiddenElements: true }),
    ).toHaveTextContent(
      "Up £2,790 since May 2026. The dashed end is this month's saved balances, not yet recorded.",
    );
    const user = userEvent.setup();
    // November is not checked in yet: the prompt opens the check-in.
    await user.press(screen.getByRole("link", { name: "November check-in not done yet" }));
    expect(props.onOpenCheckIn).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Change by account, September 2026 to October 2026")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Show changes by account" }));
    expect(screen.getByText("Change by account, September 2026 to October 2026")).toBeOnTheScreen();
  });

  it("each account's change reads up or down in words, a debt marked owed", async () => {
    const h = personaHousehold(RENTER);
    await history(fakeApi(routes(h)));
    await userEvent
      .setup()
      .press(await screen.findByRole("button", { name: "Show changes by account" }));
    const row = (name: string) =>
      stringProp(
        screen.getByTestId(`history-change-rows-row-${h.idOf(name)}`),
        "accessibilityLabel",
      );
    // The card fell 35 owed, which raised net worth 35. Each row also carries October's balance,
    // as web's table does: the card 1,800 + 35 owed, the pension 9,000 - 260.
    expect(row("Credit card")).toBe("Credit card (owed), up £35, October 2026 £1,835");
    expect(row("Workplace pension")).toBe("Workplace pension, up £260, October 2026 £8,740");
    expect(screen.getByText("+£35")).toBeOnTheScreen();
    expect(screen.getByText("October 2026: £1,835")).toBeOnTheScreen();
  });

  it("a changed account's balance carries its source beside it, as web's table", async () => {
    const h = household([
      {
        name: "Credit card",
        type: "Credit Card",
        balance: -1800,
        sep: -1835,
        oct: -1800,
        sources: { 10: "calculated" },
      },
      {
        name: "Workplace pension",
        type: "Pension",
        balance: 9000,
        sep: 8740,
        oct: 9000,
        sources: { 10: "confirmed" },
      },
    ]);
    await history(fakeApi(routes(h)));
    await userEvent
      .setup()
      .press(await screen.findByRole("button", { name: "Show changes by account" }));
    const row = (name: string) =>
      stringProp(
        screen.getByTestId(`history-change-rows-row-${h.idOf(name)}`),
        "accessibilityLabel",
      );
    expect(row("Workplace pension")).toBe(
      "Workplace pension, up £260, October 2026 £9,000, Confirmed",
    );
    expect(row("Credit card")).toBe("Credit card (owed), up £35, October 2026 £1,800, Calculated");
  });

  it("two recorded months: the change, but no chart and web's sentence (acceptance 8)", async () => {
    await history(
      fakeApi(
        routes(
          household([
            { name: "Current account", type: "Current", balance: 900, sep: 700, oct: 800 },
          ]),
        ),
      ),
    );
    // 800 - 700.
    expect(await screen.findByLabelText(/^Net worth change, plus £100/)).toBeOnTheScreen();
    expect(screen.queryByTestId("history-chart", { includeHiddenElements: true })).toBeNull();
    expect(
      screen.getByText(
        "You have two months of history. The chart appears after your third check-in.",
      ),
    ).toBeOnTheScreen();
    expect(
      // No chart: the summary is read on its own.
      screen.getByTestId("history-chart-summary"),
    ).toHaveTextContent("Net worth recorded for October 2026: £800.");
  });

  it("one recorded month: Monthly change with No earlier month", async () => {
    await history(
      fakeApi(
        routes(household([{ name: "Current account", type: "Current", balance: 900, oct: 800 }])),
      ),
    );
    expect(await screen.findByText("No earlier month")).toBeOnTheScreen();
    expect(screen.getByText("Monthly change")).toBeOnTheScreen();
    expect(
      screen.getByText("The change shows once you have two months recorded."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("checked in this month: no prompt, and the next check-in date", async () => {
    await history(
      fakeApi(
        routes(
          household(
            [{ name: "Current account", type: "Current", balance: 900, oct: 800, nov: 900 }],
            { latestCompletedMonth: "2026-11", latestStartedMonth: "2026-11" },
          ),
        ),
      ),
    );
    expect(await screen.findByTestId("history-hero")).toBeOnTheScreen();
    expect(screen.queryByText(/check-in not done yet/)).toBeNull();
    // No check-in day chosen: the 1st of next month.
    expect(screen.getByText("Next check-in: 1 December 2026")).toBeOnTheScreen();
    // Done this month, the button opens what was saved, as web's (main, 27 November 2026).
    expect(screen.getByTestId("history-check-in")).toHaveTextContent("See this month's check-in");
  });

  it("no recorded month: No monthly balances yet, the check-in and earlier months on the website", async () => {
    const props = await history(
      fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
    );
    expect(
      await screen.findByRole("header", { name: "No monthly balances yet" }),
    ).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Start monthly check-in" }));
    expect(props.onOpenCheckIn).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole("link", { name: "Add earlier months on the website" }));
    expect(Linking.openURL).toHaveBeenCalledWith(LINKS.addEarlierMonths.url);
  });

  it("says adding earlier months is on the website for now, and the link names it", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    expect(await screen.findByText(ON_WEBSITE)).toBeOnTheScreen();
    expect(
      screen.getByRole("link", { name: "Add earlier months on the website" }),
    ).toBeOnTheScreen();
  });

  it("without a web app address, the same line, and the link says where it really goes", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))), NO_WEB_APP);
    expect(await screen.findByText(ON_WEBSITE)).toBeOnTheScreen();
    expect(screen.queryByText("Add earlier months on the website")).toBeNull();
    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: /^Open the Flump website\. ./ }));
    expect(Linking.openURL).toHaveBeenCalledWith(MARKETING.url);
  });

  it("no recorded month without a web app address: the line still says what is on the website", async () => {
    await history(
      fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
      NO_WEB_APP,
    );
    expect(await screen.findByText(ON_WEBSITE)).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: /^Open the Flump website\. ./ })).toBeOnTheScreen();
  });

  it("no accounts: web's sentence and Add account, opening the app's form (S8)", async () => {
    const props = await history(fakeApi(routes(household([]))));
    expect(
      await screen.findByText(
        "Add your accounts first. Their balances then become your first month of history.",
      ),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole("button", { name: "Add account" }));
    expect(props.onAddAccount).toHaveBeenCalledTimes(1);
  });

  it("loading: nothing for 200 ms, then blocks", async () => {
    await history(fakeApi(routes(household(), { "GET /accounts": () => new Promise(() => {}) })));
    await act(async () => jest.advanceTimersByTimeAsync(199));
    expect(screen.queryByTestId("history-loading")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.getByLabelText("Loading your net worth history")).toBeOnTheScreen();
  });

  it("unavailable: could not load with Try again, never the empty words or £0", async () => {
    await history(
      fakeApi(routes(household(), { "GET /account-details": () => fail("server", 500) })),
    );
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText("We could not load your accounts")).toBeOnTheScreen();
    expect(screen.queryByText("No monthly balances yet")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.getByTestId("history-retry")).toBeOnTheScreen();
  });

  it("out of step: never the connection", async () => {
    const h = household();
    await history(fakeApi(routes(h, { "GET /accounts": () => [{ id: "x", type: "Current" }] })));
    expect(await screen.findByText(/did not understand Flump's answer/)).toBeOnTheScreen();
    expect(screen.queryByText(/connection/)).toBeNull();
  });

  it("terms and not set up show their own screens", async () => {
    await history(
      fakeApi({
        ...routes(household()),
        "GET /snapshots/check-ins": () => fail("forbidden", 403, "terms_not_accepted"),
      }),
    );
    expect(
      await screen.findByRole("header", {
        name: "Please check our terms and privacy notice on the website",
      }),
    ).toBeOnTheScreen();
  });

  it("not set up: the way to set up", async () => {
    await history(fakeApi({ ...routes(household()), "GET /user-profile": () => undefined }));
    expect(
      await screen.findByRole("header", { name: "Finish setting up Flump" }),
    ).toBeOnTheScreen();
  });

  it("pull to refresh keeps the history on screen", async () => {
    const api = fakeApi(routes(personaHousehold(RENTER)));
    await history(api);
    expect(await screen.findByTestId("history-hero")).toBeOnTheScreen();
    await settle();
    await act(async () => {
      await refreshControl()?.onRefresh();
    });
    expect(api.request).toHaveBeenCalledTimes(8);
    expect(screen.getByTestId("history-hero")).toBeOnTheScreen();
  });

  it("on a tablet the page runs wide and the chart grows with its width, up to 200 points high", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    expect(await screen.findByTestId("history-chart")).toBeOnTheScreen();
    await layOutScreen("net-worth-history", 1376);
    await chartAt(1000);
    // A quarter of its width, at most 200.
    expect(styleOf("history-chart").height).toBe(200);
    // Under 840 (an iPad in portrait's 696 column), the phone's 120 whatever the width.
    await layOutScreen("net-worth-history", 839);
    await chartAt(696);
    expect(styleOf("history-chart").height).toBe(120);
  });
});
