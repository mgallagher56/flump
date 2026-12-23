import { dark, light } from "@flump/tokens/native";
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
  props: Partial<KpiStripProps>,
  { scheme = "light", textScale }: { scheme?: "light" | "dark"; textScale?: number } = {},
) {
  const onAddBudget = jest.fn();
  const onAddSpending = jest.fn();
  await render(
    <ThemeProvider scheme={scheme} textScale={textScale}>
      <KpiStrip {...props} onAddBudget={onAddBudget} onAddSpending={onAddSpending} />
    </ThemeProvider>,
  );
  return { onAddBudget, onAddSpending };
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

describe("KpiStrip", () => {
  beforeEach(() => {
    // A 390 point phone at the normal text size: the cells sit side by side.
    windowSize(390, 1);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("two figures: left over from the budget and what is owed, each read out as one item", async () => {
    await strip(kpiStripStates.twoFigures);
    expect(
      screen.getByText("Left over each month", { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(screen.getByText("£125")).toBeOnTheScreen();
    expect(screen.getByText("From your budget")).toBeOnTheScreen();
    expect(screen.getByText("What you owe")).toBeOnTheScreen();
    expect(screen.getByText("£1,800")).toBeOnTheScreen();
    expect(screen.getByText("Cards, loans and overdrafts")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Left over each month, £125, From your budget").props.accessible,
    ).toBe(true);
    expect(
      screen.getByLabelText("What you owe, £1,800, Cards, loans and overdrafts").props.accessible,
    ).toBe(true);
    // Whole pounds in the strip's figure size, with tabular numerals.
    // Web's KPI value on a phone: numeric.kpi stepped to 2xl, 24 on a 28.8 line, weight 600
    // (device check, M1 step 5: the figure drew at 18).
    expect(textOf("£125")).toMatchObject({ fontSize: 24, lineHeight: 28.8, fontWeight: "600" });
    // The label at web's KPI label size, label.md: 14 on 19.6 (hierarchy audit, 9 Dec 2026).
    expect(textOf("What you owe")).toMatchObject({ fontSize: 14, lineHeight: 19.6 });
    expect(textOf("£125").fontVariant).toEqual(["tabular-nums"]);
    expect(screen.queryByTestId("kpi-strip-prompt")).toBeNull();
  });

  it.each([
    // The label's text.muted, copied from native.generated.ts.
    ["light", light, "#476060"],
    ["dark", dark, "#a9afb9"],
  ] as const)(
    "short: the label says so, the figure keeps the ordinary colour, no icon (%s)",
    async (scheme, tokens, labelColour) => {
      await strip(kpiStripStates.short, { scheme });
      expect(
        screen.getByText("Short each month", { includeHiddenElements: true }),
      ).toBeOnTheScreen();
      expect(screen.queryByText("Left over each month")).toBeNull();
      // No minus: the label says it is short, as Budget's hero (Marc, 16 Dec 2026).
      expect(screen.getByText("£240")).toBeOnTheScreen();
      expect(textOf("£240").color).toBe(tokens.colors["text.primary"]);
      expect(textOf("Short each month").color).toBe(labelColour);
      expect(screen.getByLabelText("Short each month, £240, From your budget")).toBeTruthy();
      expect(screen.queryByTestId("icon")).toBeNull();
    },
  );

  it("income only: the budget's income, and a link to add spending in the app", async () => {
    const { onAddSpending, onAddBudget } = await strip(kpiStripStates.incomeOnly);
    expect(screen.getByText("Income in your budget")).toBeOnTheScreen();
    expect(screen.getByText("£2,085")).toBeOnTheScreen();
    expect(screen.queryByText("Left over each month")).toBeNull();
    expect(screen.getByLabelText("Income in your budget, £2,085").props.accessible).toBe(true);
    await userEvent.setup().press(
      screen.getByRole("link", {
        name: "Add your spending to see what is left over each month",
      }),
    );
    expect(onAddSpending).toHaveBeenCalledTimes(1);
    expect(onAddBudget).not.toHaveBeenCalled();
    // No debt: the pension pots take the second card.
    expect(screen.getByText("Pension pots")).toBeOnTheScreen();
    expect(screen.getByText("£9,000")).toBeOnTheScreen();
    expect(screen.getByText("From your accounts")).toBeOnTheScreen();
  });

  it("no budget: one prompt in place of the whole strip, hiding what is owed", async () => {
    const { onAddBudget } = await strip(kpiStripStates.prompt);
    expect(
      screen.getByText("Add your budget to see what is left over each month"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("What you owe")).toBeNull();
    expect(screen.queryByText("£1,800")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
    await userEvent.setup().press(screen.getByRole("link", { name: "Add your budget" }));
    expect(onAddBudget).toHaveBeenCalledTimes(1);
  });

  it("refused: the notice in place of the figure, never £0 and never the budget prompt", async () => {
    await strip(kpiStripStates.refused);
    const notice =
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.";
    expect(screen.getByText(notice)).toBeOnTheScreen();
    expect(screen.getByLabelText(`Left over each month, ${notice}`).props.accessible).toBe(true);
    expect(screen.queryByTestId("kpi-strip-first-figure")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.queryByText("Not set")).toBeNull();
    expect(screen.queryByTestId("kpi-strip-prompt")).toBeNull();
    expect(screen.getByText("What you owe")).toBeOnTheScreen();
  });

  it.each([
    ["twoFigures", ["kpi-strip-left-over", "kpi-strip-owed"]],
    ["short", ["kpi-strip-short", "kpi-strip-owed"]],
    ["incomeOnly", ["kpi-strip-income-only", "kpi-strip-pension"]],
    ["refused", ["kpi-strip-refused", "kpi-strip-owed"]],
    ["pension", ["kpi-strip-left-over", "kpi-strip-pension"]],
  ] as const)("%s: each card's group carries its kind as a test id", async (state, ids) => {
    await strip(kpiStripStates[state]);
    for (const id of ids) {
      expect(screen.getByTestId(id).props.accessible).toBe(true);
    }
    const others = ["owed", "pension"]
      .map((k) => `kpi-strip-${k}`)
      .filter((id) => !ids.includes(id as never));
    for (const id of others) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });

  it("pension with no debt: the pension pots in the second card", async () => {
    await strip(kpiStripStates.pension);
    expect(screen.getByLabelText("Pension pots, £9,000, From your accounts").props.accessible).toBe(
      true,
    );
    expect(screen.queryByText("What you owe")).toBeNull();
  });

  it("neither debt nor pension: the one figure on its own", async () => {
    await strip({
      strip: {
        first: { kind: "leftOver", figure: 125, leavesOut: null },
        second: { kind: "none" },
        collapsed: false,
        ratesNotice: null,
      },
    });
    expect(screen.getByText("£125")).toBeOnTheScreen();
    expect(screen.queryByTestId("kpi-strip-second")).toBeNull();
    expect(screen.queryByText("Pension pots")).toBeNull();
    // No second card reading "Not set": the strip holds the one known figure (web's P3.2).
    expect(screen.queryByText("Not set")).toBeNull();
    expect(screen.getByTestId("kpi-strip").children).toHaveLength(1);
  });

  it("follows the engine's collapsed flag: one prompt whenever it says so", async () => {
    await strip({
      strip: {
        first: { kind: "leftOver", figure: 125, leavesOut: null },
        second: { kind: "owed", figure: 1800 },
        collapsed: true,
        ratesNotice: null,
      },
    });
    expect(screen.getByTestId("kpi-strip-prompt")).toBeOnTheScreen();
    expect(screen.queryByText("£125")).toBeNull();
  });

  it("what the budget leaves out replaces the caption", async () => {
    await strip(kpiStripStates.leavesOut);
    const leavesOut =
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.";
    expect(screen.getByText(leavesOut)).toBeOnTheScreen();
    expect(screen.queryByText("From your budget")).toBeNull();
    expect(screen.getByLabelText(`Left over each month, £147, ${leavesOut}`)).toBeTruthy();
  });

  it("income only with a leave-out notice says it under the figure", async () => {
    await strip({
      strip: {
        first: { kind: "incomeOnly", figure: 2085, leavesOut: "Not counting Plan 1." },
        second: { kind: "none" },
        collapsed: false,
        ratesNotice: null,
      },
    });
    expect(
      screen.getByLabelText("Income in your budget, £2,085, Not counting Plan 1."),
    ).toBeTruthy();
  });

  it("loading: two cells of still blocks, hidden from screen readers; nothing with no strip", async () => {
    await strip({ loading: true });
    expect(
      screen.getByTestId("kpi-strip-loading-first", { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByTestId("kpi-strip-loading-second", { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByTestId("kpi-strip-loading")).toBeNull();
    await strip({});
    expect(screen.queryByTestId("kpi-strip", { includeHiddenElements: true })).toBeNull();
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
    // Home's strip words never appear here.
    expect(screen.queryByText("Left over each month")).toBeNull();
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
          expect(viewStyle(screen.getByTestId(String(id)).props.style)).toMatchObject({ flex: 1 });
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
      const tip = screen.getByTestId("kpi-strip-sp-explain");
      await fireEvent.press(screen.getByTestId("kpi-strip-sp-explain-trigger"));
      expect(screen.getByTestId("kpi-strip-sp-explain-body")).toBeOnTheScreen();
      await screen.rerender(fourAt(840, props));
      expect(direction()).toBe("row");
      expect(screen.getByTestId("kpi-strip-sp-explain")).toBe(tip);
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
      const styleOf = (id: string) =>
        StyleSheet.flatten<ViewStyle>(screen.getByTestId(id).props.style);
      await strip(four);
      expect(styleOf("kpi-strip")).toMatchObject({ flexDirection: "row", flexWrap: "wrap" });
      for (const item of four.items) {
        // Two at 40% share a line; a third cannot join them.
        expect(styleOf(`kpi-strip-${item.key}`)).toMatchObject({ flexBasis: "40%", flexGrow: 1 });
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
      await strip(kpiStripStates.twoFigures);
      expect(direction()).toBe("row");
    });

    it("stacked at 150% text and more (the phone's own size)", async () => {
      windowSize(390, 1.5);
      await strip(kpiStripStates.twoFigures);
      expect(direction()).toBe("column");
    });

    it("side by side just under 150% text", async () => {
      windowSize(390, 1.49);
      await strip(kpiStripStates.twoFigures);
      expect(direction()).toBe("row");
    });

    it("side by side at 320 points wide with the default text (STYLE-GUIDE 12, KpiStrip)", async () => {
      windowSize(320, 1);
      await strip(kpiStripStates.twoFigures);
      expect(direction()).toBe("row");
    });

    it("a gallery preview at 200% stacks", async () => {
      await strip(kpiStripStates.twoFigures, { textScale: 2 });
      expect(direction()).toBe("column");
    });
  });

  // The loading blocks hold no text; their heights follow the text size (skeletonHeights).
  it.each(Object.entries(kpiStripStates).filter(([name]) => name !== "loading"))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<KpiStrip {...props} />);
    },
  );

  describe("info tip", () => {
    const EXPLAIN =
      "The income in your budget, minus your bills, living costs and what you put aside for savings each month.";

    it("twoFigures offers About Left over each month, toggles its text and announces on open", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      await strip(kpiStripStates.twoFigures);

      const trigger = screen.getByRole("button", { name: "About Left over each month" });
      expect(trigger.props.accessibilityState).toMatchObject({ expanded: false });
      expect(screen.queryByText(EXPLAIN)).toBeNull();

      await userEvent.setup().press(trigger);
      expect(
        screen.getByRole("button", { name: "About Left over each month" }).props.accessibilityState,
      ).toMatchObject({
        expanded: true,
      });
      expect(screen.getByText(EXPLAIN)).toBeOnTheScreen();
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith(EXPLAIN);

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "About Left over each month" }));
      expect(screen.queryByText(EXPLAIN)).toBeNull();
      expect(
        screen.getByRole("button", { name: "About Left over each month" }).props.accessibilityState,
      ).toMatchObject({ expanded: false });
      expect(announce).toHaveBeenCalledTimes(1);
    });

    it("short offers About Short each month with the same explanation", async () => {
      await strip(kpiStripStates.short);
      const trigger = screen.getByRole("button", { name: "About Short each month" });
      await userEvent.setup().press(trigger);
      expect(screen.getByText(EXPLAIN)).toBeOnTheScreen();
    });

    it.each([
      ["twoFigures", "Left over each month", "kpi-strip-left-over", kpiStripStates.twoFigures],
      ["short", "Short each month", "kpi-strip-short", kpiStripStates.short],
    ] as const)(
      "%s places the info tip trigger beside %s above the figure group",
      async (_name, label, groupTestID, props) => {
        await strip(props);
        const card = screen.getByTestId("kpi-strip-first");
        const childIds = card.children.map((child) => stringProp(asElement(child), "testID"));
        // The card's grain clip comes first, under the content (Card).
        // The label area (with its i) is wrapped so the row can level the figures.
        expect(childIds).toEqual([
          "kpi-strip-first-grain-clip",
          "kpi-strip-first-label-level",
          groupTestID,
        ]);

        const row = screen.getByTestId("kpi-strip-first-explain-row");
        expect(viewStyle(row.props.style).flexDirection).toBe("row");
        expect(within(row).getByText(label, { includeHiddenElements: true })).toBeOnTheScreen();
        expect(within(row).getByRole("button", { name: `About ${label}` })).toBeOnTheScreen();

        await userEvent.setup().press(within(row).getByRole("button", { name: `About ${label}` }));
        const explain = screen.getByTestId("kpi-strip-first-explain");
        expect(explain.children.map((child) => stringProp(asElement(child), "testID"))).toEqual([
          "kpi-strip-first-explain-row",
          "kpi-strip-first-explain-body",
        ]);
      },
    );

    it.each([
      [
        "twoFigures",
        "Left over each month",
        "Left over each month, £125, From your budget",
        kpiStripStates.twoFigures,
      ],
      [
        "short",
        "Short each month",
        "Short each month, £240, From your budget",
        kpiStripStates.short,
      ],
    ] as const)(
      "%s hides the visible label from screen readers so %s is announced once plus its info button",
      async (_name, label, spoken, props) => {
        await strip(props);
        const card = screen.getByTestId("kpi-strip-first");
        expect(within(card).queryByText(label)).toBeNull();
        const visibleLabel = within(card).getByText(label, { includeHiddenElements: true });
        expect(visibleLabel).toBeOnTheScreen();
        expect(visibleLabel.props.accessibilityElementsHidden).toBe(true);
        expect(visibleLabel.props.importantForAccessibility).toBe("no-hide-descendants");
        expect(within(card).getByRole("button", { name: `About ${label}` })).toBeOnTheScreen();
        expect(within(card).getByLabelText(spoken).props.accessible).toBe(true);
        expect(
          within(card)
            .getAllByLabelText(new RegExp(label))
            .map((el) => stringProp(el, "accessibilityLabel")),
        ).toEqual([`About ${label}`, spoken]);

        const second = screen.getByTestId("kpi-strip-second");
        expect(
          within(second).getByText("What you owe").props.accessibilityElementsHidden,
        ).toBeUndefined();
      },
    );

    it.each([
      ["incomeOnly", kpiStripStates.incomeOnly],
      ["refused", kpiStripStates.refused],
      ["budgetFigures", kpiStripStates.budgetFigures],
    ] as const)("%s shows no info tip trigger", async (_name, props) => {
      await strip(props);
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
      await strip(kpiStripStates.prompt);
      expect(await tileOf("kpi-strip-prompt")).toBe("standard-light");
    });

    it("Home's two cards and the loading cells carry the figure grain too", async () => {
      await strip(kpiStripStates.twoFigures);
      expect(await tileOf("kpi-strip-first")).toBe("figure-light");
      expect(await tileOf("kpi-strip-second")).toBe("figure-light");
      await strip({ loading: true });
      expect(await tileOf("kpi-strip-loading-first")).toBe("figure-light");
    });

    it("in Midnight a card steps up to the overlay and its caption is text.muted", async () => {
      await strip(kpiStripStates.twoFigures, { scheme: "dark" });
      const card = viewStyle(
        screen.getByTestId("kpi-strip-first", { includeHiddenElements: true }).props.style,
      );
      expect(card.backgroundColor).toBe("#2a3039");
      // text.muted from native.generated.ts: 5.2:1 over the figure grain (hierarchy audit, 9 Dec 2026).
      expect(textOf("From your budget").color).toBe("#a9afb9");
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

const hiddenStrip = (props: Partial<KpiStripProps>) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden: true }}>
        <KpiStrip {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

const all = { includeHiddenElements: true };

const hiddenLook = async (props: Partial<KpiStripProps>) => {
  await hiddenStrip(props);
  const result = {
    label: screen.getByText("Balance each month", all).props.children,
    spoken: screen.getByLabelText("Balance each month, Hidden, From your budget").props
      .accessibilityLabel,
    colour: textStyle(screen.getAllByText("£••••")[0]?.props.style).color,
    group: screen.getByTestId("kpi-strip-balance-hidden").props.testID,
  };
  await screen.unmount();
  return result;
};

describe("KpiStrip with amounts hidden (E12 S18, owner decision 9 Dec 2026)", () => {
  beforeEach(() => {
    windowSize(390, 1);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ["short", kpiStripStates.short],
    ["left over", kpiStripStates.twoFigures],
  ] as const)(
    "%s: one neutral label, drawn and spoken, that does not give the sign away",
    async (_name, props) => {
      await hiddenStrip(props);
      expect(screen.queryByText(/Short|Left over/, all)).toBeNull();
      expect(screen.queryByLabelText(/Short|Left over/, all)).toBeNull();
      expect(screen.getByText("Balance each month", all)).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Balance each month, Hidden, From your budget"),
      ).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "About Balance each month" })).toBeOnTheScreen();
      // No group test id names the sign either.
      expect(screen.queryByTestId("kpi-strip-short", all)).toBeNull();
      expect(screen.queryByTestId("kpi-strip-left-over", all)).toBeNull();
      expect(screen.getByTestId("kpi-strip-balance-hidden")).toBeOnTheScreen();
    },
  );

  it("short: the mask and the label keep the ordinary colours, with no icon (no negative tone)", async () => {
    await hiddenStrip(kpiStripStates.short);
    const masks = screen.getAllByText("£••••");
    expect(textStyle(masks[0]?.props.style).color).toBe(light.colors["text.primary"]);
    expect(textOf("Balance each month").color).toBe(light.colors["text.muted"]);
  });

  it("short and left over look and sound identical while hidden", async () => {
    const short = await hiddenLook(kpiStripStates.short);
    const leftOver = await hiddenLook(kpiStripStates.twoFigures);
    expect(short).toEqual(leftOver);
    expect(short.label).toBe("Balance each month");
  });

  it("refused: the cell reads Balance each month too, not Left over each month", async () => {
    await hiddenStrip(kpiStripStates.refused);
    expect(screen.queryByText(/Left over|Short/, all)).toBeNull();
    expect(screen.getByText("Balance each month", all)).toBeOnTheScreen();
  });

  it("leaves the account kind labels alone: What you owe and Pension pots still show", async () => {
    await hiddenStrip(kpiStripStates.short);
    expect(screen.getByText("What you owe")).toBeOnTheScreen();
    await screen.unmount();
    await hiddenStrip(kpiStripStates.incomeOnly);
    expect(screen.getByText("Pension pots")).toBeOnTheScreen();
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
    await strip(kpiStripStates.twoFigures);
    await layOut("first", 20);
    await layOut("second", 40);
    expect(viewStyle(labelArea("first").props.style).minHeight).toBe(40);
    expect(viewStyle(labelArea("second").props.style).minHeight).toBe(40);
  });

  it("lets the row shrink back when the tall label gets shorter", async () => {
    await strip(kpiStripStates.twoFigures);
    await layOut("first", 20);
    await layOut("second", 40);
    await layOut("second", 20);
    expect(viewStyle(labelArea("first").props.style).minHeight).toBe(20);
  });

  it("leaves stacked cards alone", async () => {
    await strip(kpiStripStates.twoFigures, { textScale: 2 });
    expect(
      screen.queryByTestId("kpi-strip-first-label-level", { includeHiddenElements: true }),
    ).toBeNull();
  });
});
