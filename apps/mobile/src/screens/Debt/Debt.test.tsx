import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, Linking, ScrollView, StyleSheet } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { renterHousehold } from "../../features/budget/budgetTestData";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { ownerHousehold } from "../../features/mortgage/mortgageTestData";
import { ShellContext } from "../../navigation/shell";
import { stringProp } from "../../testing/hostTree";
import { pageActionsProbe } from "../../testing/pageActions";
import { layOutScreen } from "../../testing/pageWidth";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Debt } from "./Debt";

type Api = ReturnType<typeof fakeApi>;

async function debt(
  api: Api,
  { offline = false, scheme = "light" }: { offline?: boolean; scheme?: "light" | "dark" } = {},
) {
  const props = {
    onSignOut: jest.fn(),
    onOpenCalculators: jest.fn(),
    onAddDebt: jest.fn(),
    onEditDebt: jest.fn(),
    onOpenAccount: jest.fn(),
    onOpenGoalsInOrder: jest.fn(),
    onOpenPayoffMonth: jest.fn(),
    onOpenBudget: jest.fn(),
  };
  const probe = pageActionsProbe();
  const { ui } = withApi(
    probe.wrap(
      <ThemeProvider scheme={scheme}>
        <ShellContext.Provider value={{ offline } as never}>
          <Debt {...props} marketingOrigin="https://m.test.invalid" now={NOW} />
        </ShellContext.Provider>
      </ThemeProvider>,
    ),
    api.client,
  );
  await render(ui);
  return { ...props, probe };
}

/** "row" where the node with this test id is side by side (a wide page), else stacked. */
const flow = (id: string) => viewStyle(screen.getByTestId(id).props.style).flexDirection;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

/** The home owner's hero, read out as one item. */
const OWNER_HERO = "Cards and loans, £9,600, Across 2 debts";

/**
 * The drawn tree as text: what is on screen, not the refresh control's element, whose owner chain
 * holds the whole theme (every colour token) and refers back to itself.
 */
function treeText(): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(screen.toJSON(), (key, value: unknown) => {
    if (key === "refreshControl" || key === "_owner") {
      return;
    }
    if (value && typeof value === "object") {
      if (seen.has(value)) {
        return;
      }
      seen.add(value);
    }
    return value;
  });
}

