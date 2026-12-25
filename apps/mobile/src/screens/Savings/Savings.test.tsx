import { randomUUID } from "node:crypto";
import { FEATURE_KEYS } from "@flump/api-contract";
import type { AccountGoalDto } from "@flump/api-contract";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Linking, StyleSheet } from "react-native";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import { household, NOW, routes as everyRoute } from "../../features/check-in/checkInTestData";
import { ownerHousehold } from "../../features/mortgage/mortgageTestData";
import {
  savingsOwnerHousehold,
  savingsRenterHousehold,
} from "../../features/savings/savingsTestData";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { hostElements, stringProp } from "../../testing/hostTree";
import { pageActionsProbe } from "../../testing/pageActions";
import { gridLines, wideGridIds } from "../../testing/pageGrid";
import { layOutScreen } from "../../testing/pageWidth";
import { refreshControl } from "../../testing/refresh";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Savings } from "./Savings";

type Api = ReturnType<typeof fakeApi>;

/** Every area open but the allowances panel, which has its own tests below. */
const withoutAllowances = () => ({ features: FEATURE_KEYS.filter((key) => key !== "allowances") });
const routes: typeof everyRoute = (h, overrides) =>
  everyRoute(h, { "GET /features": withoutAllowances, ...overrides });

const shell = (offline: boolean): Shell => ({
  offline,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  webAppOrigin: null,
});

async function savings(
  api: Api,
  { offline = false, held }: { offline?: boolean; held?: ReturnType<typeof testQueryClient> } = {},
) {
  const props = {
    onSignOut: jest.fn(),
    onOpenEstimates: jest.fn(),
    onAddAccount: jest.fn(),
    onEditAccount: jest.fn(),
    onOpenAccount: jest.fn(),
    onOpenGoalsInOrder: jest.fn(),
    onOpenBreathingRoom: jest.fn(),
  };
  const probe = pageActionsProbe();
  const { ui } = withApi(
    probe.wrap(
      <ThemeProvider scheme="light">
        <ShellContext.Provider value={shell(offline)}>
          <Savings {...props} marketingOrigin="https://m.test.invalid" now={NOW} />
        </ShellContext.Provider>
      </ThemeProvider>,
    ),
    api.client,
    held,
  );
  await render(ui);
  return { ...props, probe };
}

/** "row" where the node with this test id is side by side (a wide page), else stacked. */
const flow = (id: string) => viewStyle(screen.getByTestId(id).props.style).flexDirection;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
/** A saved goal as the backend answers it. */
const goalDto = (accountId: string, label: string, targetAmount: number): AccountGoalDto => ({
  id: randomUUID(),
  accountId,
  label,
  targetAmount,
  targetDate: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
});

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

/** The home owner's hero, read out as one item. By hand: 7,600 + 10,000 = 17,600 in 2 accounts. */
const OWNER_HERO = "Total savings, £17,600, Across 2 savings and investment accounts";

/** A promise settled from outside, for an answer the test holds back. */
function deferred<T>() {
  const resolvers: Array<(value: T) => void> = [];
  const promise = new Promise<T>((resolve) => {
    resolvers.push(resolve);
  });
  return {
    promise,
    resolve: (value: T) => {
      for (const r of resolvers) {
        r(value);
      }
    },
  };
}

/** Every test id on screen, in the order a screen reader meets them. */
function testIdsInOrder(): Array<string> {
  return hostElements().flatMap((node) => stringProp(node, "testID") ?? []);
}

beforeAll(async () => {
  // The first render in a file loads the engine and React Native's components (as Debt's).
  await savings(fakeApi(routes(savingsOwnerHousehold())));
  await screen.findByTestId("savings-hero");
  await screen.unmount();
}, 30_000);

/** By hand: 900 + 7,600 + 10,000 = 18,500 to draw on, over £1,000 of rent, is 18.5 months, shown whole. */
const withBudget = () =>
  household(
    [
      { name: "Current account", type: "Current", balance: 900 },
      { name: "Easy access savings", type: "Saving", balance: 7600 },
      { name: "Cash ISA", type: "Saving", balance: 10_000 },
    ],
    undefined,
    [{ name: "Rent", category: "housing", amount: 1000, isEssential: true }],
  );

