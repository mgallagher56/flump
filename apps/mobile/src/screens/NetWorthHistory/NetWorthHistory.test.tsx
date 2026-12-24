import { etagFor, UpsertSnapshotRequest } from "@flump/api-contract";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { CsvShareDeps } from "../../data/invoicingExport";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { HOMEOWNER, personaHousehold, RENTER } from "../../features/accounts/accountsTestData";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import type { Household } from "../../features/check-in/checkInTestData";
import { ShellContext } from "../../navigation/shell";
import { doubleTap } from "../../testing/doubleTap";
import { stringProp } from "../../testing/hostTree";
import { memoryCsvShare } from "../../testing/memoryCsvShare";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { styleOf } from "../../testing/pageLayout";
import { layOutScreen } from "../../testing/pageWidth";
import { refreshControl } from "../../testing/refresh";
import { NetWorthHistory } from "./NetWorthHistory";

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

async function history(api: ReturnType<typeof fakeApi>, csvShare?: CsvShareDeps) {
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
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("the home owner: £231,400, up £2,575 since October, the chart and £15,450 since May (acceptance 2)", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    // Today's 231,400, as the chart ends, less October's 228,825: the change Home shows too.
    expect(
      await screen.findByLabelText("Net worth, £231,400, up £2,575 since October"),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("history-hero-change-beside")).toHaveTextContent(
      "£2,575 since October",
    );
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
    // By hand: today 231,400 - October 228,825 = +2,575, the change beside net worth.
    expect(screen.getByTestId("history-hero-caption-working-body")).toHaveTextContent(
      /^How this is worked outToday, from your saved balances£231,400−In October 2026£228,825=Net worth change\+£2,575(?![\d.,])/,
    );
  });

  it("opens as the prototype: web's line, the one primary check-in above the hero once the chart shows, the chart section's tile", async () => {
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))));
    await screen.findByTestId("history-hero");
    expect(screen.getByTestId("history-description")).toHaveTextContent(
      "Your net worth is recorded once a month.",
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
    // Today 11,700 less October 11,235.
    expect(
      await screen.findByLabelText(
        "Net worth, £11,700, up £465 since October, Not counting your student loan.",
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
    expect(screen.getByText("+\u2060£35")).toBeOnTheScreen();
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

  it("one recorded month: net worth, and its change since", async () => {
    await history(
      fakeApi(
        routes(household([{ name: "Current account", type: "Current", balance: 900, oct: 800 }])),
      ),
    );
    expect(
      await screen.findByLabelText("Net worth, £900, up £100 since October"),
    ).toBeOnTheScreen();
  });

  it("only this month recorded: net worth, and that there is no earlier month", async () => {
    await history(
      fakeApi(
        routes(
          household([{ name: "Current account", type: "Current", balance: 900, nov: 900 }], {
            latestCompletedMonth: "2026-11",
            latestStartedMonth: "2026-11",
          }),
        ),
      ),
    );
    expect(
      await screen.findByLabelText("Net worth, £900, No earlier month to compare with yet."),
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

  it("no recorded month: No monthly balances yet, the check-in and earlier months in the app", async () => {
    const props = await history(
      fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
    );
    expect(
      await screen.findByRole("header", { name: "No monthly balances yet" }),
    ).toBeOnTheScreen();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Start monthly check-in" }));
    expect(props.onOpenCheckIn).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole("button", { name: "Add earlier months" }));
    expect(screen.getByRole("header", { name: "Add an earlier month" })).toBeOnTheScreen();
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

const EARLIER_SEEDS = [
  { name: "Current account", type: "Current" as const, balance: 900, sep: 700, oct: 800 },
  { name: "Credit card", type: "Credit Card" as const, balance: -500, sep: -300, oct: -400 },
];
const noop = () => undefined;
const TOTALS = { sep: 700 - 300, oct: 800 - 400 };

function flump(h: Household, put: () => Promise<void> | undefined = noop) {
  const store = (month: string) => async (body: unknown) => {
    const sent = UpsertSnapshotRequest.parse(body);
    await put();
    const [year = 0, monthNumber = 0] = month.split("-").map(Number);
    const values = sent.values.map(({ accountId, value }) => {
      const debt = accountId === h.idOf("Credit card");
      return { accountId, value: debt ? -Math.abs(value) : value };
    });
    for (const { accountId, value } of values) {
      const row = h.details.find(
        (d) => d.accountId === accountId && d.year === year && d.month === monthNumber,
      );
      const kept = { value, updatedAt: "2026-11-20T12:00:01.000Z" };
      if (row) {
        Object.assign(row, kept);
      } else {
        h.details.push({
          ...kept,
          id: 100 + h.details.length,
          userId: h.profile.userId,
          asOfDate: `${month}-28`,
          source: "manual",
          importBatchId: null,
          accountId,
          year,
          month: monthNumber,
        });
      }
    }
    return {
      month,
      completed: false,
      values: values.map((v) => ({ ...v, asOfDate: `${month}-28`, source: "manual" })),
    };
  };
  return fakeApi({
    ...routes(h),
    "PUT /snapshots/2026-08": store("2026-08"),
    "PUT /snapshots/2026-10": store("2026-10"),
  });
}

const puts = (api: ReturnType<typeof fakeApi>) => api.calls.filter((c) => c.method === "PUT");
const field = (name: string) => screen.getByLabelText(name);
const press = (id: string) => userEvent.setup().press(screen.getByTestId(id));

async function openForm() {
  await userEvent.setup().press(await screen.findByTestId("history-add-earlier"));
  expect(screen.getByRole("header", { name: "Balances for August 2026" })).toBeOnTheScreen();
}

async function type(name: string, text: string) {
  await fireEvent.changeText(field(name), text);
}

const back = () => fireEvent(screen.getByTestId("history-earlier-sheet"), "requestClose");
const look = async (name: string) => {
  await fireEvent.press(screen.getByTestId("earlier-month-month"));
  await fireEvent.press(screen.getByRole("radio", { name }));
};

describe("NetWorthHistory: adding an earlier month", () => {
  afterEach(() => jest.restoreAllMocks());

  it("records the month: what is owed goes as typed, the page counts it against, and every read of balances is stale", async () => {
    const h = household(EARLIER_SEEDS);
    const api = flump(h);
    const queryClient = await openHistory(api);
    queryClient.setQueryData(queryKeys.householdRetirement(), {});
    queryClient.setQueryData(queryKeys.householdBudget(), {});
    expect(await screen.findByTestId("history-few-months")).toBeOnTheScreen();
    await openForm();
    await type("Current account: balance", "1,000.50");
    await type("Credit card: amount owed", "250");
    expect(screen.getByTestId("earlier-month-ready")).toHaveTextContent(
      "2 of 2 balances ready to save.",
    );
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toHaveTextContent(
      "Balances saved for August 2026. Now showing July 2026.",
    );
    expect(screen.getByRole("header", { name: "Balances for July 2026" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Done" })).toBeOnTheScreen();
    await press("earlier-month-cancel");
    expect(screen.queryByTestId("earlier-month")).toBeNull();
    expect(puts(api)).toEqual([
      {
        method: "PUT",
        path: "/snapshots/2026-08",
        ifNoneMatch: "*",
        body: {
          values: [
            { accountId: h.idOf("Current account"), value: 1000.5 },
            { accountId: h.idOf("Credit card"), value: 250 },
          ],
        },
      },
    ]);
    // By hand: August 1,000.50 - 250 = 750.50.
    await userEvent.setup().press(await screen.findByTestId("history-data-toggle"));
    expect(screen.getByTestId("history-months-row-2026-08").props.accessibilityLabel).toBe(
      "August 2026, £751, Recorded",
    );
    expect(screen.getByTestId("history-months-row-2026-09").props.accessibilityLabel).toBe(
      `September 2026, £${TOTALS.sep}, Recorded`,
    );
    expect(screen.getByTestId("history-chart")).toBeOnTheScreen();
    for (const path of ["/accounts", "/account-details", "/snapshots/check-ins"]) {
      expect(api.calls.filter((c) => c.method === "GET" && c.path === path)).toHaveLength(2);
    }
    expect(queryClient.getQueryState(queryKeys.householdRetirement())?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(queryKeys.householdBudget())?.isInvalidated).toBe(true);
  });

  it("a second press while it saves sends nothing more, and the form cannot be closed", async () => {
    let answer: () => void = noop;
    const api = flump(
      household(EARLIER_SEEDS),
      () =>
        new Promise((done) => {
          answer = done;
        }),
    );
    await openHistory(api);
    await openForm();
    await type("Current account: balance", "10");
    await doubleTap(screen.getByTestId("earlier-month-save"));
    expect(puts(api)).toHaveLength(1);
    await press("earlier-month-cancel");
    await fireEvent(screen.getByTestId("history-earlier-sheet"), "requestClose");
    expect(screen.getByTestId("earlier-month")).toBeOnTheScreen();
    await act(async () => answer());
    expect(await screen.findByTestId("earlier-month-saved")).toBeOnTheScreen();
    expect(puts(api)).toHaveLength(1);
  });

  it.each([
    [
      "refused",
      () => fail("client", 400, "validation_failed"),
      "We could not save your balances. Nothing has changed. Try again.",
    ],
    [
      "a fault that may have saved",
      () => fail("server", 500),
      "That did not work because of a problem on our side. Try again in a moment.",
    ],
  ])("%s: what was typed stays, and trying again saves it", async (_name, refuse, words) => {
    let failing = true;
    const h = household(EARLIER_SEEDS);
    const api = flump(h, () => (failing ? refuse() : undefined));
    await openHistory(api);
    await openForm();
    await type("Current account: balance", "1000");
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-alert")).toHaveTextContent(words);
    expect(field("Current account: balance").props.value).toBe("1000");
    expect(screen.queryByTestId("earlier-month-saved")).toBeNull();
    failing = false;
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toBeOnTheScreen();
    expect(puts(api).map((c) => c.body)).toEqual([
      { values: [{ accountId: h.idOf("Current account"), value: 1000 }] },
      { values: [{ accountId: h.idOf("Current account"), value: 1000 }] },
    ]);
  });

  it("a month the account's bank now fills in: says the account changed and keeps what was typed", async () => {
    await openHistory(flump(household(EARLIER_SEEDS), () => fail("client", 409, "conflict")));
    await openForm();
    await type("Current account: balance", "1000");
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-alert")).toHaveTextContent(
      "We did not save these balances. An account has changed since you opened this page. The latest version is now loaded. Check it and save again.",
    );
    expect(field("Current account: balance").props.value).toBe("1000");
  });

  it("changed on another device: says so, keeps what was typed beside the figure saved there, and saves over it when asked", async () => {
    const h = household(EARLIER_SEEDS);
    const october = h.details.find(
      (d) => d.accountId === h.idOf("Current account") && d.month === 10,
    );
    const read = etagFor(NOW().toISOString());
    const elsewhere = "2026-11-20T12:30:00.000Z";
    let refused = false;
    const api = flump(h, () => {
      if (!refused) {
        refused = true;
        Object.assign(october ?? {}, { value: 850, updatedAt: elsewhere });
        return fail("client", 412, "stale_version");
      }
      return Promise.resolve();
    });
    await openHistory(api);
    await openForm();
    await press("earlier-month-month");
    await userEvent.setup().press(screen.getByRole("radio", { name: "October" }));
    expect(screen.getByTestId("earlier-month-recorded")).toHaveTextContent(
      "October 2026 already has balances. Saving replaces the ones shown.",
    );
    await type("Current account: balance", "1200");
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-alert")).toHaveTextContent(
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    );
    expect(field("Current account: balance").props.value).toBe("1200");
    expect(await screen.findByText("Recorded for October 2026: £850.00")).toBeOnTheScreen();
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toBeOnTheScreen();
    expect(puts(api).map((c) => c.ifMatch)).toEqual([read, `${etagFor(elsewhere)}, ${read}`]);
    expect(october?.value).toBe(1200);
  });

  it("a balance recorded for the month on another device while typing: says so and sends nothing until asked again", async () => {
    const h = household(EARLIER_SEEDS);
    const account = h.idOf("Current account");
    const api = flump(h);
    const queryClient = await openHistory(api);
    await openForm();
    await type("Current account: balance", "1000");
    const template = h.details.find((d) => d.accountId === account);
    const elsewhere = "2026-11-20T12:30:00.000Z";
    if (template) {
      h.details.push({ ...template, id: 900, month: 8, value: 850, updatedAt: elsewhere });
    }
    await act(async () => queryClient.invalidateQueries());
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-alert")).toHaveTextContent(
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    );
    expect(puts(api)).toEqual([]);
    expect(field("Current account: balance").props.value).toBe("1000");
    expect(screen.getByText("Recorded for August 2026: £850.00")).toBeOnTheScreen();
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toBeOnTheScreen();
    expect(puts(api).map((c) => c.ifMatch)).toEqual([etagFor(elsewhere)]);
  });

  it("recorded on another device since the page was read: says it read none, is refused, and saves over it only when asked", async () => {
    const h = household(EARLIER_SEEDS);
    const account = h.idOf("Current account");
    const elsewhere = "2026-11-20T12:30:00.000Z";
    let refused = false;
    const api = flump(h, () => {
      if (!refused) {
        refused = true;
        const template = h.details.find((d) => d.accountId === account);
        if (template) {
          h.details.push({ ...template, id: 900, month: 8, value: 850, updatedAt: elsewhere });
        }
        return fail("client", 412, "precondition_failed");
      }
      return Promise.resolve();
    });
    await openHistory(api);
    await openForm();
    await type("Current account: balance", "1000");
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-alert")).toHaveTextContent(
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    );
    expect(field("Current account: balance").props.value).toBe("1000");
    expect(await screen.findByText("Recorded for August 2026: £850.00")).toBeOnTheScreen();
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toBeOnTheScreen();
    expect(puts(api).map(({ ifMatch, ifNoneMatch }) => ifMatch ?? ifNoneMatch)).toEqual([
      "*",
      etagFor(elsewhere),
    ]);
  });

  it("back in the month just saved: shows it, and saves a correction over it", async () => {
    const h = household(EARLIER_SEEDS);
    const api = flump(h);
    await openHistory(api);
    await openForm();
    await type("Current account: balance", "1000");
    await press("earlier-month-save");
    await screen.findByTestId("earlier-month-saved");
    await press("earlier-month-month");
    await userEvent.setup().press(screen.getByRole("radio", { name: "August" }));
    expect(screen.queryByTestId("earlier-month-saved")).toBeNull();
    expect(field("Current account: balance").props.value).toBe("1,000");
    await type("Current account: balance", "1100");
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toBeOnTheScreen();
    expect(puts(api).map((c) => c.ifMatch)).toEqual([
      undefined,
      etagFor("2026-11-20T12:00:01.000Z"),
    ]);
  });

  it("saved, but the answer was lost: trying again saves the same figure, with no word of a change elsewhere", async () => {
    const h = household(EARLIER_SEEDS);
    const account = h.idOf("Current account");
    const landed = "2026-11-20T12:30:00.000Z";
    let lost = true;
    const api = flump(h, () => {
      const template = h.details.find((d) => d.accountId === account);
      if (lost && template) {
        lost = false;
        h.details.push({ ...template, id: 900, month: 8, value: 1000, updatedAt: landed });
        return fail("server", 500);
      }
      return Promise.resolve();
    });
    const queryClient = await openHistory(api);
    await openForm();
    await type("Current account: balance", "1000");
    await press("earlier-month-save");
    await screen.findByTestId("earlier-month-alert");
    await waitFor(() =>
      expect(queryClient.getQueryData(queryKeys.accountDetails())).toContainEqual(
        expect.objectContaining({ month: 8, value: 1000, updatedAt: landed }),
      ),
    );
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toBeOnTheScreen();
    expect(puts(api).map(({ ifMatch, ifNoneMatch }) => ifMatch ?? ifNoneMatch)).toEqual([
      "*",
      etagFor(landed),
    ]);
  });

  it("a second save of the month before it is read again goes behind a fresh read, so another device's figure is asked about", async () => {
    const h = household(EARLIER_SEEDS);
    const [account, card] = [h.idOf("Current account"), h.idOf("Credit card")];
    const phone = memoryOutboxDevice();
    const api = flump(h);
    const queryClient = await openHistory(api, { phone, offline: false });
    await openForm();
    const template = h.details.find((d) => d.accountId === card);
    // As the first save leaves the month: the figure shown, its version not read yet.
    await act(async () =>
      queryClient.setQueryData(queryKeys.accountDetails(), [
        ...h.details,
        { accountId: account, year: 2026, month: 8, value: 1000 },
      ]),
    );
    expect(await screen.findByDisplayValue("1,000")).toBeOnTheScreen();
    if (template) {
      h.details.push({ ...template, id: 901, month: 8, value: -75 });
    }
    await type("Credit card: amount owed", "250");
    await press("earlier-month-save");
    await waitFor(() =>
      expect(phone.saved()[0]?.check).toMatchObject({ reason: "clash", theirs: { [card]: -75 } }),
    );
    expect(puts(api)).toEqual([]);
  });

  it("a figure deleted on another device while typing over it: says so, and is not put back unasked", async () => {
    const h = household(EARLIER_SEEDS);
    const api = flump(h);
    const queryClient = await openHistory(api);
    await openForm();
    await look("October");
    await type("Current account: balance", "1200");
    const gone = (d: (typeof h.details)[number]) =>
      d.accountId === h.idOf("Current account") && d.month === 10;
    await act(async () =>
      queryClient.setQueryData(
        queryKeys.accountDetails(),
        h.details.filter((d) => !gone(d)),
      ),
    );
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-alert")).toHaveTextContent(
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    );
    expect(puts(api)).toEqual([]);
  });

  it("saved twice before the month is read again: the second is sent behind a fresh read and said as saved", async () => {
    const h = household(EARLIER_SEEDS);
    const account = h.idOf("Current account");
    const api = flump(h);
    const queryClient = await openHistory(api, { phone: memoryOutboxDevice(), offline: false });
    await openForm();
    const template = h.details.find((d) => d.accountId === account);
    if (template) {
      h.details.push({ ...template, id: 902, month: 8, value: 1000 });
    }
    await act(async () =>
      queryClient.setQueryData(queryKeys.accountDetails(), [
        ...h.details.filter((d) => d.id !== 902),
        { accountId: account, year: 2026, month: 8, value: 1000 },
      ]),
    );
    expect(await screen.findByDisplayValue("1,000")).toBeOnTheScreen();
    await type("Current account: balance", "1100");
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toHaveTextContent(
      "Balances saved for August 2026. Now showing July 2026.",
    );
    expect(puts(api).map((c) => c.ifMatch)).toEqual([etagFor(NOW().toISOString())]);
  });

  it("Android's Back asks about what is typed, not about a month looked at or once all is saved", async () => {
    await openHistory(flump(household(EARLIER_SEEDS)));
    const keepEditing = async () => {
      await back();
      await fireEvent.press(screen.getByText("Keep editing"));
      expect(screen.getByTestId("earlier-month")).toBeOnTheScreen();
    };
    await openForm();
    jest.replaceProperty(Platform, "OS", "android");
    await type("Current account: balance", "1000");
    await keepEditing();
    await look("October");
    await type("Current account: balance", "1200");
    await fireEvent.press(screen.getByTestId("earlier-month-save"));
    await screen.findByTestId("earlier-month-saved");
    // August's figure is still not saved.
    await keepEditing();
    await look("August");
    await fireEvent.press(screen.getByTestId("earlier-month-save"));
    await screen.findByTestId("earlier-month-saved");
    await look("June");
    await back();
    expect(screen.queryByTestId("earlier-month")).toBeNull();
  });

  it("Android's Back closes the form with nothing sent", async () => {
    const api = flump(household(EARLIER_SEEDS));
    await openHistory(api);
    await openForm();
    await fireEvent(screen.getByTestId("history-earlier-sheet"), "requestClose");
    expect(screen.queryByTestId("earlier-month")).toBeNull();
    expect(puts(api)).toEqual([]);
  });

  it("offline, with a newer figure already on the phone: says so and keeps nothing to send", async () => {
    const h = household(EARLIER_SEEDS);
    const account = h.idOf("Current account");
    const phone = memoryOutboxDevice();
    const queryClient = await openHistory(flump(h), { phone, offline: true });
    await openForm();
    await type("Current account: balance", "1000");
    const newer = h.details
      .filter((d) => d.accountId === account && d.month === 10)
      .map((d) => ({ ...d, id: 900, month: 8, value: 850 }));
    await act(async () =>
      queryClient.setQueryData(queryKeys.accountDetails(), [...h.details, ...newer]),
    );
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-alert")).toHaveTextContent(
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    );
    expect(phone.saved()).toEqual([]);
  });

  it("offline: kept on the phone as Flump stores it, shown at once, and nothing is sent", async () => {
    const h = household(EARLIER_SEEDS);
    const api = flump(h);
    const phone = memoryOutboxDevice();
    await openHistory(api, { phone, offline: true });
    await openForm();
    expect(screen.getByTestId("earlier-month-later")).toHaveTextContent(
      "You are offline. Saving keeps this change on your phone and sends it when you reconnect.",
    );
    await type("Current account: balance", "1000");
    await type("Credit card: amount owed", "250");
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toHaveTextContent(
      "August 2026: Saved on this phone. It is sent once Flump can be reached. Now showing July 2026.",
    );
    expect(puts(api)).toEqual([]);
    expect(phone.saved()).toMatchObject([
      {
        kind: "checkIn.save",
        target: "check-in-2026-08",
        body: { [h.idOf("Current account")]: 1000, [h.idOf("Credit card")]: -250 },
        base: { [h.idOf("Current account")]: null, [h.idOf("Credit card")]: null },
        version: null,
      },
    ]);
    expect(Object.keys(phone.saved()[0]?.body ?? {})).toHaveLength(2);
    await press("earlier-month-cancel");
    await userEvent.setup().press(screen.getByTestId("history-data-toggle"));
    expect(screen.getByTestId("history-months-row-2026-08").props.accessibilityLabel).toBe(
      "August 2026, £750, Recorded",
    );
  });

  it("Flump cannot be reached with the network up: kept on the phone too", async () => {
    const h = household(EARLIER_SEEDS);
    const phone = memoryOutboxDevice();
    await openHistory(
      flump(h, () => fail("unavailable")),
      { phone, offline: false },
    );
    await openForm();
    await type("Current account: balance", "1000");
    await press("earlier-month-save");
    expect(await screen.findByTestId("earlier-month-saved")).toHaveTextContent(
      "August 2026: Saved on this phone. It is sent once Flump can be reached. Now showing July 2026.",
    );
    expect(phone.saved()).toMatchObject([
      { target: "check-in-2026-08", body: { [h.idOf("Current account")]: 1000 } },
    ]);
  });
});

async function openHistory(
  api: ReturnType<typeof fakeApi>,
  keeping?: { phone: ReturnType<typeof memoryOutboxDevice>; offline: boolean },
) {
  const queryClient = testQueryClient();
  const page = (
    <NetWorthHistory
      onSignOut={noop}
      onOpenCheckIn={noop}
      onAddAccount={noop}
      onOpenYourYear={noop}
      marketingOrigin="https://m.test.invalid"
      now={NOW}
    />
  );
  const { ui } = withApi(
    keeping ? (
      <OutboxProvider
        device={keeping.phone.device}
        api={keeping.offline ? null : api.client}
        queryClient={queryClient}
        offline={keeping.offline}
      >
        <ShellContext.Provider
          value={{
            offline: keeping.offline,
            signOut: noop,
            retry: noop,
            marketingOrigin: "https://m.test.invalid",
            webAppOrigin: null,
          }}
        >
          {page}
        </ShellContext.Provider>
      </OutboxProvider>
    ) : (
      page
    ),
    api.client,
    queryClient,
  );
  await render(ui);
  await screen.findByTestId("history-hero");
  return queryClient;
}

describe("NetWorthHistory: E30 v2 on the phone", () => {
  it("shares the months as web's spreadsheet, made on the phone by the engine", async () => {
    const { deps, shared } = memoryCsvShare();
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))), deps);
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
    await history(fakeApi(routes(personaHousehold(HOMEOWNER))), deps);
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
