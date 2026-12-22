import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { NavigationRouteContext } from "expo-router/react-navigation";
import { useEffect } from "react";
import { AccessibilityInfo, Dimensions, Linking } from "react-native";
import { Text } from "../../components/Text/Text";
import { SETTLE_MS } from "../../components/ToolOutcome/ToolOutcome";
import { setScrollingTitle } from "../../navigation/scrollingTitle";
import { TOOL_ITEMS } from "../../navigation/toolItems";
import type { ToolSlug } from "../../navigation/toolItems";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Calculator } from "./Calculator";

/** The clock web's characterisation run uses (calculators.characterisation.test.tsx). */
const NOW = new Date("2026-12-04T12:00:00Z");

const GUIDE = (slug: string) => ({ url: `https://app.test.invalid/tools/${slug}`, exact: true });

const DEBT = "uk-debt-snowball-vs-avalanche-calculator";
const ZERO = "0-percent-balance-transfer-payoff-calculator";
const OVERDRAFT = "overdraft-cost-and-payoff-calculator";
const MORTGAGE = "mortgage-overpayment-vs-isa-calculator";
const BUILT: ReadonlyArray<ToolSlug> = [DEBT, ZERO, OVERDRAFT, MORTGAGE];

async function show(
  slug: ToolSlug,
  {
    scheme = "light",
    exact = true,
    routeKey,
  }: { scheme?: "light" | "dark"; exact?: boolean; routeKey?: string } = {},
) {
  // No ApiProvider and no ShellContext: a tool that read anything would throw here.
  const page = (
    <ThemeProvider scheme={scheme}>
      <Calculator
        slug={slug}
        guide={exact ? GUIDE(slug) : { url: "https://site.test.invalid", exact: false }}
      />
    </ThemeProvider>
  );
  await render(
    routeKey === undefined ? (
      page
    ) : (
      <NavigationRouteContext.Provider value={{ key: routeKey, name: "calculators/[slug]" }}>
        {page}
      </NavigationRouteContext.Provider>
    ),
  );
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

/** Replaces a field's text, as a person clearing it and typing. */
async function retype(testID: string, text: string) {
  const u = user();
  await u.clear(screen.getByTestId(testID));
  if (text) {
    await u.type(screen.getByTestId(testID), text);
  }
}

/** A layout event for a measured view, `height` points tall. */
const layout = (height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width: 320, height } },
});

const headline = () => screen.getByTestId("tool-outcome-headline");
const figureIn = (testID: string) => within(screen.getByTestId(testID)).getAllByText(/./)[1];

