import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions, Linking } from "react-native";
import { TOOL_ITEMS } from "../../navigation/toolItems";
import type { ToolSlug } from "../../navigation/toolItems";
import { styleOf } from "../../testing/pageLayout";
import { pageContentSide } from "../../testing/pageSide";
import { layOutScreen } from "../../testing/pageWidth";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Calculator } from "./Calculator";

/** The clock web's characterisation run uses (calculators.characterisation.test.tsx). */
const NOW = new Date("2026-12-04T12:00:00Z");
/** A day in the 2027/28 tax year, whose Plan 1 threshold is not published (the tax tests' LATER). */
const LATER = new Date("2027-05-01T12:00:00Z");

const OVERDRAFT = "overdraft-cost-and-payoff-calculator";
const SECTION24 = "section-24-landlord-tax-calculator";
const STUDENT_LOAN = "uk-student-loan-overpay-or-invest-calculator";

async function show(slug: ToolSlug) {
  await render(
    <ThemeProvider scheme="light">
      <Calculator
        slug={slug}
        guide={{ url: `https://app.test.invalid/tools/${slug}`, exact: true }}
      />
    </ThemeProvider>,
  );
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

async function retype(testID: string, text: string) {
  const u = user();
  await u.clear(screen.getByTestId(testID));
  await u.type(screen.getByTestId(testID), text);
}

/** Says the held block is `height` tall, as the device does once it is drawn. */
const heldIs = (height: number) =>
  fireEvent(screen.getByTestId("calculator-held"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 320, height } },
  });

async function choose(testID: string, value: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await fireEvent.press(screen.getByTestId(`${testID}-option-${value}`));
}

const inResults = () => within(screen.getByTestId("calculator-tool-results"));
const inControls = () => within(screen.getByTestId("calculator-tool-controls"));

