import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetRing } from "./BudgetRing";
import type { BudgetRingProps } from "./BudgetRing";
import { budgetRingStates } from "./BudgetRing.states";
import { sliceAt } from "./BudgetRing.styles";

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
  it("reads the total, then the chosen slice, as one item", async () => {
    await draw(budgetRingStates.total);
    expect(screen.getByLabelText("Going out, £1,000 a month")).toBeOnTheScreen();
    await draw(budgetRingStates.chosen);
    expect(screen.getByLabelText("Bills, £300, 30% of going out")).toBeOnTheScreen();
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

  it.each(Object.entries(budgetRingStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<BudgetRing {...props} />);
  });
});