/** The rendered tree as text, with the theme object (which refers back to itself) cut. */
function treeText(): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(screen.toJSON(), (key, value: unknown) => {
    if (key === "_owner") {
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

/** The page with its title handed over, as the header does, and a block short enough to hold. */
const showUnderTitle = async (routeKey: string) => {
  setScrollingTitle(routeKey, "Debt payoff methods compared");
  await show(DEBT, { routeKey });
  await fireEvent(
    screen.getByTestId("calculator-held"),
    "layout",
    layout(Dimensions.get("window").height / 3 - 1),
  );
};
const expectTitleFirst = () =>
  expect(screen.getAllByTestId(/^(page-title|calculator-description|calculator-outcome)$/)).toEqual(
    [
      screen.getByTestId("page-title"),
      screen.getByTestId("calculator-description"),
      screen.getByTestId("calculator-outcome"),
    ],
  );

/** The phone's text size; Jest's own window starts at 200%. */
const textSize = (fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });

describe("Calculator", () => {
  let fetchSpy: jest.SpyInstance;
  beforeEach(() => {
    textSize(1);
    jest.useFakeTimers({ now: NOW });
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    fetchSpy = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no network"));
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("overdraft", () => {
    it("web's example: £1,200 at 39.9% EAR", async () => {
      await show(OVERDRAFT);
      // By hand: 1,200 x 39.9% = £478.80 a year, shown £479; 478.80 / 12 = £39.90, shown £40.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£479");
      expect(screen.getByText("£40 a month, charged to your current account.")).toBeOnTheScreen();
    });

    it("a typed balance changes the result", async () => {
      await show(OVERDRAFT);
      await retype("tool-inputs-balance", "1000");
      // By hand: 1,000 x 39.9% = £399 a year; 399 / 12 = £33.25, shown £33.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£399");
      expect(screen.getByText("£33 a month, charged to your current account.")).toBeOnTheScreen();
    });

    it("a balance over £25,000 is held at £25,000", async () => {
      await show(OVERDRAFT);
      await retype("tool-inputs-balance", "30000");
      expect(screen.getByTestId("tool-inputs-balance")).toHaveDisplayValue("25,000");
      // By hand: 25,000 x 39.9% = £9,975 a year.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£9,975");
    });

    it("a blank balance reads as nothing owed: £0, never a refusal", async () => {
      await show(OVERDRAFT);
      await retype("tool-inputs-balance", "");
      expect(screen.getByTestId("tool-inputs-balance")).toHaveDisplayValue("");
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£0");
    });
  });

  describe("0% balance transfer", () => {
    it("web's example: £3,600, 18 months, 24.9% after", async () => {
      await show(ZERO);
      // By hand: 3,600 / 18 = £200 a month. Minimum: 2% of 3,600 = £72 (over £25), x 18 = £1,296
      // paid, leaving 3,600 - 1,296 = £2,304. First-year interest: 2,304 x 24.9% = £573.70, £574.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£200");
      expect(figureIn("tool-outcome-supporting-0")).toHaveTextContent("£2,304");
      expect(figureIn("tool-outcome-supporting-1")).toHaveTextContent("£574");
    });

    it("when the minimum alone clears it, the interest card goes", async () => {
      await show(ZERO);
      await retype("tool-inputs-balance", "100");
      // By hand: the minimum is £25 (2% of 100 is £2), x 18 = £450, more than the £100 owed.
      expect(screen.getByText("Minimum payments clear it in time.")).toBeOnTheScreen();
      expect(screen.queryByTestId("tool-outcome-supporting-1")).toBeNull();
      // 100 / 18 = £5.56, shown £6.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£6");
    });

    it("no balance: the engine's words in place of a payment", async () => {
      await show(ZERO);
      await retype("tool-inputs-balance", "0");
      expect(within(headline()).getByText("No balance to repay")).toBeOnTheScreen();
      expect(screen.getByText("Nothing is left when the deal ends.")).toBeOnTheScreen();
    });

    it("months over 48 are held at 48", async () => {
      await show(ZERO);
      await retype("tool-inputs-months", "60");
      expect(screen.getByTestId("tool-inputs-months")).toHaveDisplayValue("48");
      // By hand: 3,600 / 48 = £75 a month.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£75");
    });
  });

  describe("debt payoff methods", () => {
    it("web's example gives web's figures (calculators.characterisation.json, and by hand)", async () => {
      await show(DEBT);
      // By hand: £250 a month in all (minimums 115 + 60, extra 75); the card is 24.9% / 12 =
      // 2.075% a month, the loan 6.9% / 12 = 0.575%.
      // Highest rate first: the card takes the extra, £190 a month; the loan at £60 clears in month
      // 28 (n = -ln(1 - 1,500 x 0.00575 / 60) / ln(1.00575) = 27.1). After 27 months the card owes
      // 4,500 x 1.02075^27 - 190 x (1.02075^27 - 1) / 0.02075 = £1,049, and the whole £250 clears
      // it in 4.4 more months: month 32, December 2026 + 32 months = August 2029. Paid £7,864 for
      // £6,000 owed: £1,864 interest.
      // Smallest balance first: the loan takes the extra, £135 a month, and clears in month 12
      // (n = -ln(1 - 1,500 x 0.00575 / 135) / ln(1.00575) = 11.5). After 11 months at £115 the card
      // owes 4,500 x 1.02075^11 - 115 x (1.02075^11 - 1) / 0.02075 = £4,236, and £250 a month
      // clears it in 21.1 more: month 33, September 2029. Paid £8,131 for £6,000: £2,131 interest.
      expect(within(headline()).getByText("August 2029")).toBeOnTheScreen();
      expect(
        screen.getByText("With the highest rate first. Smallest balance first: September 2029."),
      ).toBeOnTheScreen();
      expect(figureIn("tool-outcome-supporting-0")).toHaveTextContent("£1,864");
      expect(figureIn("tool-outcome-supporting-1")).toHaveTextContent("£2,131");
    });

    it("Show details lists both methods with their time to pay off", async () => {
      await show(DEBT);
      expect(screen.queryByTestId("debt-methods-table")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Show details" }));
      expect(
        screen.getByLabelText(
          "Highest rate first, Total interest £1,864, Debt-free date August 2029, Time to pay off: 2 years 8 months",
        ),
      ).toBeOnTheScreen();
      expect(
        screen.getByLabelText(
          "Smallest balance first, Total interest £2,131, Debt-free date September 2029, Time to pay off: 2 years 9 months",
        ),
      ).toBeOnTheScreen();
    });

    it("no balances: nothing owed, no interest and no details drawer", async () => {
      await show(DEBT);
      await retype("debt-rows-d1-balance", "");
      await retype("debt-rows-d2-balance", "");
      expect(within(headline()).getByText("No balance to repay")).toBeOnTheScreen();
      expect(screen.getAllByText("No interest, as there is no balance.")).toHaveLength(2);
      expect(screen.queryByRole("button", { name: "Show details" })).toBeNull();
    });

    it("minimums of £0 and no extra: not paid off, with no figure", async () => {
      await show(DEBT);
      for (const id of ["d1", "d2"]) {
        await user().press(screen.getByTestId(`debt-rows-${id}-edit`));
        await retype(`debt-rows-${id}-minimum`, "0");
      }
      await retype("tool-inputs-extra", "0");
      expect(within(headline()).getByText("Not paid off at these payments")).toBeOnTheScreen();
      expect(within(screen.getByTestId("tool-outcome")).queryByText(/£/)).toBeNull();
    });
  });

  describe("mortgage overpayment or ISA", () => {
    it("web's example gives web's figures (calculators.characterisation.json, and by hand)", async () => {
      await show(MORTGAGE);
      // By hand: 4.5% / 12 = 0.375% a month over 240 months. The payment is
      // 240,000 x 0.00375 / (1 - 1.00375^-240) = £1,518.36, so 240 x 1,518.36 - 240,000 = £124,406
      // interest. Paying £1,868.36 (with the £350) takes
      // n = -ln(1 - 240,000 x 0.00375 / 1,868.36) / ln(1.00375) = 175.6, so 176 months: 64 sooner,
      // 5 years 4 months, with £88,057 interest. Saved: 124,406 - 88,057 = £36,349.
      // The ISA: £350 at the start of each month for 240 months at 7% / 12 a month grows to
      // 350 x (1.0058333^240 - 1) / 0.0058333 x 1.0058333 = £183,388, less £84,000 paid in = £99,388.
      // The difference: 99,388 - 36,349 = £63,039.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£63,039");
      expect(figureIn("tool-outcome-supporting-0")).toHaveTextContent("£36,349");
      expect(figureIn("tool-outcome-supporting-1")).toHaveTextContent("£99,388");
      await user().press(screen.getByRole("button", { name: "How this is worked out" }));
      expect(
        screen.getByText(/^Overpaying pays the mortgage off 5 years 4 months sooner/),
      ).toBeOnTheScreen();
    });

    it("no extra a month: nothing saved and nothing grown, said under the saving", async () => {
      await show(MORTGAGE);
      await retype("tool-inputs-extra", "0");
      // By hand: with no extra money a month, nothing is overpaid and nothing paid into the ISA.
      expect(figureIn("tool-outcome-supporting-0")).toHaveTextContent("£0");
      expect(figureIn("tool-outcome-supporting-1")).toHaveTextContent("£0");
      expect(screen.getByText("No overpayment entered.")).toBeOnTheScreen();
    });

    it("the term and ISA growth sit behind their drawer; the term is held at 40 years", async () => {
      await show(MORTGAGE);
      expect(screen.queryByTestId("mortgage-isa-more-inputs-termYears")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Mortgage term and ISA growth" }));
      await retype("mortgage-isa-more-inputs-termYears", "55");
      expect(screen.getByTestId("mortgage-isa-more-inputs-termYears")).toHaveDisplayValue("40");
    });
  });

  describe("text a field cannot read", () => {
    it("a rate with two decimals keeps the last rate and says what to type", async () => {
      await show(OVERDRAFT);
      await retype("tool-inputs-rate", "24.95");
      expect(screen.getByTestId("tool-inputs-rate")).toHaveDisplayValue("24.95");
      expect(
        screen.getByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
      ).toBeOnTheScreen();
      // By hand: the last rate read was 24.9% (typed on the way to 24.95):
      // 1,200 x 24.9% = £298.80, shown £299, never £0.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£299");
      await retype("tool-inputs-rate", "20");
      expect(screen.queryByText(/^Enter a percentage/)).toBeNull();
      // By hand: 1,200 x 20% = £240.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£240");
    });

    it("pounds with three decimals keep the last amount, in the account forms' words", async () => {
      await show(OVERDRAFT);
      await retype("tool-inputs-balance", "1000.555");
      expect(screen.getByTestId("tool-inputs-balance")).toHaveDisplayValue("1000.555");
      expect(
        screen.getByText("Enter an amount in pounds, such as 250 or 250.50."),
      ).toBeOnTheScreen();
      // By hand: "1000.55" was the last amount read: 1,000.55 x 39.9% = £399.22, shown £399.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£399");
    });

    it("a debt's balance it cannot read keeps the debt's last balance", async () => {
      await show(DEBT);
      await user().type(screen.getByTestId("debt-rows-d1-balance"), ".123");
      expect(
        screen.getByText("Enter an amount in pounds, such as 250 or 250.50."),
      ).toBeOnTheScreen();
      // "4,500.12" was the last readable balance, a pence more than web's example: the same
      // August 2029 and, by hand above, about £1,864 of interest, never nothing owed.
      expect(within(headline()).getByText("August 2029")).toBeOnTheScreen();
      expect(figureIn("tool-outcome-supporting-0")).toHaveTextContent("£1,864");
    });
  });

  describe("outcome pinning (ruling 9)", () => {
    it("an outcome under a third of the screen stays above the scrolling inputs", async () => {
      await show(OVERDRAFT);
      const screenHeight = Dimensions.get("window").height;
      expect(screen.queryByTestId(`calculator-${OVERDRAFT}-header`)).toBeNull();
      await fireEvent(
        screen.getByTestId("calculator-held"),
        "layout",
        layout(screenHeight / 3 - 1),
      );
      const header = screen.getByTestId(`calculator-${OVERDRAFT}-header`);
      expect(within(header).getByTestId("tool-outcome")).toBeOnTheScreen();
      // The inputs are not in the held part: they scroll under it.
      expect(within(header).queryByTestId("tool-inputs-balance")).toBeNull();
      expect(screen.getByTestId("tool-inputs-balance")).toBeOnTheScreen();
    });

    it("an outcome of a third of the screen or more (200% text) scrolls with the page", async () => {
      await show(OVERDRAFT);
      const screenHeight = Dimensions.get("window").height;
      await fireEvent(
        screen.getByTestId("calculator-held"),
        "layout",
        layout(screenHeight / 3 - 1),
      );
      expect(screen.getByTestId(`calculator-${OVERDRAFT}-header`)).toBeOnTheScreen();
      await fireEvent(screen.getByTestId("calculator-held"), "layout", layout(screenHeight / 3));
      expect(screen.queryByTestId(`calculator-${OVERDRAFT}-header`)).toBeNull();
      expect(screen.getByTestId("tool-outcome")).toBeOnTheScreen();
    });

    it("the line is held over a pinned outcome, read before it as on web", async () => {
      await show(OVERDRAFT);
      const screenHeight = Dimensions.get("window").height;
      await fireEvent(
        screen.getByTestId("calculator-held"),
        "layout",
        layout(screenHeight / 3 - 1),
      );
      const header = screen.getByTestId(`calculator-${OVERDRAFT}-header`);
      const held = within(header).getAllByTestId(/^calculator-(description|outcome)$/);
      expect(held).toEqual([
        screen.getByTestId("calculator-description"),
        screen.getByTestId("calculator-outcome"),
      ]);
      expect(screen.getAllByTestId("calculator-description")).toHaveLength(1);
    });

    it("the page title scrolls away first, then the outcome is held", async () => {
      const routeKey = "calculator-debt-1";
      try {
        await showUnderTitle(routeKey);
        expect(screen.getByTestId(`calculator-${DEBT}-header`)).toBeOnTheScreen();
        expectTitleFirst();
      } finally {
        await act(async () => setScrollingTitle(routeKey, null));
      }
    });

    it("at large text nothing is held, however short the block", async () => {
      textSize(1.5);
      const routeKey = "calculator-debt-1";
      try {
        await showUnderTitle(routeKey);
        expect(screen.queryByTestId(`calculator-${DEBT}-header`)).toBeNull();
        expectTitleFirst();
      } finally {
        await act(async () => setScrollingTitle(routeKey, null));
      }
    });

    it("measures the whole held block: a block of a third or more is not pinned even if the outcome alone is shorter", async () => {
      await show(OVERDRAFT);
      const screenHeight = Dimensions.get("window").height;
      await fireEvent(screen.getByTestId("calculator-outcome"), "layout", layout(screenHeight / 4));
      await fireEvent(screen.getByTestId("calculator-held"), "layout", layout(screenHeight / 3));
      expect(screen.queryByTestId(`calculator-${OVERDRAFT}-header`)).toBeNull();
      expect(screen.getByTestId("calculator-description")).toBeOnTheScreen();
      expect(screen.getByTestId("calculator-outcome")).toBeOnTheScreen();
    });

    it.each([
      ["pins", 1, 0],
      ["unpins", 0, 1],
    ])("an edit that %s the outcome is still read out", async (_name, before, after) => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      // React Native's preset already mocks it, so calls from an earlier test stay: start empty.
      announce.mockClear();
      await show(OVERDRAFT);
      const screenHeight = Dimensions.get("window").height;
      await fireEvent(
        screen.getByTestId("calculator-held"),
        "layout",
        layout(screenHeight * before),
      );
      const pinnedBefore = screen.queryByTestId(`calculator-${OVERDRAFT}-header`) !== null;
      await retype("tool-inputs-balance", "1000");
      // The new figures change the outcome's height across the line: it moves, mounted afresh.
      await fireEvent(
        screen.getByTestId("calculator-held"),
        "layout",
        layout(screenHeight * after),
      );
      expect(screen.queryByTestId(`calculator-${OVERDRAFT}-header`) !== null).toBe(!pinnedBefore);
      await act(async () => jest.advanceTimersByTime(SETTLE_MS));
      // By hand: 1,000 x 39.9% = £399 a year.
      expect(announce).toHaveBeenLastCalledWith(
        "Illustration: estimated overdraft interest £399 a year",
      );
      expect(announce).toHaveBeenCalledTimes(1);
    });

    it("keeps the outcome mounted in one place in the tree when pinning flips and announces once", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      announce.mockClear();
      let mounts = 0;
      let unmounts = 0;
      const toolOutcomeModule = jest.requireActual<
        typeof import("../../components/ToolOutcome/ToolOutcome")
      >("../../components/ToolOutcome/ToolOutcome");
      const ActualToolOutcome = toolOutcomeModule.ToolOutcome;
      jest.spyOn(toolOutcomeModule, "ToolOutcome").mockImplementation((props) => {
        useEffect(() => {
          mounts += 1;
          return () => {
            unmounts += 1;
          };
        }, []);
        return <ActualToolOutcome {...props} />;
      });

      await show(OVERDRAFT);
      const screenHeight = Dimensions.get("window").height;
      const outcomeNode = screen.getByTestId("calculator-outcome");
      const toolOutcomeNode = screen.getByTestId("tool-outcome");
      expect(mounts).toBe(1);
      expect(unmounts).toBe(0);
      expect(screen.queryByTestId(`calculator-${OVERDRAFT}-header`)).toBeNull();

      await fireEvent(
        screen.getByTestId("calculator-outcome"),
        "layout",
        layout(screenHeight / 3 - 1),
      );
      expect(screen.getByTestId(`calculator-${OVERDRAFT}-header`)).toBeOnTheScreen();
      expect(screen.getByTestId("calculator-outcome")).toBe(outcomeNode);
      expect(screen.getByTestId("tool-outcome")).toBe(toolOutcomeNode);
      expect(mounts).toBe(1);
      expect(unmounts).toBe(0);

      await retype("tool-inputs-balance", "1000");
      await fireEvent(screen.getByTestId("calculator-outcome"), "layout", layout(screenHeight / 3));
      expect(screen.queryByTestId(`calculator-${OVERDRAFT}-header`)).toBeNull();
      expect(screen.getByTestId("calculator-outcome")).toBe(outcomeNode);
      expect(screen.getByTestId("tool-outcome")).toBe(toolOutcomeNode);
      expect(mounts).toBe(1);
      expect(unmounts).toBe(0);

      await act(async () => jest.advanceTimersByTime(SETTLE_MS));
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenLastCalledWith(
        "Illustration: estimated overdraft interest £399 a year",
      );
    });
  });

  it.each(BUILT)("%s shows at most three figures in its first view", async (slug) => {
    await show(slug);
    // One headline and at most two supporting figures (#703), each a value under its label.
    const values = screen.queryAllByTestId(/^tool-outcome-(headline|supporting-\d)-(figure|text)$/);
    expect(values.length).toBeGreaterThan(0);
    expect(values.length).toBeLessThanOrEqual(3);
    // Every drawer starts closed: none of their words show.
    expect(
      screen.queryByText(/^Both methods pay|^An arranged overdraft|^Any balance left/),
    ).toBeNull();
  });

  it.each(BUILT)("%s sends no request while typed into", async (slug) => {
    await show(slug);
    const fields = screen.getAllByTestId(/^(tool-inputs|debt-rows)-.*(balance|extra)$/);
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) {
      await user().type(field, "5");
    }
    jest.advanceTimersByTime(2000);
    expect(fetchSpy).toHaveBeenCalledTimes(0);
  });

  it.each(BUILT)("%s has the one projection notice, in no warning colour", async (slug) => {
    await show(slug);
    expect(screen.getAllByTestId("projection-notice")).toHaveLength(1);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("no danger or warning colour on any tool in %s", async (scheme, set) => {
    for (const slug of BUILT) {
      await show(slug, { scheme });
      const json = treeText();
      for (const token of [
        "status.danger.text",
        "status.danger.solid",
        "status.danger.bg",
        "status.warning.text",
        "status.warning.solid",
        "status.warning.bg",
      ] as const) {
        expect([slug, token, json.includes(JSON.stringify(set.colors[token]))]).toEqual([
          slug,
          token,
          false,
        ]);
      }
    }
  });

  it("each page has the tool's line once and links its guide on the website", async () => {
    for (const tool of TOOL_ITEMS) {
      await show(tool.slug);
      expect(screen.getAllByText(tool.description)).toHaveLength(1);
      await user().press(
        screen.getByRole("link", { name: "Guide and common questions on the website" }),
      );
      expect(Linking.openURL).toHaveBeenLastCalledWith(
        `https://app.test.invalid/tools/${tool.slug}`,
      );
    }
  });

  it("without the web app's address the link says where it really goes", async () => {
    await show(OVERDRAFT, { exact: false });
    await user().press(
      screen.getByRole("link", {
        name: "Open the Flump website. Guide and common questions on the website.",
      }),
    );
    expect(Linking.openURL).toHaveBeenCalledWith("https://site.test.invalid");
  });
  it("with no site address and a footer (signed out, E12 S17): no website link, the footer last", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Calculator
          slug="uk-pay-rise-take-home-calculator"
          guide={null}
          footer={<Text testID="calculator-footer">Footer</Text>}
        />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("calculator-guide")).toBeNull();
    expect(screen.queryByRole("link", { name: /website/ })).toBeNull();
    expect(screen.getByTestId("calculator-footer")).toBeOnTheScreen();
    expect(fetchSpy).toHaveBeenCalledTimes(0);
  });

  it("holds at 200% text with a footer and no website link", async () => {
    await expectHoldsAtDoubleText(
      <Calculator slug={OVERDRAFT} guide={null} footer={<Text>Footer</Text>} />,
    );
  });
});
