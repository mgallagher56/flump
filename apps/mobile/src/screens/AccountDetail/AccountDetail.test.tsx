import { randomUUID } from "node:crypto";
import { UpdateAccountRequest } from "@flump/api-contract";
import type { AccountGoalDto } from "@flump/api-contract";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, Alert, Linking, ScrollView } from "react-native";
import { Button } from "../../components/Button/Button";
import { Text } from "../../components/Text/Text";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useAccountWrites } from "../../data/accountWrites";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { QueuedEdit } from "../../data/outbox";
import { OutboxProvider } from "../../data/OutboxProvider";
import { memorySectionOpenStore } from "../../device/sectionOpen";
import type { SectionOpenStore } from "../../device/sectionOpen";
import { HOMEOWNER, personaHousehold } from "../../features/accounts/accountsTestData";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { stringProp } from "../../testing/hostTree";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { refreshControl } from "../../testing/refresh";
import { SectionOpenProvider } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { AccountDetail } from "./AccountDetail";

const RETURN_HEADING = "Estimated return from your recorded balances";

async function detail(
  api: ReturnType<typeof fakeApi>,
  id: string,
  sections: SectionOpenStore = memorySectionOpenStore(),
  { atPayoffGoal = false }: { atPayoffGoal?: boolean } = {},
) {
  const props = {
    onSignOut: jest.fn(),
    onBackToAccounts: jest.fn(),
    onEdit: jest.fn(),
    onOpenOwnerPage: jest.fn(),
  };
  const { ui } = withApi(
    <AccountDetail
      {...props}
      id={id}
      atPayoffGoal={atPayoffGoal}
      marketingOrigin="https://m.test.invalid"
      header={(title) => <Text testID="header-title">{title}</Text>}
      now={NOW}
    />,
    api.client,
  );
  await render(<SectionOpenProvider store={sections}>{ui}</SectionOpenProvider>);
  return props;
}

/** Presses "Balance history", open from the start: the first press closes it. */
const toggleHistory = () =>
  userEvent.setup().press(screen.getByRole("button", { name: "Balance history" }));

/** A saved goal as the backend answers it, on the given account. */
const goalDto = (accountId: string, extra: Partial<AccountGoalDto> = {}): AccountGoalDto => ({
  id: randomUUID(),
  accountId,
  label: "Holiday",
  targetAmount: 10_000,
  targetDate: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...extra,
});

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

// The first render in a file loads and transforms React Native's components and the engine, which
// on a cold CI cache took more than the first test's 5 s (as CheckIn, run 45850948864). Rendered
// once here, with its own time, each test's 5 s covers only its own work.
beforeAll(async () => {
  const h = household();
  await detail(fakeApi(routes(h)), h.idOf("Mortgage"));
  await screen.findByTestId("account-detail-hero");
  screen.unmount();
}, 30_000);