describe("Savings", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("phone equals web", () => {
    it("the home owner's figures are what web's SavingsSummaryCards shows for the same rows", async () => {
      await savings(fakeApi(routes(savingsOwnerHousehold())));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      // By hand: £200 + £100 a month going in.
      expect(screen.getByLabelText("Saved each month, £300")).toBeOnTheScreen();
      // By hand: a year at the AER on each balance, 7,600 x 4% = 304 and 10,000 x 4.2% = 420, plus
      // the monthly amounts growing from the end of each month, about 200 x 4% x 5.5 = 44 and 100 x
      // 4.2% x 5.5 = 23 (exactly 43.69 and 22.93): 304 + 43.69 + 420 + 22.93 = 790.62, so £791.
      expect(screen.getByLabelText("Interest earned over the next year, £791")).toBeOnTheScreen();
      // By hand: £100 a month into the Cash ISA for the 8 months from 6 April to 20 November 2026.
      expect(screen.getByLabelText("Paid into ISAs this tax year, £800")).toBeOnTheScreen();
      // One kind of account, so the rows carry no kind line, as web's.
      expect(screen.getByRole("link", { name: "Easy access savings, £7,600" })).toBeOnTheScreen();
      expect(screen.getByRole("link", { name: "Cash ISA, £10,000" })).toBeOnTheScreen();
    });

    it("explains each figure with its working (W5)", async () => {
      await savings(fakeApi(routes(savingsOwnerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      expect(
        screen
          .getAllByRole("button")
          .map((b) => stringProp(b, "accessibilityLabel"))
          .filter((l: string | undefined) => l?.endsWith("worked out")),
      ).toEqual([
        "How total savings is worked out",
        "How saved each month is worked out",
        "How interest earned over the next year is worked out",
        "How paid into ISAs this tax year is worked out",
      ]);
      await user().press(screen.getByRole("button", { name: /^How saved each month/ }));
      // By hand: 200 + 100 = 300 a month, the figure on the card.
      expect(screen.getByTestId("savings-figures-monthly-working-body")).toHaveTextContent(
        /Easy access savings£200\+Cash ISA£100=.*£300(?![\d.,])/,
      );
    });

    it("the renter's one account: the hero, one card and its words for one account", async () => {
      await savings(fakeApi(routes(savingsRenterHousehold())));
      expect(
        await screen.findByLabelText(
          "Total savings, £3,200, Across 1 savings or investment account",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Saved each month, £150")).toBeOnTheScreen();
      // By hand: 3,200 x 4% = 128, plus £150 a month from the end of each month, about 150 x 4% x
      // 5.5 = 33 (exactly 32.77): 160.77, so £161.
      expect(screen.getByLabelText("Interest earned over the next year, £161")).toBeOnTheScreen();
      // No ISA account: no ISA card.
      expect(screen.queryByText("Paid into ISAs this tax year")).toBeNull();
    });

    it("shows web's sections in web's order", async () => {
      await savings(fakeApi(routes(savingsOwnerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      const order = [
        "savings-hero",
        "savings-figures",
        "savings-over-time",
        "savings-list",
        "savings-what-if",
      ];
      expect(testIdsInOrder().filter((id) => order.includes(id))).toEqual(order);
      expect(screen.queryByRole("header", { name: "Your savings" })).toBeNull();
      expect(
        screen.getByText("Your balances, what you save each month and how it could grow."),
      ).toBeOnTheScreen();
    });
  });

  describe("breathing room", () => {
    it("says Budget's figure under the figures and opens Budget's section", async () => {
      const props = await savings(fakeApi(routes(withBudget())));
      expect(await screen.findByText("Breathing room: about 1 year 6 months.")).toBeOnTheScreen();
      const ids = testIdsInOrder();
      expect(ids.indexOf("savings-breathing-room")).toBeGreaterThan(ids.indexOf("savings-hero"));
      expect(ids.indexOf("savings-breathing-room")).toBeLessThan(ids.indexOf("savings-list"));
      await user().press(screen.getByRole("link", { name: "See how long your money lasts" }));
      expect(props.onOpenBreathingRoom).toHaveBeenCalledTimes(1);
    });

    it("says nothing while the figure is not known", async () => {
      await savings(fakeApi(routes(savingsOwnerHousehold(), { "GET /budget-entries": () => [] })));
      await screen.findByLabelText(OWNER_HERO);
      await settle();
      expect(screen.queryByTestId("savings-breathing-room")).toBeNull();
    });

    it("with Budget switched off, says nothing and does not read the budget", async () => {
      const h = withBudget();
      const api = fakeApi(
        routes({ ...h, profile: { ...h.profile, enabledPages: ["accounts", "savings"] } }),
      );
      await savings(api);
      await screen.findByTestId("savings-hero");
      await settle();
      expect(screen.queryByTestId("savings-breathing-room")).toBeNull();
      expect(api.calls.filter((c) => c.path === "/budget-entries")).toHaveLength(0);
    });

    it("a failed read of the budget leaves the rest of the page as it is", async () => {
      await savings(
        fakeApi(
          routes(savingsOwnerHousehold(), { "GET /budget-entries": () => fail("client", 400) }),
        ),
      );
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      await settle();
      expect(screen.queryByTestId("savings-breathing-room")).toBeNull();
      expect(screen.queryByTestId("savings-error")).toBeNull();
    });
  });

  describe("states", () => {
    it("no rate and no monthly amount: the one prompt in place of the strip, never £0", async () => {
      // ownerHousehold's savings store no rate or monthly amount.
      await savings(fakeApi(routes(ownerHousehold())));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(
        screen.getByText("Add what you save each month and your interest rates to see more here"),
      ).toBeOnTheScreen();
      expect(
        screen.getByText("Select an account in the list below to add them."),
      ).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
      expect(screen.queryByText("Saved each month")).toBeNull();
    });

    it("an ISA with a rate but nothing going in: the interest and None paid in, never £0", async () => {
      await savings(
        fakeApi(
          routes(
            household([
              { name: "Cash ISA", type: "Saving", balance: 10_000, interestRate: 4.2, oct: 10_000 },
            ]),
          ),
        ),
      );
      // By hand: 10,000 x 4.2% = 420 over the year.
      expect(
        await screen.findByLabelText("Interest earned over the next year, £420"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Paid into ISAs this tax year, None")).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
    });

    it("an investment account shows its kind in a mixed list, and no recorded returns", async () => {
      await savings(fakeApi(routes(household())));
      // By hand: the default household's ISA 15,500 and easy access 8,200 make 23,700.
      expect(
        await screen.findByLabelText(
          "Total savings, £23,700, Across 2 savings and investment accounts",
        ),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("link", { name: "Stocks and shares ISA, Investment, £15,500" }),
      ).toBeOnTheScreen();
      expect(screen.queryByText("Estimated return from your recorded balances")).toBeNull();
    });

    it("loading: nothing at first, then the hero's blocks after 200ms, then the figures", async () => {
      const h = savingsOwnerHousehold();
      const rows = deferred<typeof h.details>();
      await savings(
        fakeApi(
          routes(h, {
            "GET /account-details": () => rows.promise,
          }),
        ),
      );
      await settle();
      expect(screen.queryByTestId("savings-hero-loading")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(250));
      expect(screen.getByLabelText("Loading your savings")).toBeOnTheScreen();
      await act(async () => rows.resolve(h.details));
      await act(async () => jest.advanceTimersByTimeAsync(500));
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
    });

    it("no savings: web's empty words and Add an account, never £0", async () => {
      const props = await savings(
        fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
      );
      expect(await screen.findByText("No savings accounts yet")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Add a savings account or investment to see your total, what you save each month and where it could get to.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
      expect(screen.queryByTestId("savings-hero")).toBeNull();
      // Web's savings picture: empty-savings is drawn at its own shape.
      expect(
        StyleSheet.flatten(
          screen.getByTestId("savings-empty-picture", { includeHiddenElements: true }).props.style,
        ).aspectRatio,
      ).toBeGreaterThan(0);
      // The empty state's button is the one way in: no page action for the plus menu, as on web.
      expect(props.probe.actions()).toEqual([]);
      await user().press(screen.getByRole("button", { name: "Add an account" }));
      expect(props.onAddAccount).toHaveBeenCalledTimes(1);
    });

    it("a failed read is an error with Try again, never No savings accounts yet", async () => {
      let down = true;
      const h = savingsOwnerHousehold();
      await savings(
        fakeApi(
          routes(h, { "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts) }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("savings-error")).toBeOnTheScreen();
      expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
      expect(screen.queryByText("No savings accounts yet")).toBeNull();
      down = false;
      await user().press(screen.getByTestId("savings-retry"));
      await settle();
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
    });

    it("terms not agreed: the terms screen, not an error", async () => {
      await savings(
        fakeApi(
          routes(savingsOwnerHousehold(), {
            "GET /accounts": () => fail("forbidden", 403, "terms_not_accepted"),
          }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(
        screen.getByRole("header", {
          name: "Please check our terms and privacy notice",
        }),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("savings-error")).toBeNull();
    });

    it("out of step: an answer this version cannot read never blames the connection", async () => {
      await savings(
        fakeApi(routes(savingsOwnerHousehold(), { "GET /accounts": () => [{ id: 1 }] })),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("savings-error")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "This version of the app did not understand Flump's answer. Try again later, or update the app if an update is available.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("Check your connection and try again.")).toBeNull();
    });

    it("offline: the saved figures with no Add account and read-only rows; the what-if stays", async () => {
      const { probe } = await savings(fakeApi(routes(savingsOwnerHousehold())), {
        offline: true,
      });
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(probe.actions()).toEqual([]);
      expect(screen.queryByRole("link", { name: /^Cash ISA/ })).toBeNull();
      expect(screen.getByLabelText("Cash ISA, £10,000")).toBeOnTheScreen();
      expect(screen.getByTestId("savings-tools-grow-monthly")).toBeOnTheScreen();
    });

    it("offline with no savings: the empty words without Add an account", async () => {
      await savings(
        fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
        { offline: true },
      );
      expect(await screen.findByText("No savings accounts yet")).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: "Add an account" })).toBeNull();
    });
  });

  describe("the what-if", () => {
    it("starts open; a typed amount sends no request and changes no saved figure", async () => {
      const api = fakeApi(routes(savingsOwnerHousehold()));
      await savings(api);
      await screen.findByLabelText(OWNER_HERO);
      // Open, with web's line on what it starts from.
      expect(screen.getByText("Starting from your total savings above.")).toBeOnTheScreen();
      const sent = api.calls.length;
      const u = user();
      // Seeded from the saved figures: £300 a month and the balance-weighted rate to one place,
      // (7,600 x 4 + 10,000 x 4.2) / 17,600 = 4.11, so 4.1.
      expect(screen.getByTestId("savings-tools-grow-monthly").props.value).toBe("300");
      expect(screen.getByTestId("savings-tools-grow-rate").props.value).toBe("4.1");
      await u.clear(screen.getByTestId("savings-tools-grow-rate"));
      await u.type(screen.getByTestId("savings-tools-grow-rate"), "0");
      await u.clear(screen.getByTestId("savings-tools-grow-monthly"));
      await u.type(screen.getByTestId("savings-tools-grow-monthly"), "500");
      await settle();
      // By hand: no interest, £500 a month for 5 years is 30,000 on top of 17,600: 47,600.
      // At 1%, 17,600 x 1.05101 = 18,498 and 500 x 0.05101 / 0.00082954 = 30,747: 49,245.
      expect(screen.getByTestId("savings-tools-grow-outcome").props.children).toBe(
        "£47,600 to £49,200",
      );
      expect(api.calls.length).toBe(sent);
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(screen.getByLabelText("Saved each month, £300")).toBeOnTheScreen();
      expect(screen.getByLabelText("Cash ISA, £10,000")).toBeOnTheScreen();
      // Reset puts it back; still nothing sent.
      await u.press(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(screen.getByTestId("savings-tools-grow-monthly").props.value).toBe("300");
      expect(api.calls.length).toBe(sent);
    });

    it("Reset clears words a field cannot read and their error", async () => {
      await savings(fakeApi(routes(savingsOwnerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      const u = user();
      await u.clear(screen.getByTestId("savings-tools-grow-rate"));
      await u.type(screen.getByTestId("savings-tools-grow-rate"), "0");
      await fireEvent.changeText(screen.getByTestId("savings-tools-grow-monthly"), "abc");
      expect(
        screen.getByText("Enter an amount in pounds, such as 250 or 250.50."),
      ).toBeOnTheScreen();
      await u.press(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(screen.getByTestId("savings-tools-grow-monthly").props.value).toBe("300");
      expect(screen.getByTestId("savings-tools-grow-rate").props.value).toBe("4.1");
      expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    });

    it("Time to a target: the saved figures by hand, and mortgage estimates in the app", async () => {
      const props = await savings(fakeApi(routes(savingsOwnerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      const u = user();
      await u.press(screen.getByRole("radio", { name: "Time to a target" }));
      // By hand: the target opens on 20,000. At 4.1% a year (0.3354% a month) and £300 a month,
      // 17,600 is 19,772 after 6 months and 20,139 after 7, so from November 2026 it is June 2027.
      expect(
        screen.getByLabelText(
          "Time to your target, 7 months, Reached by Jun 2027, Still to save: £2,400. Includes interest at 4.1% a year.",
        ),
      ).toBeOnTheScreen();
      await u.press(screen.getByRole("link", { name: "See mortgage estimates" }));
      expect(props.onOpenEstimates).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });
  });

  describe("edits", () => {
    it("a row opens S8's edit form for that account; the plus menu's Add account opens the add form", async () => {
      const h = savingsOwnerHousehold();
      const props = await savings(fakeApi(routes(h)));
      await screen.findByLabelText(OWNER_HERO);
      const u = user();
      await u.press(screen.getByRole("link", { name: /^Cash ISA/ }));
      expect(props.onEditAccount).toHaveBeenCalledWith(h.idOf("Cash ISA"));
      // No add button on the page (build spec, 10 Dec 2026): it is the plus menu's "On this page".
      expect(screen.queryByRole("button", { name: "Add account" })).toBeNull();
      expect(props.probe.actions().map(({ label, sameAs }) => [label, sameAs])).toEqual([
        ["Add account", "addSavingsAccount"],
      ]);
      await props.probe.press("Add account");
      expect(props.onAddAccount).toHaveBeenCalledTimes(1);
    });
  });

  it("a person with goals can open Goals in order from here", async () => {
    const h = savingsOwnerHousehold();
    const goals = [goalDto(h.idOf("Cash ISA"), "Holiday", 30_000)];
    const props = await savings(fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })));
    await user().press(await screen.findByTestId("goals-in-order-link"));
    expect(props.onOpenGoalsInOrder).toHaveBeenCalledTimes(1);
  });

  it("offers no way to Goals in order with no goals", async () => {
    await savings(fakeApi(routes(savingsOwnerHousehold())));
    await screen.findByLabelText(OWNER_HERO);
    await settle();
    expect(screen.queryByTestId("goals-in-order-link")).toBeNull();
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    it("from 840 the goals sit two across and the what-if splits; under it, today's column", async () => {
      const h = savingsOwnerHousehold();
      const goals = [
        goalDto(h.idOf("Cash ISA"), "Holiday", 3000),
        goalDto(h.idOf("Easy access savings"), "Car", 9000),
      ];
      await savings(fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })));
      expect(await screen.findByText("Holiday")).toBeOnTheScreen();
      await layOutScreen("savings", 839);
      expect(gridLines("savings-goals-grid")).toHaveLength(0);
      expect(flow("savings-tools-grow")).toBeUndefined();
      await layOutScreen("savings", 840);
      expect(gridLines("savings-goals-grid")).toHaveLength(1);
      expect(flow("savings-tools-grow")).toBe("row");
      // Web keeps the goals two across on the widest page too.
      await layOutScreen("savings", 1376);
      expect(gridLines("savings-goals-grid")).toHaveLength(1);
      // The accounts list stays full width above the goals, as web's.
      const ids = testIdsInOrder();
      expect(ids.indexOf("savings-goals")).toBeGreaterThan(ids.indexOf("savings-list"));
      // The goals are the page's one grid.
      expect(wideGridIds()).toEqual(["savings-goals-grid"]);
    });

    it("keeps a typed what-if figure as the tablet turns across 840", async () => {
      await savings(fakeApi(routes(savingsOwnerHousehold())));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      await layOutScreen("savings", 840);
      const field = screen.getByTestId("savings-tools-grow-monthly");
      await fireEvent.changeText(field, "450");
      await layOutScreen("savings", 839);
      expect(flow("savings-tools-grow")).toBeUndefined();
      expect(screen.getByTestId("savings-tools-grow-monthly")).toBe(field);
      expect(field).toHaveDisplayValue("450");
      await layOutScreen("savings", 840);
      expect(screen.getByTestId("savings-tools-grow-monthly")).toBe(field);
      expect(field).toHaveDisplayValue("450");
    });

    it("Time to a target: beside its outcome from 840, as web's 4 and 8, keeping a typed target as the tablet turns", async () => {
      await savings(fakeApi(routes(savingsOwnerHousehold())));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      await layOutScreen("savings", 840);
      const u = user();
      await u.press(screen.getByRole("radio", { name: "Time to a target" }));
      expect(flow("savings-tools-target")).toBe("row");
      expect(
        viewStyle(screen.getByTestId("savings-tools-target-controls").props.style),
      ).toMatchObject({
        flexGrow: 4,
      });
      expect(
        viewStyle(screen.getByTestId("savings-tools-target-results").props.style),
      ).toMatchObject({
        flexGrow: 8,
      });
      const field = screen.getByTestId("savings-tools-target-amount");
      await fireEvent.changeText(field, "25000");
      const outcome = screen.getByTestId("savings-tools-target-outcome").props.children;
      expect(outcome).toBeTruthy();
      await layOutScreen("savings", 839);
      expect(flow("savings-tools-target")).toBeUndefined();
      expect(screen.getByRole("radio", { name: "Time to a target" })).toBeChecked();
      expect(screen.getByTestId("savings-tools-target-amount")).toBe(field);
      expect(field).toHaveDisplayValue("25000");
      expect(screen.getByTestId("savings-tools-target-outcome").props.children).toBe(outcome);
      await layOutScreen("savings", 840);
      expect(flow("savings-tools-target")).toBe("row");
      expect(screen.getByTestId("savings-tools-target-amount")).toBe(field);
      expect(field).toHaveDisplayValue("25000");
    });
  });

  describe("Your goals", () => {
    it("lists each goal under the accounts, naming its account, with all spent", async () => {
      const h = savingsOwnerHousehold();
      const goals = [
        goalDto(h.idOf("Cash ISA"), "Holiday", 3000),
        goalDto(h.idOf("Easy access savings"), "Car", 9000),
      ];
      const props = await savings(fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })));
      expect(await screen.findByText("Holiday")).toBeOnTheScreen();
      // The ISA holds £10,000, more than £3,000.
      expect(screen.getAllByText("The account already holds this amount.")).toHaveLength(1);
      // By hand: savings £7,600 + £10,000 = £17,600; less £3,000 is £14,600.
      expect(
        screen.getByText("Spent today, it would leave your savings at £14,600."),
      ).toBeOnTheScreen();
      // By hand: £17,600 less £3,000 and £9,000 is £5,600.
      expect(screen.getByTestId("savings-goals-summary")).toHaveTextContent(
        "With every goal spent today, your savings would be £5,600.",
      );
      const ids = testIdsInOrder();
      expect(ids.indexOf("savings-goals")).toBeGreaterThan(ids.indexOf("savings-list"));
      await user().press(screen.getByRole("link", { name: "Open Cash ISA" }));
      expect(props.onOpenAccount).toHaveBeenCalledWith(h.idOf("Cash ISA"));
    });

    it("a failed read of the goals says so, and the rest of the page stays", async () => {
      await savings(
        fakeApi(
          routes(savingsOwnerHousehold(), { "GET /account-goals": () => fail("client", 400) }),
        ),
      );
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(await screen.findByText("We could not load your goals.")).toBeOnTheScreen();
      expect(screen.queryByText("Add a goal to see how long it could take.")).toBeNull();
    });

    it("offline, goals not read show a line and nothing that writes", async () => {
      await savings(fakeApi(routes(savingsOwnerHousehold())), { offline: true });
      expect(
        await screen.findByText("Your goals show when you are back online."),
      ).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: "Add a goal" })).toBeNull();
    });
  });
});

const ISA_CARD = /^Paid into ISAs this tax year/;
const everyArea = () => ({ features: [...FEATURE_KEYS] });
const INTEREST = {
  id: randomUUID(),
  type: "income",
  source: "savings",
  category: "savings_interest",
  name: "Easy access interest",
  amount: 600,
  frequency: "one-off",
  date: "2026-06-01",
};
const withPay = () => {
  const h = savingsOwnerHousehold();
  return {
    ...h,
    profile: { ...h.profile, employmentType: "employed" as const, annualSalary: 30_000 },
  };
};
const allowancesPanel = () => screen.queryByTestId("tax-allowances");
const recordReads = (api: Api) => api.calls.filter((c) => c.path === "/tax-records").length;

describe("your tax allowances", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("shows after the accounts and before the goals, and takes the ISA card's place", async () => {
    const api = fakeApi(
      routes(withPay(), { "GET /features": everyArea, "GET /tax-records": () => [INTEREST] }),
    );
    await savings(api);
    expect(await screen.findByTestId("tax-allowances")).toBeOnTheScreen();
    // By hand: £100 a month for the 8 months from 6 April to 20 November 2026.
    expect(screen.getByTestId("tax-allowances-rows-row-isa")).toHaveAccessibleName(
      /^ISA allowance, £800 of £20,000/,
    );
    // Basic rate at £30,000.
    expect(screen.getByTestId("tax-allowances-rows-row-savings-interest")).toHaveAccessibleName(
      /^Personal Savings Allowance, £600 of £1,000/,
    );
    expect(screen.queryByLabelText(ISA_CARD)).toBeNull();
    const ids = testIdsInOrder();
    const at = (id: string) => ids.indexOf(id);
    expect(at("savings-list")).toBeLessThan(at("tax-allowances"));
    expect(at("tax-allowances")).toBeLessThan(at("savings-goals"));
  });

  it("says the records could not be loaded after a failed read, and keeps the ISA figure", async () => {
    await savings(
      fakeApi(
        routes(withPay(), {
          "GET /features": everyArea,
          "GET /tax-records": () => fail("client", 400),
        }),
      ),
    );
    expect(await screen.findByTestId("tax-allowances")).toBeOnTheScreen();
    expect(screen.getByTestId("tax-allowances-rows-row-dividends")).toHaveAccessibleName(
      "Dividend allowance, Not worked out, Your Self Assessment records could not be loaded.",
    );
    expect(screen.getByTestId("tax-allowances-rows-row-isa")).toHaveAccessibleName(/£800 of/);
  });

  it("keeps the ISA card until the records are read, then shows the panel", async () => {
    const held = deferred<Array<typeof INTEREST>>();
    await savings(
      fakeApi(
        routes(withPay(), { "GET /features": everyArea, "GET /tax-records": () => held.promise }),
      ),
    );
    expect(await screen.findByLabelText(ISA_CARD)).toBeOnTheScreen();
    await settle();
    expect(allowancesPanel()).toBeNull();
    await act(async () => held.resolve([INTEREST]));
    expect(await screen.findByTestId("tax-allowances")).toBeOnTheScreen();
    expect(screen.queryByLabelText(ISA_CARD)).toBeNull();
  });

  it("keeps the panel up while a failed read is tried again", async () => {
    const retry = deferred<Array<typeof INTEREST>>();
    const answers = [() => fail("client", 400), () => retry.promise];
    const api = fakeApi(
      routes(withPay(), {
        "GET /features": everyArea,
        "GET /tax-records": () => answers.shift()?.(),
      }),
    );
    await savings(api);
    expect(await screen.findByTestId("tax-allowances")).toBeOnTheScreen();
    // Not awaited: the second read is held open.
    await act(async () => void refreshControl()?.onRefresh());
    expect(recordReads(api)).toBe(2);
    expect(allowancesPanel()).toBeOnTheScreen();
    await act(async () => retry.resolve([INTEREST]));
    expect(
      await screen.findByLabelText(/^Personal Savings Allowance, £600 of £1,000/),
    ).toBeOnTheScreen();
  });

  it("offline with the area known to be open: asks for no records and says they could not be loaded", async () => {
    const held = testQueryClient();
    held.setQueryData(queryKeys.features(), everyArea());
    const api = fakeApi(routes(withPay()));
    await savings(api, { offline: true, held });
    expect(await screen.findByTestId("tax-allowances")).toBeOnTheScreen();
    expect(screen.getByTestId("tax-allowances-rows-row-savings-interest")).toHaveAccessibleName(
      /Not worked out, Your Self Assessment records could not be loaded\.$/,
    );
    expect(recordReads(api)).toBe(0);
  });

  it("closed or not known: no panel, the ISA card stays and no records are asked for", async () => {
    for (const features of [withoutAllowances, () => fail("not-found", 404)]) {
      const api = fakeApi(routes(withPay(), { "GET /features": features }));
      await savings(api);
      expect(await screen.findByLabelText(ISA_CARD)).toBeOnTheScreen();
      await settle();
      expect(allowancesPanel()).toBeNull();
      expect(recordReads(api)).toBe(0);
      await screen.unmount();
    }
  });

  it("never shows outside the UK", async () => {
    const h = withPay();
    const abroad = { ...h, profile: { ...h.profile, country: "IE" } };
    const api = fakeApi(routes(abroad, { "GET /features": everyArea }));
    await savings(api);
    expect(await screen.findByTestId("savings-hero")).toBeOnTheScreen();
    await settle();
    expect(allowancesPanel()).toBeNull();
    expect(recordReads(api)).toBe(0);
  });
});

describe("children's savings", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  const SAM = { name: "For Sam", type: "Saving", balance: 2000, childMoney: true } as const;

  it("lists a child's account apart, out of the total, and opens its form", async () => {
    const h = household([{ name: "Rainy day", type: "Saving", balance: 5000 }, SAM]);
    const props = await savings(fakeApi(routes(h)));
    expect(
      await screen.findByLabelText("Total savings, £5,000, Across 1 savings or investment account"),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("savings-list")).not.toHaveTextContent(/For Sam/);
    expect(screen.getByTestId("savings-children")).toHaveTextContent(/For Sam/);
    await user().press(screen.getByTestId(`savings-children-row-${h.idOf("For Sam")}`));
    expect(props.onEditAccount).toHaveBeenCalledWith(h.idOf("For Sam"));
  });

  it("with only a child's account shows its list, never the empty page or a £0 total", async () => {
    await savings(fakeApi(routes(household([SAM]))));
    expect(await screen.findByTestId("savings-children")).toBeOnTheScreen();
    expect(screen.queryByTestId("savings-empty")).toBeNull();
    expect(screen.queryByTestId("savings-hero")).toBeNull();
    expect(screen.queryByTestId("savings-list")).toBeNull();
  });
});

describe("outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("keeps the balances and the interest, with no word of ISAs or tax-free interest", async () => {
    const h = household([
      { name: "Rainy day", type: "Saving", balance: 10_000, interestRate: 4.2, oct: 10_000 },
    ]);
    await savings(
      fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, country: "IE" }) })),
    );
    // By hand: 10,000 x 4.2% = 420 over the year.
    expect((await screen.findAllByText(/£420/)).length).toBeGreaterThan(0);
    await settle();
    expect(screen.queryByText(/\bISA|tax-free/i)).toBeNull();
  });
});

describe("Savings after an ISA closed this tax year", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const isa = { type: "Saving", monthlyContribution: 100 } as const;
  const oneClosed = () =>
    household([
      { ...isa, name: "Cash ISA", balance: 1000, oct: 900 },
      { ...isa, name: "Old ISA", balance: 0, oct: 500, nov: 0, closedOn: "2026-11-02" },
    ]);

  it("says what went into ISAs is not known, and why", async () => {
    await savings(fakeApi(routes(oneClosed())));
    expect(await screen.findByText("Not known")).toBeOnTheScreen();
    expect(screen.getByText("You closed an ISA this tax year")).toBeOnTheScreen();
  });

  it("says so in the allowances panel too", async () => {
    await savings(
      fakeApi(routes(oneClosed(), { "GET /features": everyArea, "GET /tax-records": () => [] })),
    );
    expect(await screen.findByTestId("tax-allowances-rows-row-isa")).toHaveAccessibleName(
      "ISA allowance, Not worked out, You closed an ISA this tax year, so what you paid in is not known.",
    );
  });
});