/** Every test id on screen, in the order a screen reader meets them. */
function testIdsInOrder(): Array<string> {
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

beforeAll(async () => {
  // The first render in a file loads the engine and React Native's components (as Budget's).
  await debt(fakeApi(routes(ownerHousehold())));
  await screen.findByTestId("debt-hero");
  screen.unmount();
}, 30_000);

/** A hex colour as react-native-svg's ARGB brush integer. */
const argb = (hex: string) => (0xff_00_00_00 | Number.parseInt(hex.slice(1), 16)) >>> 0;

describe("Debt", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    // React Native's test setup makes AccessibilityInfo's focus calls plain mocks, which a spy on
    // them reuses and restoring leaves as they were: clear their calls so each test counts its own.
    jest.clearAllMocks();
  });

  describe("phone equals web", () => {
    it("the home owner's figures are what web's DebtSummary shows for the same rows", async () => {
      await debt(fakeApi(routes(ownerHousehold())));
      // By hand (personas.ts HOMEOWNER): a car loan of 8,400 and a credit card of 1,200 owe
      // 8,400 + 1,200 = 9,600, across 2 debts; minimums 265 + 40 = 305 a month.
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(screen.getByLabelText("Paying each month, £305, Minimum payments")).toBeOnTheScreen();
      // The engine's schedule (debt-page.test.ts pins it): minimum payments clear both in 37
      // months from November 2026, so January 2030. An estimate, never the hero.
      expect(screen.getByLabelText("Debt-free date, January 2030, Estimate")).toBeOnTheScreen();
      // Amounts owed are positive, each row read as name, type and balance.
      expect(screen.getByRole("link", { name: "Car loan, Loan, £8,400" })).toBeOnTheScreen();
      expect(
        screen.getByRole("link", { name: "Credit card, Credit card, £1,200" }),
      ).toBeOnTheScreen();
    });

    it("explains each figure with its working (W5)", async () => {
      await debt(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      expect(
        screen
          .getAllByRole("button")
          .map((b) => stringProp(b, "accessibilityLabel"))
          .filter((l: string | undefined) => l?.endsWith("worked out")),
      ).toEqual([
        "How cards and loans are worked out",
        "How debt-free date is worked out",
        "How paying each month is worked out",
      ]);
      await user().press(screen.getByRole("button", { name: /^How paying each month/ }));
      // By hand: minimums 265 + 40 = 305 a month, the figure on the card.
      expect(screen.getByTestId("debt-figures-monthly-working-body")).toHaveTextContent(
        /^How this is worked outCar loan£265\+Credit card£40=Paying each month£305(?![\d.,])/,
      );
    });

    it("the renter's card has no rate: the one prompt and Add a rate in place of the strip", async () => {
      const h = renterHousehold();
      const props = await debt(fakeApi(routes(h)));
      // By hand (personas.ts RENTER): one credit card of 1,800.
      expect(
        await screen.findByLabelText("Cards and loans, £1,800, Across 1 debt"),
      ).toBeOnTheScreen();
      expect(
        screen.getByText("Add the rate for your debt to see your debt-free date"),
      ).toBeOnTheScreen();
      expect(screen.queryByText("Debt-free date")).toBeNull();
      expect(
        screen.getByRole("link", { name: "Credit card, Credit card, Rate not added, £1,800" }),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: "Add a rate" }));
      expect(props.onEditDebt).toHaveBeenCalledWith(h.idOf("Credit card"));
    });

    it("opens Goals in order, and offers no way in while its switch is off", async () => {
      const h = renterHousehold();
      const props = await debt(fakeApi(routes(h)));
      await user().press(await screen.findByTestId("goals-in-order-link"));
      expect(props.onOpenGoalsInOrder).toHaveBeenCalledTimes(1);
      await screen.unmount();
      await debt(fakeApi(routes(h, { "GET /features": () => ({ features: ["yearPlan"] }) })));
      await screen.findByTestId("debt-list");
      expect(screen.queryByTestId("goals-in-order-link")).toBeNull();
    });

    it("each debt links to its month to finish by, or offers to set one, as web's rows", async () => {
      const h = ownerHousehold();
      const goals = [
        {
          id: "6f1d2c3b-0a4e-4b5f-8c6d-7e8f9a0b1c2d",
          accountId: h.idOf("Car loan"),
          label: null,
          targetAmount: null,
          targetDate: "2027-06-01",
          createdAt: "2026-11-01T00:00:00.000Z",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
      ];
      const props = await debt(fakeApi(routes(h, { "GET /account-goals": () => ({ goals }) })));
      const set = await screen.findByRole("link", { name: "Car loan: Paid off by June 2027" });
      const offer = screen.getByRole("link", { name: "Set a month to finish by for Credit card" });
      expect(screen.getByRole("link", { name: "Car loan, Loan, £8,400" })).toBeOnTheScreen();
      await user().press(offer);
      await user().press(set);
      expect(props.onOpenPayoffMonth.mock.calls).toEqual([
        [h.idOf("Credit card")],
        [h.idOf("Car loan")],
      ]);
      expect(props.onEditDebt).not.toHaveBeenCalled();
    });

    it("offers no month while the goals cannot be read, as one may be set already", async () => {
      await debt(
        fakeApi(routes(ownerHousehold(), { "GET /account-goals": () => fail("unavailable", 503) })),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByRole("link", { name: "Car loan, Loan, £8,400" })).toBeOnTheScreen();
      expect(screen.queryByText("Set a month to finish by")).toBeNull();
    });

    it("an overdrawn current account takes no month to finish by", async () => {
      const h = household([
        { name: "Card", type: "Credit Card", balance: -1200, interestRate: 0 },
        { name: "Everyday", type: "Current", balance: -350 },
      ]);
      await debt(fakeApi(routes(h, { "GET /account-goals": () => ({ goals: [] }) })));
      expect(
        await screen.findByRole("link", { name: "Set a month to finish by for Card" }),
      ).toBeOnTheScreen();
      expect(screen.getAllByText("Set a month to finish by")).toHaveLength(1);
    });

    it("shows the prototype's sections in its order", async () => {
      await debt(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      const order = [
        "debt-hero",
        "debt-figures",
        "debt-over-time",
        "debt-list",
        "debt-what-if",
        "debt-calculators",
        "debt-help-link",
      ];
      expect(testIdsInOrder().filter((id) => order.includes(id))).toEqual(order);
      // The title is the header's page title (AppHeader), not repeated in the page.
      expect(screen.queryByRole("header", { name: "Cards and loans" })).toBeNull();
      expect(
        screen.getByText(
          "See what you owe and an estimate of when it would be paid off at minimum payments.",
        ),
      ).toBeOnTheScreen();
    });
  });

  describe("states", () => {
    it("loading: nothing at first, then the hero's blocks after 200ms, then the figures", async () => {
      let answer: (rows: unknown) => void = () => undefined;
      const h = ownerHousehold();
      await debt(
        fakeApi(
          routes(h, {
            "GET /budget-entries": () =>
              new Promise((r) => {
                answer = r;
              }),
          }),
        ),
      );
      await settle();
      expect(screen.queryByTestId("debt-hero-loading")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(250));
      expect(screen.getByLabelText("Loading your debts")).toBeOnTheScreen();
      await act(async () => answer(h.budgetEntries));
      await act(async () => jest.advanceTimersByTimeAsync(500));
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
    });

    it("no debts: web's empty words and Add a debt, never £0", async () => {
      const props = await debt(
        fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
      );
      expect(await screen.findByText("No debts added")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Add a credit card or loan to see when it would be paid off at your minimum payments.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
      // Web's empty Debt picture (A11): empty-debt is 300 by 304 grid units.
      expect(
        StyleSheet.flatten(
          screen.getByTestId("debt-empty-picture", { includeHiddenElements: true }).props.style,
        ),
      ).toMatchObject({ aspectRatio: 300 / 304 });
      expect(screen.queryByTestId("debt-hero")).toBeNull();
      expect(screen.queryByTestId("debt-overdrawn-current")).toBeNull();
      // The help line is for everyone, no debts included.
      expect(screen.getByTestId("debt-help-link")).toBeOnTheScreen();
      // The empty state's button is the one way in: no page action for the plus menu, as on web.
      expect(props.probe.actions()).toEqual([]);
      await user().press(screen.getByRole("button", { name: "Add a debt" }));
      expect(props.onAddDebt).toHaveBeenCalledTimes(1);
    });

    it("no debts but an overdrawn current account: web's sentence with Home's figure", async () => {
      await debt(
        fakeApi(routes(household([{ name: "Current account", type: "Current", balance: -350 }]))),
      );
      expect(await screen.findByText("No debts added")).toBeOnTheScreen();
      expect(screen.getByTestId("debt-overdrawn-current").props.children).toBe(
        "Your current account is £350 below zero. That is counted in your net worth on Home.",
      );
    });

    it("lists an overdrawn current account after the debts, read-only, opening the account", async () => {
      const h = household([
        {
          name: "Card",
          type: "Credit Card",
          balance: -1200,
          interestRate: 0,
          monthlyContribution: 100,
        },
        { name: "Everyday", type: "Current", balance: -350, creditLimit: 500 },
      ]);
      const props = await debt(fakeApi(routes(h)));
      const id = h.idOf("Everyday");
      const row = await screen.findByTestId(`debt-list-overdrawn-${id}`);
      // The name, the detail, then 350 below zero to the pound.
      expect(row).toHaveTextContent(
        "EverydayCurrent account below zero · Overdraft limit £500£350",
      );
      // The hero holds both: 1,200 (card) + 350 (overdrawn) = 1,550.
      expect(screen.getByTestId("debt-hero")).toHaveTextContent(
        "Cards and loans£1,550Across 1 debt",
      );
      await user().press(row);
      expect(props.onOpenAccount).toHaveBeenCalledWith(id);
      expect(props.onEditDebt).not.toHaveBeenCalled();
    });

    it("a failed read is an error with Try again, never No debts added", async () => {
      let down = true;
      const h = ownerHousehold();
      await debt(
        fakeApi(
          routes(h, {
            "GET /budget-entries": () => (down ? fail("unavailable", 503) : h.budgetEntries),
          }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("debt-error")).toBeOnTheScreen();
      expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
      expect(screen.queryByText("No debts added")).toBeNull();
      down = false;
      await user().press(screen.getByTestId("debt-retry"));
      await settle();
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
    });

    it("terms not agreed: the terms screen, not an error", async () => {
      const h = ownerHousehold();
      await debt(
        fakeApi(routes(h, { "GET /accounts": () => fail("forbidden", 403, "terms_not_accepted") })),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(
        screen.getByRole("header", {
          name: "Please check our terms and privacy notice",
        }),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("debt-error")).toBeNull();
    });

    it("out of step: the profile holds a value this version cannot read", async () => {
      const h = ownerHousehold();
      await debt(
        fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, taxRegion: "MARS" }) })),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("debt-error")).toBeOnTheScreen();
      expect(screen.queryByText("Check your connection and try again.")).toBeNull();
    });

    it("offline: the saved figures with no Add a debt and read-only rows; the what-if stays", async () => {
      const { probe } = await debt(fakeApi(routes(ownerHousehold())), { offline: true });
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(probe.actions()).toEqual([]);
      expect(screen.queryByRole("link", { name: /^Car loan/ })).toBeNull();
      expect(screen.getByLabelText("Car loan, Loan, £8,400")).toBeOnTheScreen();
      expect(screen.getByTestId("debt-what-if-toggle")).toBeOnTheScreen();
      expect(screen.queryByText("Set a month to finish by")).toBeNull();
    });

    it("the what-if's Update your details scrolls to Your debts and moves focus to its heading", async () => {
      const focus = jest
        .spyOn(AccessibilityInfo, "setAccessibilityFocus")
        .mockImplementation(() => {});
      const focusEvent = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(() => {});
      await debt(fakeApi(routes(ownerHousehold())));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      await fireEvent(screen.getByTestId("debt-list-section"), "layout", {
        nativeEvent: { layout: { x: 0, y: 640, width: 358, height: 300 } },
      });
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
      await user().press(screen.getByTestId("debt-what-if-toggle"));
      await user().press(screen.getByRole("button", { name: "Update your details" }));
      expect(scrollTo).toHaveBeenCalledWith({ y: 640, animated: false });
      // One focus move to the "Your debts" heading, by node or by event.
      expect(focus.mock.calls.length + focusEvent.mock.calls.length).toBe(1);
      if (focusEvent.mock.calls.length) {
        expect(focusEvent.mock.calls[0]?.[1]).toBe("focus");
      }
    });

    it("offline with a rate missing: the prompt without its button", async () => {
      await debt(fakeApi(routes(renterHousehold())), { offline: true });
      expect(
        await screen.findByText("Add the rate for your debt to see your debt-free date"),
      ).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: "Add a rate" })).toBeNull();
    });
  });

  describe("the what-if", () => {
    it("starts closed; an extra payment sends no request and changes no saved figure", async () => {
      const api = fakeApi(routes(ownerHousehold()));
      await debt(api);
      await screen.findByLabelText(OWNER_HERO);
      // Closed, with web's summary from the saved figures.
      expect(
        screen.getByText(
          "Starting from your debts of £9,600 and minimum payments of £305 a month.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("pay-extra-extra")).toBeNull();
      const sent = api.calls.length;
      const u = user();
      await u.press(screen.getByRole("button", { name: "Show estimate: pay more each month" }));
      expect(screen.getByText("Type an amount to see what changes")).toBeOnTheScreen();
      await u.type(screen.getByTestId("pay-extra-extra"), "100");
      await settle();
      // The engine: £100 extra clears both 10 months sooner than minimum payments alone.
      expect(screen.getByTestId("pay-extra-outcome").props.children).toBe(
        "Debt-free 10 months sooner",
      );
      expect(api.calls.length).toBe(sent);
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(screen.getByLabelText("Debt-free date, January 2030, Estimate")).toBeOnTheScreen();
      expect(screen.getByLabelText("Paying each month, £305, Minimum payments")).toBeOnTheScreen();
      // Reset puts it back; still nothing sent.
      await u.press(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(screen.getByText("Type an amount to see what changes")).toBeOnTheScreen();
      expect(api.calls.length).toBe(sent);
    });

    it("Try £135 a month: the budget's left over, by hand", async () => {
      await debt(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Show estimate: pay more each month" }));
      // By hand (personas.ts HOMEOWNER budget): in 3,450; essentials 1,250 + 190 + 140 + 45 + 55 +
      // 30 + 265 + 520 + 180 = 2,675, other 120 + 40 + 180 = 340, savings 100 + 200 = 300; left
      // over 3,450 - 3,315 = 135.
      await u.press(screen.getByRole("button", { name: "Try £135 a month" }));
      expect(screen.getByTestId("pay-extra-extra").props.value).toBe("135");
      expect(screen.queryByTestId("pay-extra-use-left-over")).toBeNull();
    });

    it("no budget: the link opens the Budget tab, and the notice says the left over is not known", async () => {
      const h = ownerHousehold();
      const props = await debt(fakeApi(routes({ ...h, budgetEntries: [] })));
      await screen.findByLabelText(OWNER_HERO);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Show estimate: pay more each month" }));
      expect(screen.getByTestId("debt-what-if-notice-lead")).toHaveTextContent(
        /^We do not know what you have left over each month, so these results assume you can afford the extra payment you choose\.$/,
      );
      expect(screen.getAllByText("Guidance, not advice.")).toHaveLength(1);
      await u.press(
        screen.getByRole("link", {
          name: "Set up your budget to see what you have left over each month",
        }),
      );
      expect(props.onOpenBudget).toHaveBeenCalledTimes(1);
    });
  });

  describe("links and edits", () => {
    it("a row opens S8's edit form for that debt; the plus menu's Add a debt opens the add form", async () => {
      const h = ownerHousehold();
      const props = await debt(fakeApi(routes(h)));
      await screen.findByLabelText(OWNER_HERO);
      const u = user();
      await u.press(screen.getByRole("link", { name: /^Car loan/ }));
      expect(props.onEditDebt).toHaveBeenCalledWith(h.idOf("Car loan"));
      // No add button on the page (build spec, 10 Dec 2026): it is the plus menu's "On this page".
      expect(screen.queryByRole("button", { name: "Add a debt" })).toBeNull();
      expect(props.probe.actions().map(({ label, sameAs }) => [label, sameAs])).toEqual([
        ["Add a debt", "addDebt"],
      ]);
      await props.probe.press("Add a debt");
      expect(props.onAddDebt).toHaveBeenCalledTimes(1);
    });

    it("UK debt calculators opens the app's calculators list", async () => {
      const props = await debt(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      const u = user();
      await u.press(screen.getByRole("link", { name: "UK debt calculators" }));
      expect(props.onOpenCalculators).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });
  });

  describe("no finance shaming", () => {
    it.each([
      ["light", light],
      ["dark", dark],
    ] as const)("no danger or warning colour anywhere in %s", async (scheme, set) => {
      await debt(fakeApi(routes(renterHousehold())), { scheme });
      await screen.findByLabelText("Cards and loans, £1,800, Across 1 debt");
      const json = treeText();
      for (const token of [
        "status.danger.text",
        "status.danger.solid",
        "status.danger.bg",
        "status.danger.border",
        "status.warning.text",
        "status.warning.solid",
        "status.warning.bg",
      ] as const) {
        expect(json).not.toContain(JSON.stringify(set.colors[token]));
        // As an svg brush too: react-native-svg hands colours to native as ARGB integers.
        expect(json).not.toContain(`"payload":${argb(set.colors[token])}`);
      }
      // The debt stamp is inked apricot, the chart's debt colour (IconTile).
      expect(json).toContain(`"payload":${argb(set.colors["chart.series3"])}`);
    });

    it("no warning icon: only the tile's glyph, the chevrons and the info buttons are drawn", async () => {
      await debt(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText("Cards and loans, £1,800, Across 1 debt");
      const json = treeText();
      // lucide's triangle-alert and circle-alert paths: neither is in the app's shapes, nor here.
      expect(json).not.toContain("m21.73 18-8-14");
      expect(json).not.toContain('"x1":"12","x2":"12","y1":"8","y2":"12"');
    });
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    it("from 840 the extra payment sits beside the outcome; Your debts stays full width", async () => {
      await debt(fakeApi(routes(ownerHousehold())));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      await user().press(screen.getByTestId("debt-what-if-toggle"));
      await layOutScreen("debt", 839);
      expect(flow("pay-extra")).toBeUndefined();
      await layOutScreen("debt", 840);
      expect(flow("pay-extra")).toBe("row");
      expect(
        within(screen.getByTestId("pay-extra-controls")).getByTestId("pay-extra-extra"),
      ).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("pay-extra-results")).getByTestId("pay-extra-result"),
      ).toBeOnTheScreen();
      // "Your debts" is outside the zone, a direct part of the page.
      expect(within(screen.getByTestId("debt-what-if")).queryByTestId("debt-list")).toBeNull();
    });

    it("keeps the typed extra as the tablet turns across 840", async () => {
      await debt(fakeApi(routes(ownerHousehold())));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      await layOutScreen("debt", 1024);
      await user().press(screen.getByTestId("debt-what-if-toggle"));
      const input = screen.getByTestId("pay-extra-extra");
      await fireEvent.changeText(input, "100");
      await layOutScreen("debt", 839);
      expect(flow("pay-extra")).toBeUndefined();
      expect(screen.getByTestId("pay-extra-extra")).toBe(input);
      expect(input).toHaveDisplayValue("100");
      await layOutScreen("debt", 840);
      expect(screen.getByTestId("pay-extra-extra")).toBe(input);
      expect(input).toHaveDisplayValue("100");
    });

    it("on a wide page Update your details still scrolls to Your debts and focuses its heading", async () => {
      await debt(fakeApi(routes(ownerHousehold())));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      await layOutScreen("debt", 1024);
      // The list sits straight in the page's scroll content, in no grid or split, so its layout y
      // is the scroll offset.
      const section = screen.getByTestId("debt-list-section");
      const content = section.parent;
      expect(content?.parent?.type).toBe("RCTScrollView");
      expect(content?.parent?.children).toContain(content);
      await fireEvent(section, "layout", {
        nativeEvent: { layout: { x: 0, y: 512, width: 944, height: 300 } },
      });
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
      await user().press(screen.getByTestId("debt-what-if-toggle"));
      expect(flow("pay-extra")).toBe("row");
      // Watched from here, so only the focus move this press makes is counted.
      const focus = jest
        .spyOn(AccessibilityInfo, "setAccessibilityFocus")
        .mockImplementation(() => {});
      const focusEvent = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(() => {});
      await user().press(screen.getByRole("button", { name: "Update your details" }));
      expect(scrollTo).toHaveBeenCalledWith({ y: 512, animated: false });
      // One focus move to the "Your debts" heading, by node or by event.
      expect(focus.mock.calls.length + focusEvent.mock.calls.length).toBe(1);
      if (focusEvent.mock.calls.length) {
        expect(focusEvent.mock.calls[0]?.[1]).toBe("focus");
      }
    });
  });
});

describe("outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("keeps the debts and leaves out the UK calculators and MoneyHelper", async () => {
    const h = ownerHousehold();
    await debt(
      fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, country: "IE" }) })),
    );
    expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
    await settle();
    expect(screen.queryByTestId("debt-help-link")).toBeNull();
    expect(screen.queryByRole("link", { name: /calculators/i })).toBeNull();
    expect(treeText()).not.toMatch(/\bUK\b|MoneyHelper/);
  });
});
