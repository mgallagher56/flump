import { dark, light } from "@flump/tokens/native";
import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { renterHousehold } from "../../features/budget/budgetTestData";
import type { Household } from "../../features/check-in/checkInTestData";
import { NOW, routes } from "../../features/check-in/checkInTestData";
import { ownerHousehold } from "../../features/mortgage/mortgageTestData";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { styleOf } from "../../testing/pageLayout";
import { pageContentSide } from "../../testing/pageSide";
import { layOutScreen } from "../../testing/pageWidth";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MortgageEstimates } from "./MortgageEstimates";

type Api = ReturnType<typeof fakeApi>;

const shell = (offline: boolean): Shell => ({
  offline,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  webAppOrigin: null,
});

async function estimates(
  api: Api,
  { offline = false, scheme = "light" }: { offline?: boolean; scheme?: "light" | "dark" } = {},
) {
  const props = {
    onSignOut: jest.fn(),
    onOpenPay: jest.fn(),
    onOpenBudget: jest.fn(),
    onOpenRateChange: jest.fn(),
  };
  const { ui } = withApi(
    <ThemeProvider scheme={scheme}>
      <ShellContext.Provider value={shell(offline)}>
        <MortgageEstimates {...props} marketingOrigin="https://m.test.invalid" now={NOW} />
      </ShellContext.Provider>
    </ThemeProvider>,
    api.client,
  );
  await render(ui);
  return props;
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

/**
 * The home owner (personas.ts HOMEOWNER) with the pension question answered (5%, not by salary
 * sacrifice): with it unanswered the take-home, and so the figure, is unknown on web too.
 */
const owner = (): Household => {
  const h = ownerHousehold();
  return { ...h, profile: { ...h.profile, pensionPercent: 5, isSalarySacrifice: false } };
};

/** The renter with no salary or take-home saved and no income row: the figure is unknown. */
const noSalary = (): Household => {
  const h = renterHousehold();
  return {
    ...h,
    profile: { ...h.profile, annualSalary: null, monthlyTakeHome: null },
    budgetEntries: h.budgetEntries.filter((row) => !row.isIncome),
  };
};

/** The hero as a screen reader hears it: its label, then the figure. */
const heroText = (): string => {
  const label: unknown = screen.getByLabelText(/^Left each month before housing, /).props
    .accessibilityLabel;
  return String(label);
};

/** Whether the zone's one notice leads with "Unverified estimate." before its fixed words. */
const leads = () =>
  within(screen.getByTestId("mortgage-estimates-zone-notice")).queryByText(
    /^Unverified estimate\. /,
  ) !== null;

/** The drawn tree as text, without the refresh control's owner chain (it holds every token). */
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

beforeAll(async () => {
  await estimates(fakeApi(routes(owner())));
  await screen.findByTestId("mortgage-estimates-hero");
  await screen.unmount();
}, 30_000);

describe("MortgageEstimates", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("phone equals web", () => {
    it("the home owner: the figure, the strip of three and the mortgage payment fact", async () => {
      await estimates(fakeApi(routes(owner())));
      // By hand, 2026/27 England: £58,000 less a 5% pension (£2,900) is £55,100 taxable. Tax:
      // 20% of £37,700 is £7,540, plus 40% of £4,830 (55,100 - 50,270) is £1,932: £9,472. NI on
      // £58,000: 8% of £37,700 (£3,016) plus 2% of £7,730 (£154.60): £3,170.60. Take-home
      // 58,000 - 2,900 - 9,472 - 3,170.60 = £42,457.40 a year, £3,538 a month.
      expect(await screen.findByLabelText("Take-home pay, £3,538")).toBeOnTheScreen();
      // Essentials less housing: 190 + 140 + 45 + 55 + 30 + 520 + 180 = £1,160. The £265 "Car loan
      // payment" under bills is the car loan's own payment, so it is with the debts.
      expect(screen.getByLabelText("Essentials without housing, £1,160")).toBeOnTheScreen();
      // Debt payments: the car loan's £265 and the card's £40 a month = £305.
      expect(screen.getByLabelText("Debt payments, £305")).toBeOnTheScreen();
      // 3,538.12 - 1,160 - 305 = 2,073.12: £2,073.
      expect(heroText()).toContain("Left each month before housing");
      expect(heroText()).toContain("£2,073");
      expect(screen.getByLabelText("Current mortgage payment, £1,250 a month")).toBeOnTheScreen();
      // Planned savings 100 + 200 = £300; other spending 120 + 40 + 180 = £340.
      // Each amount is read as part of its switch's name.
      expect(
        screen.getByRole("switch", { name: "Subtract planned savings, £300 a month" }),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("switch", { name: "Subtract other spending, £340 a month" }),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Estimates of a loan size and monthly payment, from your figures and the assumptions you set.",
        ),
      ).toBeOnTheScreen();
    });

    it("the renter: the same words, rent as a plain fact, and the zone from the figure", async () => {
      await estimates(fakeApi(routes(renterHousehold())));
      // Take-home £2,087 (Pay.test.tsx works it out: £32,000, 5% pension, Plan 2). Essentials
      // less rent 115 + 80 + 40 + 250 + 120 = £605; the card's £60 a month, once; 2,087 - 605 -
      // 60 = £1,422.
      expect(await screen.findByLabelText("Take-home pay, £2,087")).toBeOnTheScreen();
      expect(screen.getByLabelText("Essentials without housing, £605")).toBeOnTheScreen();
      expect(screen.getByLabelText("Debt payments, £60")).toBeOnTheScreen();
      expect(heroText()).toContain("£1,422");
      expect(screen.getByLabelText("Current rent, £950 a month")).toBeOnTheScreen();
      // The zone starts from the figure as the payment and the saved salary as the income.
      expect(screen.getByLabelText("Monthly payment")).toHaveDisplayValue("1,422");
      expect(screen.getByLabelText("Term in years")).toHaveDisplayValue("25");
      expect(
        screen.getByText("Enter an interest rate or add a deposit to see an estimated loan."),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("radio", { name: /From income/ }));
      // By hand: 32,000 x 4 = 128,000 and 32,000 x 4.5 = 144,000.
      expect(screen.getByLabelText("Yearly income before tax")).toHaveDisplayValue("32,000");
      expect(
        screen.getByTestId("estimate-tools-income-outcome-headline").props.accessibilityLabel,
      ).toBe(
        "Estimated borrowing range, ~£128,000 to ~£144,000, Based on £32,000 yearly income at 4 to 4.5 times income.",
      );
    });

    it("no salary: the figure's prompt and Your details say Income, and open Income and Budget", async () => {
      const props = await estimates(fakeApi(routes(noSalary())));
      expect(
        await screen.findByText(
          "Add your salary in Income and your essentials in Budget to see what your figures leave.",
        ),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Add your salary in Income and your essentials in Budget to see what your figures leave each month before housing.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Open Income" }));
      expect(props.onOpenPay).toHaveBeenCalledTimes(1);
      await user().press(screen.getByRole("button", { name: "Open Budget" }));
      expect(props.onOpenBudget).toHaveBeenCalledTimes(1);
      // The zone still works from typed figures: £1,000 at 5% over 25 years.
      expect(screen.getByLabelText("Monthly payment")).toHaveDisplayValue("");
      const u = user();
      await u.type(screen.getByLabelText("Monthly payment"), "1000");
      await u.type(screen.getByLabelText("Interest rate"), "5");
      // By hand: 1,000 x (1 - 1.0041667^-300) / 0.0041667 = 171,059: ~£171,000.
      expect(screen.getByText("~£171,000")).toBeOnTheScreen();
    });
  });

  describe("saved and scenario stay apart", () => {
    it("a scenario input sends no request and leaves the hero unchanged", async () => {
      const api = fakeApi(routes(owner()));
      await estimates(api);
      await screen.findByLabelText("Take-home pay, £3,538");
      const before = heroText();
      const sent = api.calls.length;
      const u = user();
      // The zone starts from the mortgage's own saved rate, so a loan shows before anything is typed.
      expect(screen.getByLabelText("Interest rate")).toHaveDisplayValue("4.5");
      await u.clear(screen.getByLabelText("Interest rate"));
      await u.type(screen.getByLabelText("Interest rate"), "5");
      // By hand: 2,073 x 171.059 (5% over 300 months, as above) = 354,605: ~£355,000.
      expect(screen.getByText("~£355,000")).toBeOnTheScreen();
      await u.press(screen.getByRole("radio", { name: /From income/ }));
      await u.clear(screen.getByLabelText("Yearly income before tax"));
      await u.type(screen.getByLabelText("Yearly income before tax"), "70000");
      await act(async () => jest.advanceTimersByTimeAsync(2000));
      expect(api.calls.length).toBe(sent);
      expect(heroText()).toBe(before);
      expect(screen.getByLabelText("Take-home pay, £3,538")).toBeOnTheScreen();
      // Reset puts every input back, and sends nothing either.
      await u.press(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(screen.getByLabelText("Yearly income before tax")).toHaveDisplayValue("58,000");
      expect(api.calls.length).toBe(sent);
    });

    it("the switches change the hero and send nothing", async () => {
      const api = fakeApi(routes(renterHousehold()));
      await estimates(api);
      await screen.findByLabelText("Take-home pay, £2,087");
      const sent = api.calls.length;
      const u = user();
      await u.press(screen.getByRole("switch", { name: /^Subtract planned savings, / }));
      // 1,422 less £150 planned savings = £1,272.
      expect(heroText()).toContain("£1,272");
      await u.press(screen.getByRole("switch", { name: /^Subtract other spending, / }));
      // 1,272 less other spending 90 + 25 + 80 = £195: £1,077.
      expect(heroText()).toContain("£1,077");
      // The zone's payment follows the figure while it is not typed.
      expect(screen.getByLabelText("Monthly payment")).toHaveDisplayValue("1,077");
      expect(api.calls.length).toBe(sent);
    });
  });

  describe("states", () => {
    it("loading: nothing at first, then the hero's blocks after 200ms", async () => {
      let answer: ((rows: unknown) => void) | undefined;
      const h = owner();
      await estimates(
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
      expect(screen.queryByTestId("mortgage-estimates-hero-loading")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(250));
      expect(screen.getByLabelText("Loading your mortgage estimates")).toBeOnTheScreen();
      await act(async () => answer?.(h.budgetEntries));
      await act(async () => jest.advanceTimersByTimeAsync(500));
      expect(heroText()).toContain("£2,073");
    });

    it("a failed read is an error with Try again, never an empty page", async () => {
      let down = true;
      const h = owner();
      await estimates(
        fakeApi(
          routes(h, {
            "GET /budget-entries": () => (down ? fail("unavailable", 503) : h.budgetEntries),
          }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("mortgage-estimates-error")).toBeOnTheScreen();
      expect(screen.getByText("We could not show your mortgage estimates")).toBeOnTheScreen();
      expect(screen.queryByTestId("mortgage-estimates-hero")).toBeNull();
      down = false;
      await user().press(screen.getByTestId("mortgage-estimates-retry"));
      await act(async () => jest.advanceTimersByTimeAsync(500));
      expect(heroText()).toContain("£2,073");
    });

    it("terms not agreed: the terms screen", async () => {
      await estimates(
        fakeApi(
          routes(owner(), {
            "GET /budget-entries": () => fail("forbidden", 403, "terms_not_accepted"),
          }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(
        screen.getByRole("header", {
          name: "Please check our terms and privacy notice on the website",
        }),
      ).toBeOnTheScreen();
    });

    it("out of step: a profile value this version cannot read is an error, not the connection", async () => {
      const h = owner();
      await estimates(
        fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, housingStatus: 7 }) })),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("mortgage-estimates-error")).toBeOnTheScreen();
      expect(screen.queryByText("Check your connection and try again.")).toBeNull();
    });

    it("offline: the saved figures show and the tools still work, sending nothing", async () => {
      const api = fakeApi(routes(owner()));
      await estimates(api, { offline: true });
      await screen.findByLabelText("Take-home pay, £3,538");
      const sent = api.calls.length;
      await user().clear(screen.getByLabelText("Interest rate"));
      await user().type(screen.getByLabelText("Interest rate"), "5");
      expect(screen.getByText("~£355,000")).toBeOnTheScreen();
      expect(screen.getByRole("switch", { name: /^Subtract planned savings, / })).toBeOnTheScreen();
      expect(api.calls.length).toBe(sent);
    });
  });

  describe("the zone", () => {
    it("web's title, its standing notice, then the one projection notice", async () => {
      await estimates(fakeApi(routes(owner())));
      await screen.findByLabelText("Take-home pay, £3,538");
      expect(screen.getByRole("header", { name: "Estimate a mortgage" })).toBeOnTheScreen();
      expect(
        screen.getByText(
          "This is an estimate from your figures and the assumptions shown. It is not a lender's decision or a mortgage offer.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getAllByTestId("mortgage-estimates-zone-notice")).toHaveLength(1);
    });
  });

  describe("stamp duty and If rates change", () => {
    it("stamp duty: closed under the tools, the place never prefilled, the lead only with a figure", async () => {
      const api = fakeApi(routes(owner()));
      await estimates(api);
      await screen.findByLabelText("Take-home pay, £3,538");
      const before = heroText();
      const sent = api.calls.length;
      expect(screen.queryByLabelText("Where is the property?")).toBeNull();
      expect(leads()).toBe(false);
      const u = user();
      await u.press(screen.getByTestId("mortgage-estimates-stamp-duty-toggle"));
      // No rate and no deposit: the tool has no price, so the section asks for one.
      expect(screen.getByLabelText("Property price")).toHaveDisplayValue("");
      for (const name of ["England or Northern Ireland", "Scotland", "Wales"]) {
        expect(screen.getByRole("radio", { name })).not.toBeChecked();
      }
      await u.type(screen.getByLabelText("Property price"), "300000");
      expect(screen.getByLabelText("Property price")).toHaveDisplayValue("300,000");
      expect(leads()).toBe(false);
      await u.press(screen.getByRole("radio", { name: "England or Northern Ireland" }));
      // Still no figure until the first-time buyer question is answered.
      expect(screen.queryByTestId("mortgage-estimates-stamp-duty-figure")).toBeNull();
      expect(leads()).toBe(false);
      await u.press(screen.getByRole("radio", { name: "No" }));
      // By hand, SDLT on £300,000: 2% of £125,000 (£2,500) plus 5% of £50,000 (£2,500): £5,000.
      expect(screen.getByTestId("mortgage-estimates-stamp-duty-figure").props.children).toBe(
        "Estimated stamp duty: ~£5,000",
      );
      expect(leads()).toBe(true);
      // Wales names its own tax.
      await u.press(screen.getByRole("radio", { name: "Wales" }));
      // By hand, LTT on £300,000: 6% of £75,000: £4,500.
      expect(screen.getByTestId("mortgage-estimates-stamp-duty-figure").props.children).toBe(
        "Estimated Land Transaction Tax: ~£4,500",
      );
      await act(async () => jest.advanceTimersByTimeAsync(2000));
      expect(api.calls.length).toBe(sent);
      expect(heroText()).toBe(before);
      // Reset takes the place back off as well: never prefilled, the lead gone.
      await u.press(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(screen.getByRole("radio", { name: "Wales" })).not.toBeChecked();
      expect(leads()).toBe(false);
    });

    it("stamp duty from the tool's price: the tax comes off the deposit, and no figure where the engine gives none", async () => {
      await estimates(fakeApi(routes(owner())));
      await screen.findByLabelText("Take-home pay, £3,538");
      const u = user();
      await u.type(screen.getByLabelText("Interest rate"), "5");
      await u.press(screen.getByTestId("estimate-tools-payment-deposit-toggle"));
      await u.type(screen.getByLabelText("Deposit"), "30000");
      await u.press(screen.getByTestId("mortgage-estimates-stamp-duty-toggle"));
      expect(
        screen.getByText(
          "Worked out on the property price in your estimate above, and taken off your deposit with other buying costs.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByLabelText("Property price")).toBeNull();
      await u.press(screen.getByRole("radio", { name: "Scotland" }));
      await u.press(screen.getByRole("radio", { name: "Yes" }));
      // Scotland names its own tax.
      expect(screen.getByTestId("mortgage-estimates-stamp-duty-figure").props.children).toMatch(
        /^Estimated Land and Buildings Transaction Tax: ~£[\d,]+(\.\d\d)?$/,
      );
      expect(leads()).toBe(true);
      // With the typed rate cleared and the deposit in, no default band fits once the tax is off:
      // the engine gives no figure, so none shows and the lead goes.
      await u.clear(screen.getByLabelText("Interest rate"));
      await u.clear(screen.getByLabelText("Deposit"));
      await u.type(screen.getByLabelText("Deposit"), "1000");
      expect(screen.queryByTestId("mortgage-estimates-stamp-duty-figure")).toBeNull();
      expect(leads()).toBe(false);
    });

    it("no If rates change tool: a saved mortgage gets a link to the rate change on Mortgage", async () => {
      const api = fakeApi(routes(owner()));
      const props = await estimates(api);
      await screen.findByLabelText("Take-home pay, £3,538");
      // Choice F: two tools only, the rate change lives on Mortgage with the real loan.
      expect(screen.queryByRole("radio", { name: /If rates change/ })).toBeNull();
      const sent = api.calls.length;
      await user().press(
        screen.getByRole("link", { name: "See what a rate change would do to your mortgage" }),
      );
      expect(props.onOpenRateChange).toHaveBeenCalledTimes(1);
      expect(api.calls.length).toBe(sent);
    });

    it.each([
      ["no saved rate", { interestRate: null }],
      ["a £0 balance", { balance: 0 }],
    ])("with %s, the rate change link is not offered", async (_case, change) => {
      const h = owner();
      const accounts = h.accounts.map((a) => (a.type === "Mortgage" ? { ...a, ...change } : a));
      await estimates(fakeApi(routes({ ...h, accounts })));
      await screen.findByLabelText("Take-home pay, £3,538");
      expect(screen.getByRole("radio", { name: /From a monthly payment/ })).toBeOnTheScreen();
      expect(screen.queryByTestId("estimates-rate-change-link")).toBeNull();
    });

    it("a renter with no mortgage is not offered the rate change link", async () => {
      await estimates(fakeApi(routes(renterHousehold())));
      await screen.findByRole("radio", { name: /From a monthly payment/ });
      expect(screen.queryByTestId("estimates-rate-change-link")).toBeNull();
    });
  });

  describe("no finance shaming", () => {
    it("the word affordable appears nowhere", async () => {
      await estimates(fakeApi(routes(owner())));
      await screen.findByLabelText("Take-home pay, £3,538");
      expect(treeText()).not.toMatch(/afford/i);
      await user().press(screen.getByRole("radio", { name: /From income/ }));
      expect(treeText()).not.toMatch(/afford/i);
    });

    it.each([
      ["light", light],
      ["dark", dark],
    ] as const)(
      "a negative figure is a minus sign in the default ink, no red, in %s",
      async (scheme, set) => {
        // The renter with £1,500 more essentials: 2,087 - 2,105 - 60 = -78.
        const h = renterHousehold();
        const rows = h.budgetEntries.map((row) =>
          row.name === "Groceries" ? { ...row, amount: 1750 } : row,
        );
        await estimates(fakeApi(routes({ ...h, budgetEntries: rows })), { scheme });
        await screen.findByLabelText("Take-home pay, £2,087");
        expect(heroText()).toMatch(/minus £78|-£78/);
        const json = treeText();
        for (const token of [
          "status.danger.text",
          "status.danger.solid",
          "status.danger.bg",
          "status.warning.text",
          "status.warning.solid",
          "status.warning.bg",
        ] as const) {
          expect(json).not.toContain(JSON.stringify(set.colors[token]));
        }
      },
    );
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    it("runs wide from 840: web's 1,200 column, the 720 column under it", async () => {
      await estimates(fakeApi(routes(owner())));
      await screen.findByLabelText("Take-home pay, £3,538");
      // 839: the 720 column in the middle, (839 - 720) / 2 rounded up = 60 either side.
      await layOutScreen("mortgage-estimates", 839);
      expect(pageContentSide()).toBe(60);
      // 840: wide, the 40 gutter; 1376: (1376 - 1200) / 2 = 88 either side.
      await layOutScreen("mortgage-estimates", 840);
      expect(pageContentSide()).toBe(40);
      await layOutScreen("mortgage-estimates", 1376);
      expect(pageContentSide()).toBe(88);
    });

    it("keeps a typed property price and an open section as the tablet turns across 840, split from 840", async () => {
      await estimates(fakeApi(routes(owner())));
      await screen.findByLabelText("Take-home pay, £3,538");
      await layOutScreen("mortgage-estimates", 1024);
      const u = user();
      await u.press(screen.getByTestId("mortgage-estimates-stamp-duty-toggle"));
      const price = screen.getByLabelText("Property price");
      await u.type(price, "300000");
      for (const width of [839, 840]) {
        await layOutScreen("mortgage-estimates", width);
        // The tool and the stamp duty section put their inputs beside their outcome from 840 only.
        for (const id of ["estimate-tools-payment", "mortgage-estimates-stamp-duty-split"]) {
          expect(styleOf(id).flexDirection).toBe(width < 840 ? undefined : "row");
        }
        expect(screen.getByLabelText("Property price")).toBe(price);
        expect(price).toHaveDisplayValue("300,000");
      }
    });
  });
});