describe("AccountDetail", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("the home owner's mortgage: amount owed, dated, its chart summary and every month", async () => {
    const h = personaHousehold(HOMEOWNER);
    await detail(fakeApi(routes(h)), h.idOf("Residential mortgage"));
    // The latest month is October, not this month: "As of October".
    expect(await screen.findByLabelText("Amount owed, £186,000, As of October")).toBeOnTheScreen();
    expect(screen.getByTestId("header-title")).toHaveTextContent("Residential mortgage");
    expect(screen.getByText("This account's balance each month, as recorded.")).toBeOnTheScreen();
    // May 189,300 to November's saved 186,000: down 3,300.
    expect(
      screen.getByTestId("account-chart-summary", { includeHiddenElements: true }),
    ).toHaveTextContent(
      "Down £3,300 since May 2026. The open dot is this month's saved balance, not yet recorded.",
    );
    // The months sit behind "Show data", closed until pressed.
    expect(screen.queryByTestId("account-months-row-2026-5")).toBeNull();
    expect(screen.getByText("Show data")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("account-data-toggle"));
    expect(screen.getByText("Hide data")).toBeOnTheScreen();
    expect(screen.getByTestId("account-months-row-2026-5").props.accessibilityLabel).toBe(
      "May 2026, £189,300, Recorded",
    );
    expect(screen.getByTestId("account-months-row-2026-11").props.accessibilityLabel).toBe(
      "November 2026, £186,000, Saved balance",
    );
    // The chart is one image named as web's figure: its title, then its summary.
    // Laid out, its line draws in once per visit.
    await act(async () =>
      fireEvent(screen.getByTestId("account-chart"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 120 } },
      }),
    );
    expect(screen.getByTestId("account-chart-draw", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId("account-chart").props.accessibilityLabel).toBe(
      "Residential mortgage balance history. Down £3,300 since May 2026. The open dot is this month's saved balance, not yet recorded.",
    );
    // Web's end label: the last point's figure.
    expect(
      screen.getByTestId("account-chart-end-label", { includeHiddenElements: true }),
    ).toHaveTextContent("£186,000");
  });

  it("a month with no balance recorded reads Carried forward, and the summary says what the dots mean", async () => {
    const h = personaHousehold(HOMEOWNER);
    h.details = h.details.filter((row) => Number(row.month) !== 7);
    await detail(fakeApi(routes(h)), h.idOf("Residential mortgage"));
    await screen.findByTestId("account-detail-hero");
    expect(
      screen.getByTestId("account-chart-summary", { includeHiddenElements: true }),
    ).toHaveTextContent(
      "Down £3,300 since May 2026. Filled dots mark months with a recorded balance. The open dot is this month's saved balance, not yet recorded.",
    );
    await userEvent.setup().press(screen.getByTestId("account-data-toggle"));
    // June's 188,750 stands for July.
    expect(screen.getByTestId("account-months-row-2026-7").props.accessibilityLabel).toBe(
      "July 2026, £188,750, Carried forward",
    );
  });

  it("Edit sits beside Update balance, under the figure, as web's", async () => {
    const h = personaHousehold(HOMEOWNER);
    await detail(fakeApi(routes(h)), h.idOf("Residential mortgage"));
    await screen.findByTestId("account-detail-hero");
    const ids: Array<string> = [];
    const walk = (node: { props?: { testID?: string }; children?: Array<unknown> } | string) => {
      if (typeof node === "string") {
        return;
      }
      if (node.props?.testID) {
        ids.push(node.props.testID);
      }
      for (const child of node.children ?? []) {
        walk(child as typeof node);
      }
    };
    walk(screen.toJSON() as never);
    const order = ["account-detail-hero", "quick-balance-open", "account-edit", "account-facts"];
    expect(ids.filter((id) => order.includes(id))).toEqual(order);
  });

  it("lists the account's saved details: its type, rate and monthly amount", async () => {
    const h = household([{ name: "Barclaycard", type: "Credit Card", balance: -1200, nov: -1200 }]);
    await detail(fakeApi(routes(h)), h.idOf("Barclaycard"));
    const facts = within(await screen.findByTestId("account-facts"));
    expect(facts.getByLabelText("Type, Credit card")).toBeOnTheScreen();
    expect(facts.getByLabelText("Interest rate (APR), Not set")).toBeOnTheScreen();
    expect(facts.getByLabelText("Minimum payment each month, Not set")).toBeOnTheScreen();
  });

  it("the hero agrees with the list row; a saving reads Current balance", async () => {
    const h = personaHousehold(HOMEOWNER);
    await detail(fakeApi(routes(h)), h.idOf("Cash ISA"));
    expect(
      await screen.findByLabelText("Current balance, £10,000, As of October"),
    ).toBeOnTheScreen();
  });

  it("a joint account: the share, then the whole beside it; the history says it is the whole", async () => {
    const h = household([
      {
        name: "Residential mortgage",
        type: "Mortgage",
        balance: -200_000,
        oct: -200_400,
        nov: -200_000,
        ownership: "joint",
        sharePercent: 50,
      },
    ]);
    await detail(fakeApi(routes(h)), h.idOf("Residential mortgage"));
    // Recorded this month, so no date line. Half of 200,000 is 100,000.
    expect(
      await screen.findByLabelText(
        "Amount owed, £100,000, Your 50% share. The whole amount owed is £200,000.",
      ),
    ).toBeOnTheScreen();
    // Shown on screen, but a screen reader hears it once, in the chart's name below.
    expect(
      screen.getByText("The whole amount owed each month, as recorded. Your share is 50% of it.", {
        includeHiddenElements: true,
      }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByText("The whole amount owed each month, as recorded. Your share is 50% of it."),
    ).toBeNull();
    expect(screen.queryByTestId("account-chart-summary")).toBeNull();
    // October 200,400 to November 200,000.
    expect(
      screen.getByTestId("account-chart-summary", { includeHiddenElements: true }),
    ).toHaveTextContent("Down £400 since October 2026.");
    // The chart's text alternative says it is the whole, as the description does.
    expect(screen.getByTestId("account-chart").props.accessibilityLabel).toBe(
      "Residential mortgage balance history. The whole amount owed each month, as recorded. Your share is 50% of it. Down £400 since October 2026.",
    );
    expect(
      screen.getByTestId("account-chart-end-label", { includeHiddenElements: true }),
    ).toHaveTextContent("£200,000");
  });

  it("says a child's money is not in net worth, not that a choice left it out", async () => {
    const h = household([{ name: "For Sam", type: "Saving", balance: 900, childMoney: true }]);
    await detail(fakeApi(routes(h)), h.idOf("For Sam"));
    expect(
      await screen.findByLabelText(/This is a child's money, so it is not in your net worth\./),
    ).toBeOnTheScreen();
  });

  it("a calculated month and a student loan left out say so under the hero", async () => {
    const h = household([
      {
        name: "Student loan",
        type: "Student Loan",
        balance: -38_500,
        oct: -38_620,
        sources: { 10: "calculated" },
      },
    ]);
    await detail(fakeApi(routes(h)), h.idOf("Student loan"));
    expect(
      await screen.findByLabelText(
        "Amount owed, £38,500, Calculated for October. Not counted in your net worth.",
      ),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("account-data-toggle"));
    expect(screen.getByTestId("account-months-row-2026-10").props.accessibilityLabel).toBe(
      "October 2026, £38,620, Calculated",
    );
  });

  it("no months: No balance history yet, and no chart", async () => {
    const h = household([{ name: "Current account", type: "Current", balance: 900 }]);
    await detail(fakeApi(routes(h)), h.idOf("Current account"));
    expect(
      await screen.findByLabelText("Current balance, £900, No monthly balances recorded yet"),
    ).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "No balance history yet" })).toBeOnTheScreen();
    expect(screen.queryByTestId("account-chart", { includeHiddenElements: true })).toBeNull();
    // Web's HistorySection keeps its header and line over the empty state, which never collapses.
    expect(screen.getByRole("header", { name: "Balance history" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Balance history" })).toBeNull();
    expect(screen.getByTestId("account-history-description")).toHaveTextContent(
      "This account's balance each month, as recorded.",
    );
  });

  it("the history section opens with web's History tile, hidden from a screen reader", async () => {
    const h = personaHousehold(HOMEOWNER);
    await detail(fakeApi(routes(h)), h.idOf("Residential mortgage"));
    await screen.findByTestId("account-detail-hero");
    expect(
      screen.getByTestId("account-history-tile", { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByTestId("account-history-tile")).toBeNull();
    // With months recorded, the title is the section's show and hide control.
    expect(screen.getByRole("button", { name: "Balance history" })).toBeOnTheScreen();
  });

  it("with months recorded, history starts open, closes to how many, and is remembered on this phone", async () => {
    const h = personaHousehold(HOMEOWNER);
    const sections = memorySectionOpenStore();
    await detail(fakeApi(routes(h)), h.idOf("Residential mortgage"), sections);
    await screen.findByTestId("account-detail-hero");
    expect(screen.getByTestId("account-chart")).toBeOnTheScreen();
    await toggleHistory();
    const toggle = screen.getByRole("button", { name: "Balance history" });
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    // May to October recorded; November is the saved balance, not recorded: 6 months.
    expect(toggle.props.accessibilityHint).toBe("6 months recorded");
    expect(screen.queryByTestId("account-chart")).toBeNull();
    expect(sections.read("account.balance-history")).toBe(false);
    await screen.unmount();
    await detail(fakeApi(routes(h)), h.idOf("Residential mortgage"), sections);
    await screen.findByTestId("account-detail-hero");
    expect(
      screen.getByRole("button", { name: "Balance history" }).props.accessibilityState,
    ).toMatchObject({ expanded: false });
  });

  it("one month recorded reads 1 month recorded", async () => {
    const h = household([{ name: "Current account", type: "Current", balance: 900, nov: 900 }]);
    await detail(fakeApi(routes(h)), h.idOf("Current account"));
    await screen.findByTestId("account-detail-hero");
    await toggleHistory();
    expect(screen.getByRole("button", { name: "Balance history" }).props.accessibilityHint).toBe(
      "1 month recorded",
    );
  });

  it("one month: no chart yet, web's sentence, and the month", async () => {
    const h = household([{ name: "Current account", type: "Current", balance: 900, nov: 900 }]);
    await detail(fakeApi(routes(h)), h.idOf("Current account"));
    await screen.findByTestId("account-detail-hero");
    expect(
      screen.getByText("The chart appears once this account has more monthly balances."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("account-chart", { includeHiddenElements: true })).toBeNull();
  });

  it("Edit opens the app's edit form (S8)", async () => {
    const h = household();
    const props = await detail(fakeApi(routes(h)), h.idOf("Mortgage"));
    await userEvent.setup().press(await screen.findByRole("button", { name: "Edit" }));
    expect(props.onEdit).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("an investment account shows the return worked out from its recorded months", async () => {
    const h = household([
      { name: "GIA", type: "Investment", balance: 10_201, sep: 10_000, oct: 10_100, nov: 10_201 },
    ]);
    await detail(fakeApi(routes(h)), h.idOf("GIA"));
    expect(await screen.findByRole("header", { name: RETURN_HEADING })).toBeOnTheScreen();
    // 1% then 1%: 10,201 / 10,000 - 1 = 2.01%.
    expect(screen.getByLabelText("Overall, over 2 months, 2.0%")).toBeOnTheScreen();
  });

  it("a closed investment account leaves the £0 it closed at out of the return", async () => {
    const h = household([
      {
        name: "GIA",
        type: "Investment",
        balance: 0,
        months: { 8: 10_000 },
        sep: 10_100,
        oct: 10_201,
        nov: 0,
        closedOn: "2026-11-10",
      },
    ]);
    await detail(fakeApi(routes(h)), h.idOf("GIA"));
    // August to October as above, so 2.0%; November's £0 would be a month of -100%.
    expect(await screen.findByLabelText("Overall, over 2 months, 2.0%")).toBeOnTheScreen();
  });

  it.each(["Mortgage", "Easy access savings"])(
    "%s has no estimated return and sends nobody to the website",
    async (name) => {
      const h = household();
      await detail(fakeApi(routes(h)), h.idOf(name));
      await screen.findByTestId("account-detail-hero");
      expect(screen.queryByText(RETURN_HEADING)).toBeNull();
      expect(screen.queryByText(/website/)).toBeNull();
    },
  );

  it("the quick update saves a debt's amount owed as minus it, with If-Match (S8)", async () => {
    const h = household();
    const id = h.idOf("Mortgage");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => ({ id }) }));
    await detail(api, id);
    const user = userEvent.setup();
    await user.press(await screen.findByRole("button", { name: "Update amount owed" }));
    // By hand: £184,000 owed is stored as -184000.
    await user.clear(screen.getByTestId("quick-balance-value"));
    await user.type(screen.getByTestId("quick-balance-value"), "184000");
    await user.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    const patch = api.calls.find((c) => c.method === "PATCH");
    expect(patch).toEqual({
      method: "PATCH",
      path: `/accounts/${id}`,
      body: { balance: -184_000 },
      ifMatch: `"${NOW().toISOString()}"`,
    });
  });

  it("after a refused quick update, the next one sends the version read again", async () => {
    const h = household();
    const id = h.idOf("Mortgage");
    const NEWER = "2026-11-21T08:30:00.000Z";
    let version = NOW().toISOString();
    let tries = 0;
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () => h.accounts.map((a) => ({ ...a, updatedAt: version })),
        [`PATCH /accounts/${id}`]: () => {
          tries += 1;
          if (tries === 1) {
            version = NEWER;
            fail("client", 412);
          }
          return { id };
        },
      }),
    );
    await detail(api, id);
    const user = userEvent.setup();
    await user.press(await screen.findByRole("button", { name: "Update amount owed" }));
    await user.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    await screen.findByTestId("quick-balance-error");
    await user.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(api.calls.filter((c) => c.method === "PATCH").map((c) => c.ifMatch)).toEqual([
      `"${NOW().toISOString()}"`,
      `"${NEWER}"`,
    ]);
  });

  it("the page makes room for the keyboard, for the quick update (S8 device check)", async () => {
    const h = household();
    await detail(fakeApi(routes(h)), h.idOf("Mortgage"));
    await screen.findByTestId("account-detail-hero");
    const page = screen.getByTestId("account-detail");
    const scroller = (page.children[0] as { props: Record<string, unknown> } | undefined)?.props;
    expect(scroller?.keyboardShouldPersistTaps).toBe("handled");
  });

  it("a quick update at the backend's limit says so and sends nothing (S8 device check)", async () => {
    const h = household();
    const id = h.idOf("Mortgage");
    const api = fakeApi(routes(h));
    await detail(api, id);
    const user = userEvent.setup();
    await user.press(await screen.findByRole("button", { name: "Update amount owed" }));
    await user.clear(screen.getByTestId("quick-balance-value"));
    await user.type(screen.getByTestId("quick-balance-value"), "99999999999999");
    await user.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    // Under the field, as the edit form says it (one shared check), not in the save's alert.
    expect(await screen.findByText("Enter an amount below £10,000,000,000.")).toBeOnTheScreen();
    expect(screen.queryByTestId("quick-balance-error")).toBeNull();
    expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([]);
  });

  it("a minus amount owed in the quick update says so under the field, as the edit form does, and an earlier message goes (device re-check)", async () => {
    const h = household();
    const id = h.idOf("Mortgage");
    const api = fakeApi(routes(h));
    await detail(api, id);
    const user = userEvent.setup();
    await user.press(await screen.findByRole("button", { name: "Update amount owed" }));
    const field = screen.getByTestId("quick-balance-value");
    // First over the limit: its message shows.
    await user.clear(field);
    await user.type(field, "99999999999999");
    await user.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(screen.getByText("Enter an amount below £10,000,000,000.")).toBeOnTheScreen();
    // Then a minus: the limit message goes, and Save says what is wrong instead of greying out.
    await user.clear(field);
    await user.type(field, "-20");
    expect(screen.queryByText("Enter an amount below £10,000,000,000.")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(
      screen.getByText("An amount owed cannot be below £0. Enter it without a minus sign."),
    ).toBeOnTheScreen();
    expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([]);
  });

  it("a quick update refused with 412 says it changed somewhere else", async () => {
    const h = household();
    const id = h.idOf("Mortgage");
    await detail(fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => fail("client", 412) })), id);
    const user = userEvent.setup();
    await user.press(await screen.findByRole("button", { name: "Update amount owed" }));
    await user.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(await screen.findByTestId("quick-balance-error")).toHaveTextContent(
      /changed somewhere else/,
    );
  });

  it("a mortgage links to See your mortgage, the app's own page, as web's owner page link", async () => {
    const h = household();
    const props = await detail(fakeApi(routes(h)), h.idOf("Mortgage"));
    await userEvent.setup().press(await screen.findByRole("link", { name: "See your mortgage" }));
    expect(props.onOpenOwnerPage).toHaveBeenCalledWith("mortgage");
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(screen.queryByText("See your debts")).toBeNull();
  });

  it.each([
    ["Barclaycard", "Credit Card", -1200],
    ["Car loan", "Loan", -8400],
    ["Student loan", "Student Loan", -38_500],
  ] as const)(
    "%s (%s) links to See your debts, the app's own page",
    async (name, type, balance) => {
      const h = household([{ name, type, balance, nov: balance }]);
      const props = await detail(fakeApi(routes(h)), h.idOf(name));
      await userEvent.setup().press(await screen.findByRole("link", { name: "See your debts" }));
      expect(props.onOpenOwnerPage).toHaveBeenCalledWith("debts");
    },
  );

  it("a saving has no owner page link", async () => {
    const h = personaHousehold(HOMEOWNER);
    await detail(fakeApi(routes(h)), h.idOf("Cash ISA"));
    expect(await screen.findByTestId("account-detail-hero")).toBeOnTheScreen();
    expect(screen.queryByTestId("account-owner-page")).toBeNull();
  });

  it("an unknown id: We cannot find that account, with Back to accounts", async () => {
    const props = await detail(fakeApi(routes(household())), "not-an-account");
    expect(await screen.findByText("We cannot find that account.")).toBeOnTheScreen();
    expect(screen.getByTestId("account-not-found-card")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Back to accounts" }));
    expect(props.onBackToAccounts).toHaveBeenCalledTimes(1);
  });

  it("loading: nothing for 200 ms, then blocks that stay 400 ms", async () => {
    let answer: (value: unknown) => void = () => {};
    const h = household();
    await detail(
      fakeApi(
        routes(h, {
          "GET /account-details": () =>
            new Promise((resolve) => {
              answer = resolve;
            }),
        }),
      ),
      h.idOf("Mortgage"),
    );
    await act(async () => jest.advanceTimersByTimeAsync(199));
    expect(screen.queryByTestId("account-detail-loading")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.getByLabelText("Loading this account")).toBeOnTheScreen();
    await act(async () => {
      answer(h.details);
      await jest.advanceTimersByTimeAsync(399);
    });
    expect(screen.getByTestId("account-detail-loading")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.getByTestId("account-detail-hero")).toBeOnTheScreen();
  });

  it("unavailable: could not load with Try again, never not found or £0", async () => {
    const h = household();
    await detail(
      fakeApi(routes(h, { "GET /accounts": () => fail("unavailable", 503) })),
      h.idOf("Mortgage"),
    );
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
    expect(screen.queryByText("We cannot find that account.")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("out of step: a month without its value, never the connection", async () => {
    const h = household();
    const { value: _v, ...noValue } = h.details[0] as (typeof h.details)[number];
    await detail(
      fakeApi(routes(h, { "GET /account-details": () => [noValue, ...h.details.slice(1)] })),
      h.idOf("Mortgage"),
    );
    expect(await screen.findByText(/did not understand Flump's answer/)).toBeOnTheScreen();
    expect(screen.queryByText(/connection/)).toBeNull();
  });

  it("terms not agreed, and not set up, show their own screens", async () => {
    const h = household();
    await detail(
      fakeApi({
        ...routes(h),
        "GET /accounts": () => fail("forbidden", 403, "terms_not_accepted"),
      }),
      h.idOf("Mortgage"),
    );
    expect(
      await screen.findByRole("header", {
        name: "Please check our terms and privacy notice",
      }),
    ).toBeOnTheScreen();
  });

  it("not set up: the way to set up, not an account", async () => {
    const h = household();
    await detail(
      fakeApi({ ...routes(h), "GET /user-profile": () => undefined }),
      h.idOf("Mortgage"),
    );
    expect(
      await screen.findByRole("header", { name: "Finish setting up Flump" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("We cannot find that account.")).toBeNull();
  });

  it("pull to refresh keeps the account on screen", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    await detail(api, h.idOf("Mortgage"));
    expect(await screen.findByTestId("account-detail-hero")).toBeOnTheScreen();
    await settle();
    await act(async () => {
      await refreshControl()?.onRefresh();
    });
    // The four check-in reads and the goals, read once and again on the pull; and, once each, what is
    // open and the household, for the question before closing the account.
    expect(api.request).toHaveBeenCalledTimes(12);
    for (const path of ["/features", "/household"]) {
      expect(api.calls.filter((c) => c.path === path)).toHaveLength(1);
    }
    expect(screen.getByTestId("account-detail-hero")).toBeOnTheScreen();
  });

  describe("goals", () => {
    it("a savings account shows its own goals and offers Add a goal", async () => {
      const h = household();
      const other = goalDto(h.idOf("Stocks and shares ISA"), { label: "Elsewhere" });
      const goals = [goalDto(h.idOf("Easy access savings")), other];
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })),
        h.idOf("Easy access savings"),
      );
      expect(await screen.findByRole("header", { name: "Your goals" })).toBeOnTheScreen();
      expect(await screen.findByText("£8,200 of £10,000 saved.")).toBeOnTheScreen();
      // By hand: savings £8,200 + £15,500 = £23,700; less £10,000 is £13,700.
      expect(
        screen.getByText("Spent today, it would leave your savings at £13,700."),
      ).toBeOnTheScreen();
      expect(screen.queryByText("Elsewhere")).toBeNull();
      expect(screen.getByRole("button", { name: "Add a goal" })).toBeOnTheScreen();
    });

    it("the goals come before the balance history, as on web", async () => {
      const h = household();
      await detail(fakeApi(routes(h)), h.idOf("Easy access savings"));
      await screen.findByRole("header", { name: "Your goals" });
      const headings = screen
        .getAllByText(/^(Your goals|Balance history)$/)
        .map((heading) => stringProp(heading, "children"));
      expect(headings).toEqual(["Your goals", "Balance history"]);
    });

    it("a failed read of the goals on a savings account says so", async () => {
      const h = household();
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => fail("client", 400) })),
        h.idOf("Easy access savings"),
      );
      expect(await screen.findByText("We could not load your goals.")).toBeOnTheScreen();
    });

    it("another type keeps a goal saved there earlier, in web's words, with no Add", async () => {
      const h = household();
      const goals = [
        goalDto(h.idOf("Current account"), { targetAmount: 2000, targetDate: "2027-06-01" }),
      ];
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })),
        h.idOf("Current account"),
      );
      expect(
        await screen.findByText("Goal: £2,000 in this account by June 2027."),
      ).toBeOnTheScreen();
      // By hand: September's £1,100 to £1,204 now is up £104.
      expect(screen.getByText("Balance changed by +£104 since September.")).toBeOnTheScreen();
      // £1,204 is under £2,000: not reached, so no balance line.
      expect(screen.queryByText(/^Balance £/)).toBeNull();
      expect(screen.getByRole("button", { name: "Change Holiday" })).toHaveTextContent(
        "Change goal",
      );
      expect(screen.getByRole("button", { name: "Remove Holiday" })).toHaveTextContent(
        "Remove goal",
      );
      expect(screen.queryByText("Your goals")).toBeNull();
      expect(screen.queryByRole("button", { name: "Add a goal" })).toBeNull();
    });

    it("an old goal already met says the balance and the month set", async () => {
      const h = household();
      const goals = [
        goalDto(h.idOf("Current account"), { targetAmount: 1000, targetDate: "2027-06-01" }),
      ];
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })),
        h.idOf("Current account"),
      );
      // £1,204 is at or over £1,000.
      expect(
        await screen.findByText("Balance £1,204. You set this goal for June 2027."),
      ).toBeOnTheScreen();
    });

    it("a debt's old goal reads as an amount owed", async () => {
      const h = household();
      const goals = [goalDto(h.idOf("Credit card"), { label: null, targetAmount: 0 })];
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })),
        h.idOf("Credit card"),
      );
      expect(await screen.findByText("Goal: £0 owed.")).toBeOnTheScreen();
    });

    it("a card with no month offers Set a month under Paid off by", async () => {
      const h = household();
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => ({ goals: [] }) })),
        h.idOf("Credit card"),
      );
      expect(await screen.findByRole("button", { name: "Set a month" })).toBeOnTheScreen();
      expect(screen.getByRole("header", { name: "Paid off by" })).toBeOnTheScreen();
    });

    it("a card's month with no rate saved asks for the rate, and an older goal stays below", async () => {
      const h = household();
      const goals = [
        goalDto(h.idOf("Credit card"), {
          label: null,
          targetAmount: null,
          targetDate: "2027-06-01",
        }),
        goalDto(h.idOf("Credit card"), { label: null, targetAmount: 0 }),
      ];
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })),
        h.idOf("Credit card"),
      );
      expect(await screen.findByText("June 2027")).toBeOnTheScreen();
      // The card's seed saves no rate: the engine's no-apr line, never a figure worked at 0%.
      expect(
        screen.getByText("Add the interest rate to see the monthly payment it takes."),
      ).toBeOnTheScreen();
      expect(screen.getByText("Goal: £0 owed.")).toBeOnTheScreen();
      // The month is not listed again among the older goals.
      expect(screen.queryByText("Goal: by June 2027.")).toBeNull();
    });

    it("a mortgage's month shows the payment it takes and the lender note", async () => {
      const h = household();
      const goals = [
        goalDto(h.idOf("Mortgage"), { label: null, targetAmount: null, targetDate: "2045-06-01" }),
      ];
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })),
        h.idOf("Mortgage"),
      );
      expect(await screen.findByText("June 2045")).toBeOnTheScreen();
      // November 2026 to June 2045: 18 years and 7 months, 223 payment months. The figures are
      // the engine's, tested there by hand.
      expect(
        screen.getByText(/^To clear it by June 2045: about £[\d,]+ a month for 223 months/),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Lenders often limit how much you can overpay each year, and some charge for paying off early.",
        ),
      ).toBeOnTheScreen();
    });

    it.each([
      ["from Cards and loans it opens at Paid off by, once", true, [[{ y: 900, animated: false }]]],
      ["opened any other way it stays at the top", false, []],
    ])("%s", async (_name, atPayoffGoal, scrolls) => {
      const h = household();
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => ({ goals: [] }) })),
        h.idOf("Credit card"),
        undefined,
        { atPayoffGoal },
      );
      const section = await screen.findByTestId("account-payoff-goal-section");
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
      const focus = jest
        .spyOn(AccessibilityInfo, "setAccessibilityFocus")
        .mockImplementation(() => {});
      const focusEvent = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(() => {});
      for (const spy of [scrollTo, focus, focusEvent]) {
        spy.mockClear();
      }
      for (const y of [900, 700]) {
        await fireEvent(section, "layout", {
          nativeEvent: { layout: { x: 0, y, width: 358, height: 120 } },
        });
      }
      expect(scrollTo.mock.calls).toEqual(scrolls);
      expect(focus.mock.calls.length + focusEvent.mock.calls.length).toBe(scrolls.length);
      // Straight in the page's scroll content, so its layout y is the scroll offset.
      expect(section.parent?.parent?.type).toBe("RCTScrollView");
    });

    it("a current account takes no month", async () => {
      const h = household();
      await detail(
        fakeApi(routes(h, { "GET /account-goals": () => ({ goals: [] }) })),
        h.idOf("Current account"),
      );
      expect(await screen.findByTestId("account-detail-hero")).toBeOnTheScreen();
      await settle();
      expect(screen.queryByText("Paid off by")).toBeNull();
    });

    it("another type with no goals shows no goals section", async () => {
      const h = household();
      await detail(fakeApi(routes(h)), h.idOf("Current account"));
      expect(await screen.findByTestId("account-detail-hero")).toBeOnTheScreen();
      await settle();
      expect(screen.queryByTestId("account-goals")).toBeNull();
      expect(screen.queryByText("Your goals")).toBeNull();
    });
  });
});

