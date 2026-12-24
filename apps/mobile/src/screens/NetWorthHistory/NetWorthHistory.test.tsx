import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { CsvShareDeps } from "../../data/invoicingExport";
import { HOMEOWNER, personaHousehold, RENTER } from "../../features/accounts/accountsTestData";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { stringProp } from "../../testing/hostTree";
import { memoryCsvShare } from "../../testing/memoryCsvShare";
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

async function history(api: ReturnType<typeof fakeApi>, links = LINKS, csvShare?: CsvShareDeps) {
  const props = {
    onSignOut: jest.fn(),
    onOpenCheckIn: jest.fn(),
    onAddAccount: jest.fn(),
    onOpenYourYear: jest.fn(),
  };
  const { ui } = withApi(
    <NetWorthHistory
      {...props}
      marketingOrigin="https://m.test.invalid"
      links={links}
      now={NOW}
      csvShare={csvShare}
    />,
    api.client,
  );
  await render(ui);
  return props;
}

const checkInClosed = (h: Parameters<typeof routes>[0]) =>
  fakeApi({
    ...routes(h),
    "GET /features": () => ({ features: ["accountsList", "netWorthHistory"] }),
  });

const checkInGone = () =>
  waitFor(() => expect(screen.queryByTestId("history-check-in")).toBeNull());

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

  it("the home owner: £231,400, up £2,575 September to October, the chart and £15,450 since May (acceptance 2)", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    // Today's 231,400, as the chart ends. The change: October 228,825 less September 226,250.
    expect(
      await screen.findByLabelText(
        "Net worth, £231,400, up £2,575, Change from September to October.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("history-hero-change-beside")).toHaveTextContent("£2,575");
    // May 215,950 to November's 231,400.
    // The chart's name carries the summary, so the text under it is skipped by a screen reader.
    expect(screen.queryByTestId("history-chart-summary")).toBeNull();
    expect(
      screen.getByTestId("history-chart-summary", { includeHiddenElements: true }),
    ).toHaveTextContent(
      "Up £15,450 since May 2026. The open dot is this month's saved balances, not yet recorded.",
    );
    // One image named as web's figure: its title, then its summary. The end's amount is the hero's.
    expect(screen.getByTestId("history-chart").props.accessibilityLabel).toBe(
      "Net worth over time. Up £15,450 since May 2026. The open dot is this month's saved balances, not yet recorded.",
    );
    expect(
      screen.queryByTestId("history-chart-end-label", { includeHiddenElements: true }),
    ).toBeNull();
    // The months sit behind "Show data", closed until pressed.
    expect(screen.queryByTestId("history-months-row-2026-10")).toBeNull();
    expect(screen.getByTestId("history-data-toggle")).toHaveTextContent("Show data");
    await userEvent.setup().press(screen.getByTestId("history-data-toggle"));
    expect(screen.getByTestId("history-data-toggle")).toHaveTextContent("Hide data");
    expect(screen.getByTestId("history-months-row-2026-10").props.accessibilityLabel).toBe(
      "October 2026, £228,825, Recorded",
    );
    expect(screen.getByTestId("history-months-row-2026-11").props.accessibilityLabel).toBe(
      "November 2026, £231,400, Carried forward",
    );
    expect(screen.queryByTestId("history-few-months")).toBeNull();
  });

  it("links to Your year only while its area is open", async () => {
    const h = routes(personaHousehold(HOMEOWNER));
    const props = await history(fakeApi(h));
    await userEvent.setup().press(await screen.findByTestId("history-your-year"));
    expect(props.onOpenYourYear).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await history(fakeApi({ ...h, "GET /features": () => ({ features: ["accountsList"] }) }));
    await screen.findByTestId("history-hero");
    await settle();
    expect(screen.queryByTestId("history-your-year")).toBeNull();
  });

  it("explains net worth with its own working", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("history-hero");
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("button", { name: /^How net worth is worked out$/ }));
    expect(screen.getByTestId("history-hero-working-body")).toHaveTextContent(
      /What you own£[\d,]+−What you owe£[\d,]+=Net worth£/i,
    );
  });

  it("explains the change with its working (W5)", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("history-hero");
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("button", { name: /^How net worth change is worked out$/ }));
    // By hand: October 228,825 - September 226,250 = +2,575, the change beside net worth.
    expect(screen.getByTestId("history-hero-caption-working-body")).toHaveTextContent(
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

  describe("while the check-in is closed to the person", () => {
    it("offers earlier months alone with none recorded", async () => {
      await history(
        checkInClosed(household([{ name: "Current account", type: "Current", balance: 900 }])),
      );
      await screen.findByTestId("history-empty");
      await checkInGone();
      expect(
        screen.getByText("Add balances for earlier months to start your history."),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("history-add-earlier")).toBeOnTheScreen();
    });

    it("counts recorded months, not check-ins, before the chart", async () => {
      await history(
        checkInClosed(
          household([
            { name: "Current account", type: "Current", balance: 900, sep: 700, oct: 800 },
          ]),
        ),
      );
      await screen.findByTestId("history-few-months");
      await checkInGone();
      expect(screen.getByTestId("history-few-months")).toHaveTextContent(
        "You have two months of history. The chart appears after three recorded months.",
      );
      expect(screen.queryByTestId("history-hero-check-in")).toBeNull();
    });

    it("shows the chart with no next check-in date", async () => {
      await history(
        checkInClosed(
          household(
            [
              {
                name: "Current account",
                type: "Current",
                balance: 900,
                sep: 700,
                oct: 800,
                nov: 900,
              },
            ],
            { latestCompletedMonth: "2026-11", latestStartedMonth: "2026-11" },
          ),
        ),
      );
      await screen.findByTestId("history-chart");
      await checkInGone();
      expect(screen.queryByTestId("history-next-check-in")).toBeNull();
    });
  });

  it("not checked in this month: the button starts the check-in", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    expect(await screen.findByTestId("history-check-in")).toHaveTextContent(
      "Start monthly check-in",
    );
  });

  it("the renter: £11,700, up £465, the student loan left out, changes by account behind the control", async () => {
    const props = await history(fakeApi(routes(personaHousehold(RENTER))));
    // October 11,235 less September 10,770.
    expect(
      await screen.findByLabelText(
        "Net worth, £11,700, up £465, Change from September to October. Not counting your student loan.",
      ),
    ).toBeOnTheScreen();
    // May 8,910 to November 11,700.
    expect(
      screen.getByTestId("history-chart-summary", { includeHiddenElements: true }),
    ).toHaveTextContent(
      "Up £2,790 since May 2026. The open dot is this month's saved balances, not yet recorded.",
    );
    const user = userEvent.setup();
    // November is not checked in yet: the prompt opens the check-in.
    await user.press(screen.getByRole("link", { name: "November check-in not done yet" }));
    expect(props.onOpenCheckIn).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Change by account, September 2026 to October 2026")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Show details" }));
    expect(screen.getByText("Change by account, September 2026 to October 2026")).toBeOnTheScreen();
  });

  it("each account's change reads up or down in words, a debt marked owed", async () => {
    const h = personaHousehold(RENTER);
    await history(fakeApi(routes(h)));
    await userEvent.setup().press(await screen.findByRole("button", { name: "Show details" }));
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
    await userEvent.setup().press(await screen.findByRole("button", { name: "Show details" }));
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
    expect(await screen.findByLabelText(/^Net worth, £900, up £100/)).toBeOnTheScreen();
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

  it("one recorded month: net worth, and when the change will show", async () => {
    await history(
      fakeApi(
        routes(household([{ name: "Current account", type: "Current", balance: 900, oct: 800 }])),
      ),
    );
    expect(
      await screen.findByLabelText(
        "Net worth, £900, The change shows once you have two months recorded.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("history-hero-change-beside")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("every account has a figure but no check-in: says the balances are saved", async () => {
    await history(
      fakeApi(
        routes(
          household([
            { name: "Current account", type: "Current", balance: 900, oct: 800, nov: 900 },
          ]),
        ),
      ),
    );
    expect(await screen.findByTestId("history-hero-check-in")).toHaveTextContent(
      "November balances saved. Check-in not done",
    );
    expect(screen.getByTestId("history-check-in")).toHaveTextContent("Start monthly check-in");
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
        name: "Please check our terms and privacy notice",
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
    // The page's four reads twice; the area switches, read once for the link, are not its figures.
    expect(api.calls.filter((c) => c.path !== "/features")).toHaveLength(8);
    expect(screen.getByTestId("history-hero")).toBeOnTheScreen();
  });

  it("on a tablet the page runs wide and the chart grows with its width, up to 200 points high", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    expect(await screen.findByTestId("history-chart")).toBeOnTheScreen();
    await layOutScreen("net-worth-history", 1376);
    await chartAt(1000);
    // The line draws in once per visit.
    expect(screen.getByTestId("history-chart-draw", { includeHiddenElements: true })).toBeTruthy();
    // 0.3 of its width, at most 200.
    expect(styleOf("history-chart-drawing").height).toBe(200);
    // A wide phone's 557 column: 167.1.
    await layOutScreen("net-worth-history", 597);
    await chartAt(557);
    expect(styleOf("history-chart-drawing").height).toBe(167);
    // A 390 point phone's 350 column: 105, held at 120.
    await layOutScreen("net-worth-history", 390);
    await chartAt(350);
    expect(styleOf("history-chart-drawing").height).toBe(120);
  });
});

describe("NetWorthHistory: E30 v2 on the phone", () => {
  it("shares the months as web's spreadsheet, made on the phone by the engine", async () => {
    const { deps, shared } = memoryCsvShare();
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))), LINKS, deps);
    await screen.findByTestId("history-hero");
    await userEvent.setup().press(screen.getByTestId("history-download-csv"));
    expect(shared).toHaveLength(1);
    const file = shared[0];
    // Today in London is 20 November 2026 on the fixed clock.
    expect(file?.uri.endsWith("/flump-net-worth-history-2026-11-20.csv")).toBe(true);
    expect(file?.options.mimeType).toBe("text/csv");
    // A byte order mark, then web's header: May to October recorded and November's saved balances.
    expect(file?.text.split("\r\n")[0]).toBe(
      "\uFEFFAccount,Group,May 2026,June 2026,July 2026,August 2026,September 2026,October 2026,November 2026",
    );
    // The car loan owed 8,400 - 210 * 6 = 9,660 in May, negative as owed; 8,400 saved for November.
    expect(file?.text).toContain("Car loan,Debts,-9660.00,");
    expect(file?.text).toContain(",-8400.00\r\n");
    expect(screen.queryByTestId("history-download-failed")).toBeNull();
  });

  it("says when the spreadsheet could not be prepared", async () => {
    const { deps } = memoryCsvShare({ available: false });
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))), LINKS, deps);
    await screen.findByTestId("history-hero");
    await userEvent.setup().press(screen.getByTestId("history-download-csv"));
    expect(screen.getByTestId("history-download-failed")).toHaveTextContent(
      "We could not prepare that file. Try again.",
    );
  });

  it("shows where money is held under the chart, and what you owe in the closed drawer", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("history-hero");
    expect(screen.getByTestId("history-holdings")).toBeOnTheScreen();
    expect(screen.queryByTestId("history-debts")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("history-details-toggle"));
    const ids = idsInOrder();
    expect(ids.indexOf("history-holdings")).toBeGreaterThan(ids.indexOf("history-chart"));
    expect(ids.indexOf("history-change-rows")).toBeGreaterThan(ids.indexOf("history-holdings"));
    expect(ids.indexOf("history-debts")).toBeGreaterThan(ids.indexOf("history-change-rows"));
    // November's saved balances: home 310,000 of 3,400 + 7,600 + 10,000 + 310,000 + 96,000 =
    // 427,000 owned, 72.6%, so 73%.
    expect(screen.getByTestId("history-holdings-chart").props.accessibilityLabel).toContain(
      "What you own by month. The largest share is in property (73%). The open dot is this month's saved balances, not yet recorded. Property, £310,000 from ",
    );
    // Four groups on a phone of at most 3 panels: the two largest, then the rest folded, 3,400 +
    // 7,600 + 10,000 = 21,000.
    expect(ids.filter((id) => /^history-holdings-chart-[a-z]+$/.test(id))).toEqual([
      "history-holdings-chart-property",
      "history-holdings-chart-pensions",
      "history-holdings-chart-rest",
    ]);
    expect(screen.getByTestId("history-holdings-chart").props.accessibilityLabel).toContain(
      "Everything else, £21,000 from ",
    );
    expect(screen.getByTestId("history-holdings-total").props.accessibilityLabel).toBe(
      "What you own in November 2026: £427,000",
    );
    // Owed in May: 186,000 + 550 * 6 = 189,300 mortgage, 9,660 car loan, 1,200 + 20 * 6 = 1,320
    // card, 200,280 in all; November 186,000 + 8,400 + 1,200 = 195,600, down 4,680.
    expect(screen.getByTestId("history-debts-chart").props.accessibilityLabel).toContain(
      "What you owe by month. What you owe went down by £4,680 since May 2026. The open dot is this month's saved balances, not yet recorded.",
    );
  });

  it("leaves the over-time sections out of the drawer below three recorded months", async () => {
    const h = personaHousehold(RENTER);
    await history(
      fakeApi(
        routes({
          ...h,
          details: h.details.filter((d) => Number(d.month) >= 9),
        }),
      ),
    );
    await screen.findByTestId("history-few-months");
    await userEvent.setup().press(screen.getByTestId("history-details-toggle"));
    expect(screen.getByTestId("history-change-rows")).toBeOnTheScreen();
    expect(screen.queryByTestId("history-holdings")).toBeNull();
    expect(screen.queryByTestId("history-debts")).toBeNull();
    expect(screen.queryByTestId("history-forecast-body")).toBeNull();
    // The spreadsheet is offered from the first recorded month, as on web.
    expect(screen.getByTestId("history-download-csv")).toBeOnTheScreen();
  });

  it("sets recorded net worth against the estimate last in the closed drawer", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("history-hero");
    expect(screen.queryByTestId("history-forecast-body")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("history-details-toggle"));
    const ids = idsInOrder();
    expect(ids.indexOf("history-forecast-body")).toBeGreaterThan(ids.indexOf("history-debts"));
    // No account has a saved rate or payment, so all 8 stay flat at May (the default start, the
    // earliest within 12 months). May owned 3,160 + 6,280 + 9,190 + 307,000 + 90,600 = 416,230 and
    // owed 189,300 + 9,660 + 1,320 = 200,280: 215,950. October recorded 228,825: 12,875 above.
    expect(screen.getByTestId("history-forecast-body-note")).toHaveTextContent(
      "Your recorded net worth was £12,875 above the estimate in October 2026. 8 accounts stay flat because the estimate has no saved rate or payment it can use for them.",
    );
  });
});
