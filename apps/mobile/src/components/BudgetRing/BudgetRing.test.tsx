import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetRing } from "./BudgetRing";
import type { BudgetRingProps } from "./BudgetRing";
import { budgetRingStates } from "./BudgetRing.states";
import { ringScale, sliceAt } from "./BudgetRing.styles";

const HIDDEN = { includeHiddenElements: true } as const;

const draw = (props: BudgetRingProps, textScale = 1) =>
  render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <BudgetRing {...props} />
    </ThemeProvider>,
  );
const slice = (key: string) => screen.getByTestId(`budget-ring-slice-${key}`, HIDDEN).props;

const touch = (locationX: number, locationY: number) =>
  fireEvent.press(screen.getByTestId("budget-ring-touch", HIDDEN), {
    nativeEvent: { locationX, locationY },
  });

describe("BudgetRing", () => {
  it("shows the total, then the chosen slice, in the middle, unread: the list says every figure", async () => {
    await draw(budgetRingStates.total);
    expect(screen.queryByText("Going out")).toBeNull();
    expect(screen.getByTestId("budget-ring-middle", HIDDEN)).toHaveTextContent(
      "Going out£1,000a month",
    );
    await draw(budgetRingStates.chosen);
    expect(screen.getByTestId("budget-ring-middle", HIDDEN)).toHaveTextContent(
      "Bills£30030% of going out",
    );
  });

  it("draws the slices to their shares, less the gap, with the chosen one thicker", async () => {
    await draw(budgetRingStates.chosen);
    // The radius is (208 - 29) / 2 = 89.5, so the ring is 179 pi = 562.35 long. Bills is 30%:
    // 168.70, less 3 = 165.70, and starts half way, 281.17, plus half a gap = 282.67.
    const { strokeDasharray, strokeDashoffset, strokeWidth } = slice("bills");
    expect(Number.parseFloat(String(strokeDasharray))).toBeCloseTo(165.7, 1);
    expect(strokeDashoffset).toBeCloseTo(-282.67, 1);
    expect(strokeWidth).toBe(29);
    expect(slice("housing").strokeWidth).toBe(20);
  });

  // Clockwise from the top: housing the right half, bills to 80% (9.6 on a clock), then other.
  it.each([
    ["right", 193, 104, "housing"],
    ["bottom left", 41, 167, "bills"],
    ["top left", 60, 26, "other"],
    ["middle", 104, 104, null],
    ["corner", 2, 2, null],
  ])("a touch on the %s finds %s, %s: %s", (_name, x, y, key) => {
    expect(sliceAt(budgetRingStates.total.slices, x, y)).toBe(key);
  });

  it("says which slice was touched, and nothing for a touch in the middle", async () => {
    const onChoose = jest.fn();
    await draw({ ...budgetRingStates.total, onChoose });
    await touch(104, 104);
    expect(onChoose).not.toHaveBeenCalled();
    await touch(193, 104);
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith("housing");
  });

  it("finds the same slice where the ring has grown with the text", async () => {
    const onChoose = jest.fn();
    await draw({ ...budgetRingStates.total, onChoose }, 1.4);
    // It stops at 1.2 times its size: the bottom left touch (41, 167) is at (49.2, 200.4).
    await touch(49.2, 200.4);
    expect(onChoose).toHaveBeenCalledWith("bills");
  });

  it.each([
    // A card is about 350 wide on a 390 phone and 557 on a 597 one. 350 x 0.55 = 192.5, under 208.
    ["390 wide", 350, 1, 1],
    // 420 x 0.55 = 231, and 231 / 208 = 1.111.
    ["460 wide", 420, 1, 1.111],
    // 557 x 0.55 / 208 = 1.47, held at 1.35.
    ["597 wide", 557, 1, 1.35],
    ["390 wide with larger text", 350, 1.4, 1.2],
  ])("sizes the ring for a phone %s", (_name, row, textScale, scale) => {
    expect(ringScale(row, textScale)).toBeCloseTo(scale, 3);
  });

  it.each(Object.entries(budgetRingStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<BudgetRing {...props} />);
  });
});