describe("AccountDetail with a balance update kept on this phone (device re-check, 16 December 2026)", () => {
  // 3 December 2026 in London: the account's newest month is November.
  const DECEMBER = new Date("2026-12-03T12:00:00Z");
  const seeds = [
    { name: "Current account", type: "Current" as const, balance: 1204, oct: 1100, nov: 1204 },
  ];

  beforeEach(() => {
    jest.useFakeTimers();
    // The outbox reads the phone's clock: fixed here, never the real one.
    jest.setSystemTime(DECEMBER);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  async function keeping(
    saved: ReadonlyArray<QueuedEdit>,
    id: string,
    api: ReturnType<typeof fakeApi>,
  ) {
    const phone = memoryOutboxDevice(saved);
    const queryClient = testQueryClient();
    const { ui } = withApi(
      <OutboxProvider device={phone.device} api={null} queryClient={queryClient} offline>
        <AccountDetail
          id={id}
          onSignOut={jest.fn()}
          onBackToAccounts={jest.fn()}
          onEdit={jest.fn()}
          onOpenOwnerPage={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          header={(title) => <Text testID="header-title">{title}</Text>}
          now={() => DECEMBER}
        />
      </OutboxProvider>,
      api.client,
      queryClient,
    );
    await render(<SectionOpenProvider store={memorySectionOpenStore()}>{ui}</SectionOpenProvider>);
  }

  it("with nothing kept, November's figure reads As of November", async () => {
    const h = household(seeds);
    await keeping([], h.idOf("Current account"), fakeApi(routes(h)));
    expect(
      await screen.findByLabelText("Current balance, £1,204, As of November"),
    ).toBeOnTheScreen();
  });

  it("a quick update kept in December is this month's figure, as Flump records it: no As of November", async () => {
    const h = household(seeds);
    const id = h.idOf("Current account");
    const kept: QueuedEdit = {
      id: "kept-balance",
      kind: "account.update",
      queuedAt: DECEMBER.getTime(),
      target: id,
      body: { balance: 1500 },
      base: { balance: 1204 },
      version: NOW().toISOString(),
    };
    await keeping([kept], id, fakeApi(routes(h)));
    // December is the London month now, so the figure recorded this month has no date line.
    expect(await screen.findByLabelText("Current balance, £1,500")).toBeOnTheScreen();
    expect(screen.queryByText(/As of November/)).toBeNull();
    expect(screen.getByTestId("account-not-sent")).toBeOnTheScreen();
  });
});

/** The edit form's save (a page of its own), standing in beside the account's page. */
function EditFormSave({ id, updatedAt }: { id: string; updatedAt: string }) {
  const writes = useAccountWrites();
  return (
    <Button
      label="Save from the edit form"
      onPress={() => void writes.update(id, { name: "Bills account" }, updatedAt)}
    />
  );
}

/** The account's page online, on a phone that keeps changes, beside the edit form's save. */
async function unreachable(id: string, api: ReturnType<typeof fakeApi>) {
  const phone = memoryOutboxDevice();
  const queryClient = testQueryClient();
  const sections = memorySectionOpenStore();
  // The network is up: the page is online, and only the save finds Flump out of reach. `page`
  // false is the person gone elsewhere in the app, the same session and phone kept.
  const tree = (page: boolean) =>
    withApi(
      <SectionOpenProvider store={sections}>
        <OutboxProvider
          device={phone.device}
          api={api.client}
          queryClient={queryClient}
          offline={false}
        >
          {page ? (
            <AccountDetail
              id={id}
              onSignOut={jest.fn()}
              onBackToAccounts={jest.fn()}
              onEdit={jest.fn()}
              onOpenOwnerPage={jest.fn()}
              marketingOrigin="https://m.test.invalid"
              header={(title) => <Text testID="header-title">{title}</Text>}
              now={NOW}
            />
          ) : null}
          <EditFormSave id={id} updatedAt={NOW().toISOString()} />
        </OutboxProvider>
      </SectionOpenProvider>,
      api.client,
      queryClient,
    ).ui;
  const view = await render(tree(true));
  await settle();
  const showPage = async (page: boolean) => {
    await view.rerender(tree(page));
    await settle();
  };
  return { phone, showPage };
}

describe("AccountDetail online when Flump cannot be reached (device check, 16 December 2026)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("a quick update is kept here, and the page says so", async () => {
    const h = household();
    const id = h.idOf("Mortgage");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => fail("unavailable") }));
    const { phone } = await unreachable(id, api);
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByRole("button", { name: "Update amount owed" }));
    await user.clear(screen.getByTestId("quick-balance-value"));
    await user.type(screen.getByTestId("quick-balance-value"), "184000");
    await user.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(1);
    expect(phone.saved()).toHaveLength(1);
    expect(screen.queryByTestId("quick-balance-form")).toBeNull();
    expect(screen.getByTestId("account-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
  });

  it("a change from the edit form is kept here, and the account's page says so once back", async () => {
    const h = household();
    const id = h.idOf("Mortgage");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => fail("server", 502) }));
    const { phone, showPage } = await unreachable(id, api);
    expect(screen.getByRole("button", { name: "Update amount owed" })).toBeOnTheScreen();
    expect(screen.queryByTestId("account-kept")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Save from the edit form" }));
    await settle();
    expect(phone.saved()).toHaveLength(1);
    expect(screen.getByTestId("account-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
    // Said once: a later visit in the same session, the change still waiting, shows Not sent yet
    // alone.
    await showPage(false);
    await showPage(true);
    expect(phone.saved()).toHaveLength(1);
    expect(screen.getByTestId("account-not-sent")).toBeOnTheScreen();
    expect(screen.queryByTestId("account-kept")).toBeNull();
  });

  it("a second kept change is announced again", async () => {
    // Counted from here: the tests before this one announce through the same mock.
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    const h = household();
    const id = h.idOf("Mortgage");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => fail("unavailable") }));
    await unreachable(id, api);
    const kept = () => announce.mock.calls.filter(([text]) => text === OFFLINE_EDITS.kept);
    await fireEvent.press(screen.getByRole("button", { name: "Save from the edit form" }));
    await settle();
    expect(kept()).toHaveLength(1);
    await fireEvent.press(screen.getByRole("button", { name: "Save from the edit form" }));
    await settle();
    expect(screen.getByTestId("account-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
    expect(kept()).toHaveLength(2);
  });
});

