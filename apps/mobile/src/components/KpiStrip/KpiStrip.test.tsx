import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import { asElement, stringProp } from "../../testing/hostTree";
import { AtPageWidth } from "../../testing/pageLayout";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { pageLayoutFor, PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { KpiStrip } from "./KpiStrip";
import type { KpiStripProps } from "./KpiStrip";
import {
  KPI_STRIP_FOUR_ACROSS_TEXT_SCALE,
  kpiStripStates,
  kpiStripWideStates,
} from "./KpiStrip.states";

// Jest turns every image into the number 1, so each tile gets a name the tests can tell apart.
jest.mock("../../../assets/grain/grain-standard-light.webp", () => "standard-light");
jest.mock("../../../assets/grain/grain-figure-light.webp", () => "figure-light");

/** The window the strip lays itself out in (useWindowDimensions reads Dimensions, as TabBar's test). */
const windowSize = (width: number, fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 844, scale: 3, fontScale });

const textOf = (words: string) =>
  textStyle(screen.getByText(words, { includeHiddenElements: true }).props.style);

async function strip(
  props: KpiStripProps,
  { scheme = "light", textScale }: { scheme?: "light" | "dark"; textScale?: number } = {},
) {
  await render(
    <ThemeProvider scheme={scheme} textScale={textScale}>
      <KpiStrip {...props} />
    </ThemeProvider>,
  );
}

const tileOf = async (testID: string) => {
  const layer = screen.getByTestId(`${testID}-grain`, { includeHiddenElements: true });
  await act(async () => {
    fireEvent(layer, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 80 } },
    });
  });
  return stringProp(asElement(layer.children[0]), "source");
};

/** The wide states' four figures (`stackAll`) in a page this wide (null: a phone). */
const fourAt = (width: number | null, props: KpiStripProps = kpiStripWideStates.fourAcross) => (
  <AtPageWidth width={width}>
    <KpiStrip {...props} />
  </AtPageWidth>
);

const direction = () => viewStyle(screen.getByTestId("kpi-strip").props.style).flexDirection;

/** The strip on a page of this width and column, as `Screen` lays it out (40 point sides). */
async function onPage(props: KpiStripProps, width: number, column: "wide" | "column") {
  await render(
    <ThemeProvider scheme="light">
      <PageLayoutContext.Provider value={pageLayoutFor(column, width, 40)}>
        <KpiStrip {...props} />
      </PageLayoutContext.Provider>
    </ThemeProvider>,
  );
}
/** The test ids of the strip's own children, in order. */
const inStrip = () =>
  screen.getByTestId("kpi-strip").children.map((child) => stringProp(asElement(child), "testID"));

const styleOf = (id: string) => StyleSheet.flatten<ViewStyle>(screen.getByTestId(id).props.style);

/** The test ids inside the debt-free card, in order. */
const debtFreeParts = () =>
  screen
    .getByTestId("kpi-strip-debt-free")
    .children.map((child) => stringProp(asElement(child), "testID"));