describe("Calculator on a tablet (tablet plan, piece 3)", () => {
  beforeEach(() => {
    // Jest's own window is at 200% text, where nothing is held.
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 750, height: 1334, scale: 2, fontScale: 1 });
    jest.useFakeTimers({ now: NOW });
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("runs wide from 840: web's 1,200 column, the 720 column under it", async () => {
    await show(OVERDRAFT);
    // 839: the 720 column in the middle, (839 - 720) / 2 rounded up = 60 either side.
    await layOutScreen(`calculator-${OVERDRAFT}`, 839);
    expect(pageContentSide()).toBe(60);
    // 840: wide, the 40 gutter; 1376: (1376 - 1200) / 2 = 88 either side.
    await layOutScreen(`calculator-${OVERDRAFT}`, 840);
    expect(pageContentSide()).toBe(40);
    await layOutScreen(`calculator-${OVERDRAFT}`, 1376);
    expect(pageContentSide()).toBe(88);
  });

  it("under 840: the outcome held with the line, the inputs, drawers and notice 24 apart below", async () => {
    await show(OVERDRAFT);
    await layOutScreen(`calculator-${OVERDRAFT}`, 839);
    await heldIs(Dimensions.get("window").height / 3 - 1);
    // Pinned, as on a phone (ruling 9).
    const header = screen.getByTestId(`calculator-${OVERDRAFT}-header`);
    expect(within(header).getByTestId("tool-outcome")).toBeOnTheScreen();
    expect(styleOf("calculator-tool").flexDirection).toBeUndefined();
    expect(styleOf("calculator-tool")).toMatchObject({ gap: 24 });
    expect(styleOf("calculator-tool-results")).toMatchObject({ gap: 24 });
    expect(inResults().queryByTestId("tool-outcome")).toBeNull();
    expect(inResults().getByTestId("overdraft-explainer")).toBeOnTheScreen();
    expect(inResults().getByTestId("projection-notice")).toBeOnTheScreen();
  });

  it.each(TOOL_ITEMS.map((tool) => tool.slug))(
    "%s from 840: the inputs in 5 twelfths, the outcome, drawers and notice in 7, nothing held",
    async (slug) => {
      await show(slug);
      await layOutScreen(`calculator-${slug}`, 840);
      // A held block this short would pin on a phone; on a wide page nothing is held.
      await heldIs(10);
      expect(screen.queryByTestId(`calculator-${slug}-header`)).toBeNull();
      expect(styleOf("calculator-tool")).toMatchObject({ flexDirection: "row", gap: 24 });
      expect(styleOf("calculator-tool-controls")).toMatchObject({ flexGrow: 5 });
      expect(styleOf("calculator-tool-results")).toMatchObject({ flexGrow: 7 });
      // Web's order: the line across the top, the inputs first, then the outcome.
      expect(
        within(screen.getByTestId("calculator-held")).queryByTestId("calculator-outcome"),
      ).toBeNull();
      expect(screen.getAllByTestId("calculator-outcome")).toHaveLength(1);
      expect(inResults().getByTestId("calculator-outcome")).toBeOnTheScreen();
      // Splitting a bill is a sum with no projection in it, so that tool alone has no notice.
      expect(inResults().queryAllByTestId("projection-notice")).toHaveLength(
        slug === "split-a-bill-calculator" ? 0 : 1,
      );
      expect(inControls().queryByTestId("projection-notice")).toBeNull();
      expect(inControls().getAllByTestId(/^(tool-inputs|debt-rows)-/).length).toBeGreaterThan(0);
      expect(inResults().queryAllByTestId(/^tool-inputs-/)).toHaveLength(0);
    },
  );

  it("turning wide to narrow holds nothing on the line's wide height, only once measured again", async () => {
    await show(OVERDRAFT);
    await layOutScreen(`calculator-${OVERDRAFT}`, 1024);
    // Wide, the held block is the line alone: short enough to pin on a phone.
    await heldIs(10);
    expect(screen.queryByTestId(`calculator-${OVERDRAFT}-header`)).toBeNull();
    await layOutScreen(`calculator-${OVERDRAFT}`, 839);
    // That height was measured wide, so it does not pin the line and outcome now under 840.
    expect(screen.queryByTestId(`calculator-${OVERDRAFT}-header`)).toBeNull();
    // Measured again with the outcome in it: a third of the screen or more, still nothing held.
    await heldIs(Dimensions.get("window").height / 3);
    expect(screen.queryByTestId(`calculator-${OVERDRAFT}-header`)).toBeNull();
    // A narrow block under a third pins, as on a phone.
    await heldIs(Dimensions.get("window").height / 3 - 1);
    expect(screen.getByTestId(`calculator-${OVERDRAFT}-header`)).toBeOnTheScreen();
  });

  it("keeps a typed figure, an open input drawer and an open explainer as the tablet turns across 840", async () => {
    await show(SECTION24);
    await layOutScreen(`calculator-${SECTION24}`, 1024);
    await fireEvent.press(screen.getByTestId("section-24-costs-toggle"));
    await fireEvent.press(screen.getByTestId("section-24-explainer-toggle"));
    await retype("section-24-costs-inputs-allowableExpenses", "1000");
    const field = screen.getByTestId("section-24-costs-inputs-allowableExpenses");
    const rent = screen.getByTestId("tool-inputs-rentalIncome");
    for (const width of [839, 840, 839]) {
      await layOutScreen(`calculator-${SECTION24}`, width);
      expect(styleOf("calculator-tool").flexDirection).toBe(width < 840 ? undefined : "row");
      expect(screen.getByTestId("section-24-costs-inputs-allowableExpenses")).toBe(field);
      expect(field).toHaveDisplayValue("1,000");
      expect(screen.getByTestId("tool-inputs-rentalIncome")).toBe(rent);
      // Both drawers still open: their contents still drawn.
      expect(inControls().getByTestId("section-24-costs-inputs")).toBeOnTheScreen();
      expect(inResults().getByText(/^Mortgage interest is not deducted/)).toBeOnTheScreen();
    }
  });

  it("a refused estimate: on a phone no empty column opens under the inputs; wide, the line sits beside them", async () => {
    jest.setSystemTime(LATER);
    await show(STUDENT_LOAN);
    await choose("student-loan-plan", "plan1");
    expect(screen.getByTestId("calculator-refusal")).toBeOnTheScreen();
    expect(screen.queryByTestId("calculator-tool-results")).toBeNull();
    await layOutScreen(`calculator-${STUDENT_LOAN}`, 840);
    expect(styleOf("calculator-tool").flexDirection).toBe("row");
    expect(inResults().getByTestId("calculator-refusal")).toBeOnTheScreen();
    expect(inResults().queryByTestId("projection-notice")).toBeNull();
  });
});