describe("closing an account", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("Close account sends it, then the page is the closed one and Reopen opens it again", async () => {
    const h = household([{ name: "Holiday saver", type: "Saving", balance: 700, oct: 650 }]);
    const id = h.idOf("Holiday saver");
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    let closedOn: string | null = null;
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () =>
          h.accounts.map((a) => ({ ...a, closedOn, balance: closedOn ? 0 : a.balance })),
        [`PATCH /accounts/${id}`]: (body) => {
          closedOn = UpdateAccountRequest.parse(body).closed ? "2026-11-21" : null;
          return { id };
        },
      }),
    );
    await detail(api, id);
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByRole("button", { name: "Close account" }));
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    await act(async () => {
      await buttons.find((b) => b.text === "Close account")?.onPress?.();
    });
    await settle();
    expect(await screen.findByText(/Closed on 21 Nov 2026/)).toBeOnTheScreen();
    expect(screen.getByTestId("account-closing-done")).toHaveTextContent("Account closed");
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Update balance" })).toBeNull();
    expect(screen.queryByTestId("account-goals")).toBeNull();
    // Its saved details and its months are still here.
    expect(screen.getByTestId("account-facts")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Balance history" })).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Reopen account" }));
    await settle();
    expect(await screen.findByRole("button", { name: "Update balance" })).toBeOnTheScreen();
    expect(screen.getByTestId("account-closing-done")).toHaveTextContent("Account reopened");
    expect(api.calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([
      { closed: true },
      { closed: false },
    ]);
  });

  it.each([
    ["shared", true],
    ["not shared", false],
  ])("an account %s with the household: the question says so only then", async (_, shared) => {
    const h = household([{ name: "Holiday saver", type: "Saving", balance: 700, oct: 650 }]);
    const id = h.idOf("Holiday saver");
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const api = fakeApi(
      routes(h, {
        "GET /household": () => ({
          household: {
            sharesJointSummary: false,
            withName: "Sam",
            sharedAccountIds: [shared ? id : randomUUID()],
          },
          invitation: null,
        }),
      }),
    );
    await detail(api, id);
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await screen.findByRole("button", { name: "Close account" });
    await settle();
    await user.press(screen.getByRole("button", { name: "Close account" }));
    expect(String(alert.mock.calls[0]?.[1]).includes("stops being shared")).toBe(shared);
  });

  it("an account a bank feeds is not offered closing, which Flump refuses", async () => {
    const h = household([{ name: "Current", type: "Current", balance: 700, oct: 650 }]);
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () => h.accounts.map((a) => ({ ...a, connectionId: randomUUID() })),
      }),
    );
    await detail(api, h.idOf("Current"));
    expect(await screen.findByRole("button", { name: "Update balance" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Close account" })).toBeNull();
  });
});