describe("KpiStrip", () => {
  beforeEach(() => {
    // A 390 point phone at the normal text size: the cells sit side by side.
    windowSize(390, 1);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("figures drawn as given (the Budget tab): each card one item, unknown as Not set", async () => {
    await strip(kpiStripStates.budgetIncomeUnknown);
    expect(screen.getByLabelText("Money in each month, Not set, After tax").props.accessible).toBe(
      true,
    );
    expect(
      screen.getByLabelText("Going out each month, £1,810, Bills and spending"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("with no items, the one prompt stands in for both figures", async () => {
    await strip(kpiStripStates.budgetPrompt);
    expect(
      screen.getByText("Add your income and spending to see money in and going out"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Money in each month")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("content runs from the top and the caption sits at the card's foot, so captions line up (step 5 r2, C)", async () => {
    // Web's KpiCard: justify flex-start, kpiFoot grows, kpiSubtext has mt auto.
    await strip(kpiStripStates.debtFigures);
    const group = screen.getByLabelText("Debt-free date, January 2030, Estimate");
    expect(StyleSheet.flatten(group.props.style)).toMatchObject({ flexGrow: 1 });
    for (const caption of ["Estimate", "Minimum payments"]) {
      expect(StyleSheet.flatten(screen.getByText(caption).props.style)).toMatchObject({
        marginTop: "auto",
      });
    }
  });

  it("a figure in words shrinks no further than 14 points at the person's text size (review S6)", async () => {
    // Drawn at fontSizes.2xl (24), so the floor is 14 / 24; 14 / 32 (numeric.kpi) let it reach 10.5.
    await strip(kpiStripStates.debtFigures);
    await expectWholeWords(() => screen.getByTestId("kpi-strip-debt-free-figure"), 14 / 24);
  });

  it("a figure in words is shown and read in place of pounds, with its info tip", async () => {
    await strip(kpiStripStates.debtFigures);
    expect(screen.getByText("January 2030")).toBeOnTheScreen();
    expect(screen.getByLabelText("Debt-free date, January 2030, Estimate").props.accessible).toBe(
      true,
    );
    expect(screen.getByRole("button", { name: "About Debt-free date" })).toBeOnTheScreen();
    expect(
      StyleSheet.flatten(screen.getByTestId("kpi-strip-debt-free-figure").props.style).fontVariant,
    ).toEqual(["tabular-nums"]);
    expect(screen.getByLabelText("Paying each month, £305, Minimum payments")).toBeOnTheScreen();
    // Words and pounds share the one KPI size (web's single value style).
    expect(
      StyleSheet.flatten(screen.getByTestId("kpi-strip-debt-free-figure").props.style),
    ).toMatchObject({ fontSize: 24, lineHeight: 28.8 });
    expect(
      StyleSheet.flatten(screen.getByTestId("kpi-strip-monthly-figure").props.style),
    ).toMatchObject({ fontSize: 24, lineHeight: 28.8 });
  });

  it("the prompt's one button, in place of the cards", async () => {
    const onPress = jest.fn();
    await strip({
      ...kpiStripStates.debtRatePrompt,
      emptyAction: { label: "Add a rate", onPress, testID: "add-rate" },
    });
    expect(
      screen.getByText("Add the rate for your debt to see your debt-free date"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Debt-free date")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Add a rate" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("an unknown figure shows Not set with the reason it is left out, read with it", async () => {
    await strip(kpiStripStates.mortgageFigures);
    expect(
      screen.getByLabelText(
        "Loan to value, Not set, You have more than one property on Accounts, so we cannot tell which is your home.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("4.5%")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("an unknown figure's action shows only while it is unknown", async () => {
    const onPress = jest.fn();
    const ltv = (value: number | null) => ({
      items: [
        {
          key: "ltv",
          label: "Loan to value",
          value,
          emptyAction: { label: "Add your home's value", onPress, testID: "ltv-add" },
        },
      ],
    });
    await strip(ltv(null));
    await userEvent.setup().press(screen.getByTestId("ltv-add"));
    expect(onPress).toHaveBeenCalledTimes(1);
    await strip(ltv(60));
    expect(screen.queryByTestId("ltv-add")).toBeNull();
  });

  it("an unknown figure's own words replace Not set and keep its action (web's notSetLabel)", async () => {
    const onPress = jest.fn();
    const afterExpenses = (value: number | null) => ({
      items: [
        {
          key: "after",
          label: "Income after expenses",
          value,
          notSetLabel: "No expenses recorded",
          emptyAction: { label: "Add an expense", onPress, testID: "add-expense" },
        },
      ],
    });
    await strip(afterExpenses(null));
    expect(screen.getByLabelText("Income after expenses, No expenses recorded")).toBeOnTheScreen();
    expect(screen.queryByText("Not set")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("add-expense"));
    expect(onPress).toHaveBeenCalledTimes(1);
    await strip(afterExpenses(21_000));
    expect(screen.getByLabelText("Income after expenses, £21,000")).toBeOnTheScreen();
    expect(screen.queryByText("No expenses recorded")).toBeNull();
    expect(screen.queryByTestId("add-expense")).toBeNull();
  });

  describe("layout", () => {
    it("three figures on a 390 point phone: the first two side by side, the third full width below", async () => {
      await strip(kpiStripStates.mortgageFigures);
      expect(direction()).toBe("column");
      const row = screen.getByTestId("kpi-strip-row");
      expect(viewStyle(row.props.style).flexDirection).toBe("row");
      const keys = kpiStripStates.mortgageFigures.items?.map((item) => item.key) ?? [];
      expect(keys).toHaveLength(3);
      expect(within(row).getByTestId(`kpi-strip-${keys[0]}`)).toBeTruthy();
      expect(within(row).getByTestId(`kpi-strip-${keys[1]}`)).toBeTruthy();
      expect(within(row).queryByTestId(`kpi-strip-${keys[2]}`)).toBeNull();
      expect(screen.getByTestId(`kpi-strip-${keys[2]}`)).toBeTruthy();
    });

    it("stackAll: four figures each on its own line at the normal text size, no row", async () => {
      // The engine's four cards for the sample household, never typed figures.
      expect(kpiStripStates.retirementFigures.items.map((item) => item.key)).toEqual([
        "sp",
        "pensions",
        "isa-savings",
        "housing",
      ]);
      await strip(kpiStripStates.retirementFigures);
      expect(direction()).toBe("column");
      expect(screen.queryByTestId("kpi-strip-row")).toBeNull();
      for (const key of ["sp", "pensions", "isa-savings", "housing"]) {
        expect(screen.getByTestId(`kpi-strip-${key}`)).toBeTruthy();
      }
    });

    describe("on a wide page (tablet plan, piece 3)", () => {
      it("from 840 three or four figures share one row, stackAll or not", async () => {
        windowSize(1024, 1);
        await onPage(kpiStripWideStates.threeAcross, 840, "wide");
        expect(direction()).toBe("row");
        expect(inStrip()).toEqual(["kpi-strip-balance", "kpi-strip-rate", "kpi-strip-ltv"]);
        await screen.unmount();
        await onPage(kpiStripWideStates.fourAcross, 840, "wide");
        expect(direction()).toBe("row");
        expect(inStrip()).toEqual([
          "kpi-strip-sp",
          "kpi-strip-pensions",
          "kpi-strip-isa-savings",
          "kpi-strip-housing",
        ]);
      });

      it("at 839, on a page left in one column, or at 150% text it is the phone's strip", async () => {
        windowSize(1024, 1);
        await onPage(kpiStripWideStates.threeAcross, 839, "wide");
        expect(direction()).toBe("column");
        expect(screen.getByTestId("kpi-strip-row")).toBeTruthy();
        await screen.unmount();
        await onPage(kpiStripWideStates.fourAcross, 1376, "column");
        expect(direction()).toBe("column");
        expect(screen.queryByTestId("kpi-strip-row")).toBeNull();
        await screen.unmount();
        windowSize(1024, 1.5);
        await onPage(kpiStripWideStates.threeAcross, 1376, "wide");
        expect(direction()).toBe("column");
        expect(screen.queryByTestId("kpi-strip-row")).toBeNull();
      });

      it("at 130% text four still share the row, the phone's setting or the gallery's", async () => {
        windowSize(1024, KPI_STRIP_FOUR_ACROSS_TEXT_SCALE);
        await onPage(kpiStripWideStates.fourAcross, 840, "wide");
        expect(direction()).toBe("row");
        expect(inStrip()).toHaveLength(4);
        await screen.unmount();
        // The gallery's state: the theme at 130%, the phone's own setting at 100%.
        windowSize(1024, 1);
        await render(
          <ThemeProvider scheme="light" textScale={KPI_STRIP_FOUR_ACROSS_TEXT_SCALE}>
            <PageLayoutContext.Provider value={pageLayoutFor("wide", 840, 40)}>
              <KpiStrip {...kpiStripWideStates.fourAcross} />
            </PageLayoutContext.Provider>
          </ThemeProvider>,
        );
        expect(direction()).toBe("row");
        expect(inStrip()).toHaveLength(4);
        for (const id of inStrip()) {
          expect(viewStyle(screen.getByTestId(String(id)).props.style)).toMatchObject({
            flexGrow: 1,
            width: 0,
          });
        }
      });

      it("five figures keep the phone's layout: web's strip is four across at most", async () => {
        windowSize(1024, 1);
        const items = kpiStripStates.retirementFigures.items;
        const extra = { key: "extra", label: "Extra", value: 10 };
        await onPage({ items: [...items, extra] }, 1376, "wide");
        expect(direction()).toBe("column");
        expect(screen.getByTestId("kpi-strip-row")).toBeTruthy();
      });
    });

    it("four stackAll figures turning across 840 are restyled, not drawn afresh", async () => {
      windowSize(1024, 1);
      await render(fourAt(null));
      expect(direction()).toBe("column");
      const first = screen.getByTestId("kpi-strip-sp");
      await screen.rerender(fourAt(839));
      expect(direction()).toBe("column");
      expect(screen.getByTestId("kpi-strip-sp")).toBe(first);
      await screen.rerender(fourAt(840));
      expect(direction()).toBe("row");
      expect(screen.getByTestId("kpi-strip-sp")).toBe(first);
      await screen.rerender(fourAt(839));
      expect(direction()).toBe("column");
      expect(screen.getByTestId("kpi-strip-sp")).toBe(first);
    });

    it("an open explanation on a stackAll figure stays open across 840", async () => {
      windowSize(1024, 1);
      const [head, ...others] = kpiStripWideStates.fourAcross.items;
      if (!head) {
        throw new Error("expected the wide states' figures");
      }
      const props: KpiStripProps = {
        stackAll: true,
        items: [{ ...head, explain: "What this figure counts." }, ...others],
      };
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      await render(fourAt(839, props));
      await fireEvent.press(screen.getByTestId("kpi-strip-sp-explain-trigger"));
      expect(screen.getByTestId("kpi-strip-sp-explain-body")).toBeOnTheScreen();
      await screen.rerender(fourAt(840, props));
      expect(direction()).toBe("row");
      expect(screen.getByTestId("kpi-strip-sp-explain-body")).toBeOnTheScreen();
      await screen.rerender(fourAt(839, props));
      expect(direction()).toBe("column");
      expect(screen.getByTestId("kpi-strip-sp-explain-body")).toBeOnTheScreen();
      // Opened once, so announced once: the turns did not open it afresh.
      expect(announce).toHaveBeenCalledTimes(1);
      announce.mockClear();
    });

    it("without stackAll, four figures sit two by two, one row wrapping, and stack at 150% text", async () => {
      const four = { ...kpiStripStates.retirementFigures, stackAll: false };
      await strip(four);
      expect(styleOf("kpi-strip")).toMatchObject({ flexDirection: "row", flexWrap: "wrap" });
      for (const item of four.items) {
        // Two at 40% share a line; a third cannot join them.
        expect(styleOf(`kpi-strip-${item.key}`)).toMatchObject({ width: "40%", flexGrow: 1 });
      }
      windowSize(390, 1.5);
      await strip(four);
      expect(styleOf("kpi-strip")).toMatchObject({ flexDirection: "column" });
      expect(styleOf("kpi-strip")?.flexWrap).toBeUndefined();
    });

    it("three figures at 150% text: all stacked, no row", async () => {
      windowSize(390, 1.5);
      await strip(kpiStripStates.mortgageFigures);
      expect(direction()).toBe("column");
      expect(screen.queryByTestId("kpi-strip-row")).toBeNull();
    });

    it("side by side on a 390 point phone at the normal text size", async () => {
      await strip(kpiStripStates.budgetFigures);
      expect(direction()).toBe("row");
    });

    it("stacked at 150% text and more (the phone's own size)", async () => {
      windowSize(390, 1.5);
      await strip(kpiStripStates.budgetFigures);
      expect(direction()).toBe("column");
    });

    it("side by side just under 150% text", async () => {
      windowSize(390, 1.49);
      await strip(kpiStripStates.budgetFigures);
      expect(direction()).toBe("row");
    });

    it("side by side at 320 points wide with the default text (STYLE-GUIDE 12, KpiStrip)", async () => {
      windowSize(320, 1);
      await strip(kpiStripStates.budgetFigures);
      expect(direction()).toBe("row");
    });

    it("a gallery preview at 200% stacks", async () => {
      await strip(kpiStripStates.budgetFigures, { textScale: 2 });
      expect(direction()).toBe("column");
    });
  });

  it.each(Object.entries(kpiStripStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<KpiStrip {...props} />);
  });

  describe("info tip", () => {
    const EXPLAIN = kpiStripStates.debtFigures.items[0]?.explain ?? "";
    const spoken = "Debt-free date, January 2030, Estimate";
    const about = { name: "About Debt-free date" };

    it("toggles its text and announces on open", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      await strip(kpiStripStates.debtFigures);
      expect(screen.getByRole("button", about).props.accessibilityState).toMatchObject({
        expanded: false,
      });
      expect(screen.queryByText(EXPLAIN)).toBeNull();
      await userEvent.setup().press(screen.getByRole("button", about));
      expect(screen.getByRole("button", about).props.accessibilityState).toMatchObject({
        expanded: true,
      });
      expect(screen.getByText(EXPLAIN)).toBeOnTheScreen();
      expect(announce).toHaveBeenCalledWith(`Debt-free date. ${EXPLAIN}`);
      await userEvent.setup().press(screen.getByRole("button", about));
      expect(screen.queryByText(EXPLAIN)).toBeNull();
      expect(announce).toHaveBeenCalledTimes(1);
    });

    it("sits in the card's corner, read after the label and its figure", async () => {
      await strip(kpiStripStates.debtFigures);
      // The card's grain clip comes first, under the content (Card).
      expect(debtFreeParts()).toEqual([
        "kpi-strip-debt-free-grain-clip",
        "kpi-strip-debt-free-group",
        "kpi-strip-debt-free-explain-trigger",
      ]);
      const trigger = screen.getByRole("button", about);
      const style = viewStyle(trigger.props.style);
      expect(style.position).toBe("absolute");
      // 20 of padding, less half of what the 48 point target has over the 19.6 line (14.2).
      expect(style.top).toBeCloseTo(5.8);
      // 20 of padding, less half of what the target has over the 16 point glyph (16).
      expect(style.right).toBe(4);
      await userEvent.setup().press(trigger);
      expect(debtFreeParts()).toEqual([
        "kpi-strip-debt-free-grain-clip",
        "kpi-strip-debt-free-group",
        "kpi-strip-debt-free-explain-trigger",
      ]);
    });

    it("reads the figure once, then its info button", async () => {
      await strip(kpiStripStates.debtFigures);
      const card = screen.getByTestId("kpi-strip-debt-free");
      expect(within(card).getByLabelText(spoken).props.accessible).toBe(true);
      expect(
        within(card)
          .getAllByLabelText(/Debt-free date/)
          .map((el) => stringProp(el, "accessibilityLabel")),
      ).toEqual([spoken, about.name]);
    });

    it("shows none without an explanation", async () => {
      await strip(kpiStripStates.budgetFigures);
      expect(screen.queryByRole("button", { name: /^About / })).toBeNull();
    });
  });

  describe("the KPI card look (W1 spec 2.2)", () => {
    beforeEach(() => {
      jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
      jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
    });

    it("each figure card carries the fainter figure grain; the prompt keeps the standard one", async () => {
      await strip(kpiStripStates.mortgageFigures);
      const keys = kpiStripStates.mortgageFigures.items?.map((item) => item.key) ?? [];
      for (const key of keys) {
        expect(await tileOf(`kpi-strip-${key}`)).toBe("figure-light");
      }
      await strip(kpiStripStates.budgetPrompt);
      expect(await tileOf("kpi-strip-prompt")).toBe("standard-light");
    });

    it("in Midnight a card steps up to the overlay and its caption is text.muted", async () => {
      await strip(kpiStripStates.budgetFigures, { scheme: "dark" });
      const card = viewStyle(
        screen.getByTestId("kpi-strip-money-in", { includeHiddenElements: true }).props.style,
      );
      expect(card.backgroundColor).toBe("#2a3039");
      // text.muted from native.generated.ts: 5.2:1 over the figure grain (hierarchy audit, 9 Dec 2026).
      expect(textOf("After tax").color).toBe("#a9afb9");
    });
  });
});

describe("KpiStrip workings (W5, G15)", () => {
  // Made up for the test: £2,000 salary + £85 interest = £2,085 money in each month.
  const working = {
    kind: "sum" as const,
    figureLabel: "money in each month",
    parts: [
      { labelKey: "salary", label: "salary", sign: "+" as const, amount: 2000 },
      { labelKey: "interest", label: "interest", sign: "+" as const, amount: 85 },
    ],
    total: 2085,
    resultLabel: "money in each month",
  };
  const items = (value: number | null) => [
    {
      key: "money-in",
      label: "Money in each month",
      value,
      caption: "After tax",
      explain: "Free text that the working replaces.",
      working,
    },
  ];

  it("shows a known figure's working in place of the free-text explanation", async () => {
    await render(
      <ThemeProvider scheme="light">
        <KpiStrip items={items(2085)} testID="figures" />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("button", { name: "About Money in each month" })).toBeNull();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "How money in each month is worked out" }));
    // One line per amount: Salary £2,000, + Interest £85, = Money in each month £2,085.
    for (const line of ["Salary", "£2,000", "Interest", "£85"]) {
      expect(screen.getByText(line)).toBeOnTheScreen();
    }
    // The answer line: its amount shows twice, on the figure and in the working.
    expect(screen.getAllByText("£2,085")).toHaveLength(2);
    expect(screen.getByLabelText("Money in each month, £2,085, After tax")).toBeOnTheScreen();
  });

  it("keeps the explanation and no working while the figure is unknown", async () => {
    await render(
      <ThemeProvider scheme="light">
        <KpiStrip items={items(null)} testID="figures" />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("button", { name: /worked out/ })).toBeNull();
    expect(screen.getByRole("button", { name: "About Money in each month" })).toBeOnTheScreen();
  });
});

const workedFigure = (key: string, label: string, value: number) => ({
  key,
  label,
  value,
  working: {
    kind: "sum" as const,
    figureLabel: label.toLowerCase(),
    parts: [
      { labelKey: "a", label: "salary", sign: "+" as const, amount: value - 10 },
      { labelKey: "b", label: "interest", sign: "+" as const, amount: 10 },
    ],
    total: value,
    resultLabel: label.toLowerCase(),
  },
});
const FOUR = [
  workedFigure("one", "Take-home", 100),
  workedFigure("two", "Income tax", 200),
  workedFigure("three", "Rent", 300),
  workedFigure("four", "Food", 400),
];
const stripOrder = () =>
  screen
    .getByTestId("kpi-strip")
    .children.map((child) =>
      typeof child === "string" ? child : String(child.props.testID ?? "panel"),
    );
const drawn = (
  count: number,
  {
    hidden = false,
    items = FOUR,
    textScale,
  }: { hidden?: boolean; items?: KpiStripProps["items"]; textScale?: number } = {},
) => (
  <ThemeProvider scheme="light" textScale={textScale}>
    <HideAmountsContext.Provider value={{ hidden }}>
      <KpiStrip items={items.slice(0, count)} />
    </HideAmountsContext.Provider>
  </ThemeProvider>
);
const openWorking = (name: string) =>
  userEvent.setup().press(screen.getByRole("button", { name: `How ${name} is worked out` }));

describe("KpiStrip explanations under a row of cards", () => {
  beforeEach(() => {
    windowSize(390, 1);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("a working opens under both cards at the row's width, naming its figure", async () => {
    await render(drawn(2));
    await openWorking("income tax");
    expect(stripOrder()).toEqual(["kpi-strip-one", "kpi-strip-two", "panel"]);
    const card = within(screen.getByTestId("kpi-strip-two"));
    expect(card.queryByTestId("kpi-strip-two-working-body")).toBeNull();
    const panel = screen.getByTestId("kpi-strip-two-working-body");
    expect(viewStyle(panel.parent?.props.style).width).toBe("100%");
    expect(screen.getByTestId("kpi-strip-two-working-title")).toHaveTextContent(
      "How income tax is worked out",
    );
  });

  it("two by two, it opens under its own pair", async () => {
    await render(drawn(4));
    await openWorking("take-home");
    expect(stripOrder()).toEqual([
      "kpi-strip-one",
      "kpi-strip-two",
      "panel",
      "kpi-strip-three",
      "kpi-strip-four",
    ]);
  });

  it("on its own line, a card keeps its working inside it", async () => {
    await render(drawn(3));
    await openWorking("rent");
    expect(
      within(screen.getByTestId("kpi-strip-three")).getByTestId("kpi-strip-three-working-title"),
    ).toHaveTextContent("How this is worked out");
  });

  it("hiding amounts closes a working, without opening the explanation that takes its place", async () => {
    const items = FOUR.slice(0, 2).map((item) => ({ ...item, explain: "What it counts." }));
    await render(drawn(2, { items }));
    await openWorking("income tax");
    await screen.rerender(drawn(2, { hidden: true, items }));
    expect(screen.getByRole("button", { name: "About Income tax" })).toBeOnTheScreen();
    expect(screen.queryByText("What it counts.")).toBeNull();
  });

  it("three figures keep an open working as large text stacks them", async () => {
    await render(drawn(3));
    await openWorking("income tax");
    await screen.rerender(drawn(3, { textScale: 1.5 }));
    expect(screen.queryByTestId("kpi-strip-row")).toBeNull();
    expect(
      within(screen.getByTestId("kpi-strip-two")).getByTestId("kpi-strip-two-working-body"),
    ).toBeOnTheScreen();
  });

  it("hiding amounts closes an open working, and showing them again leaves it closed", async () => {
    await render(drawn(2));
    await openWorking("income tax");
    await screen.rerender(drawn(2, { hidden: true }));
    expect(screen.queryByTestId("kpi-strip-two-working-body")).toBeNull();
    await screen.rerender(drawn(2));
    expect(screen.queryByTestId("kpi-strip-two-working-body")).toBeNull();
  });
});

describe("KpiStrip with amounts hidden (E12 S18, owner decision 9 Dec 2026)", () => {
  it("masks pounds and offers no working, and leaves a figure in words alone", async () => {
    windowSize(390, 1);
    await render(
      <ThemeProvider scheme="light">
        <HideAmountsContext.Provider value={{ hidden: true }}>
          <KpiStrip {...kpiStripStates.debtFigures} />
        </HideAmountsContext.Provider>
      </ThemeProvider>,
    );
    expect(screen.getByLabelText("Paying each month, Hidden, Minimum payments")).toBeOnTheScreen();
    expect(screen.getByText("£••••")).toBeOnTheScreen();
    expect(screen.queryByText("£305")).toBeNull();
    expect(screen.getByText("January 2030")).toBeOnTheScreen();
    jest.restoreAllMocks();
  });
});

/** A KPI card's label area in the strip, and a layout event giving its label's own height. */
const labelArea = (id: string) =>
  screen.getByTestId(`kpi-strip-${id}-label-level`, { includeHiddenElements: true });
const layOut = async (id: string, height: number) => {
  const inner = screen.getByTestId(`kpi-strip-${id}-label-measure`, {
    includeHiddenElements: true,
  });
  await act(async () => {
    await fireEvent(inner, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 120, height } },
    });
  });
};

describe("KpiStrip figures stay level side by side (hierarchy audit, 9 Dec 2026)", () => {
  // Pixel 8 check: "Paying each month" wrapped beside its i and "Debt-free date" did not, so one
  // figure sat about 50px lower than the other. The label areas now share the taller height.
  beforeEach(() => {
    windowSize(390, 1);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  it("gives both label areas the taller label's height", async () => {
    await strip(kpiStripStates.budgetFigures);
    await layOut("money-in", 20);
    await layOut("going-out", 40);
    expect(viewStyle(labelArea("money-in").props.style).minHeight).toBe(40);
    expect(viewStyle(labelArea("going-out").props.style).minHeight).toBe(40);
  });

  it("lets the row shrink back when the tall label gets shorter", async () => {
    await strip(kpiStripStates.budgetFigures);
    await layOut("money-in", 20);
    await layOut("going-out", 40);
    await layOut("going-out", 20);
    expect(viewStyle(labelArea("money-in").props.style).minHeight).toBe(20);
  });

  it("leaves stacked cards alone", async () => {
    await strip(kpiStripStates.budgetFigures, { textScale: 2 });
    expect(
      screen.queryByTestId("kpi-strip-money-in-label-level", { includeHiddenElements: true }),
    ).toBeNull();
  });
});
