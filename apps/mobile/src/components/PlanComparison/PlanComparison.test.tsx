import { PLAN_RESULT } from "@flump/copy/planAChange";
import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { everyString } from "../../testing/everyString";
import { stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanComparison } from "./PlanComparison";
import type { PlanComparisonProps } from "./PlanComparison";
import { planComparisonStates } from "./PlanComparison.states";

const show = (props: PlanComparisonProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <PlanComparison {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

const page = (props: PlanComparisonProps) => (
  <ThemeProvider scheme="light">
    <PlanComparison {...props} />
  </ThemeProvider>
);

const textIn = (testID: string) =>
  within(screen.getByTestId(testID))
    .getAllByText(/./)
    .map((node) => stringProp(node, "children"))
    .join("|");

function inOrder(words: ReadonlyArray<string>) {
  const page = JSON.stringify(screen.toJSON());
  const places = words.map((word) => page.indexOf(word));
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
}

const ORDER: ReadonlyArray<string> = [
  PLAN_RESULT.leftOver,
  PLAN_RESULT.shortMonths,
  PLAN_RESULT.setAside,
  PLAN_RESULT.savingsBalance,
  PLAN_RESULT.breathingRoom,
];

describe("PlanComparison", () => {
  it("shows both sides with the same lines in the same order, each labelled first", async () => {
    await show(planComparisonStates.bigCost);
    for (const [side, label, title] of [
      ["yours", PLAN_RESULT.estimate, PLAN_RESULT.yours],
      ["withPlan", PLAN_RESULT.illustration, PLAN_RESULT.withPlan],
    ]) {
      const words = textIn(`plan-comparison-${side}`).split("|");
      expect(words.slice(0, 2)).toEqual([label, title]);
      expect(words.filter((word) => ORDER.includes(word))).toEqual(ORDER);
    }
  });

  it("works out the figures of each side", async () => {
    await show(planComparisonStates.bigCost);
    // 12 months of 2,000 in less 1,500 rent and 100 saved: 12 x 400 = 4,800. Saved from January: 11 x 100.
    expect(screen.getByLabelText("Left over, £4,800")).toBeOnTheScreen();
    // The 5,000 boiler is all that differs: 4,800 - 5,000 = -200.
    expect(
      screen.getByLabelText("Left over, minus £200, £5,000 less than your figures"),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Set aside by the end, £1,100")).toBeOnTheScreen();
    expect(screen.getByLabelText("Short months, 1 month")).toBeOnTheScreen();
    expect(screen.getByLabelText("Short months, None")).toBeOnTheScreen();
  });

  it("keeps the guidance line and the basis in view, once, between the result and the months", async () => {
    await show(planComparisonStates.bigCost);
    expect(screen.getAllByText("Guidance, not advice.")).toHaveLength(1);
    inOrder([
      PLAN_RESULT.breathingRoom,
      "Guidance, not advice.",
      PLAN_RESULT.balanceBasis,
      PLAN_RESULT.childrenOut,
      PLAN_RESULT.monthByMonth,
    ]);
    expect(screen.queryByText(PLAN_RESULT.linkedBasis)).not.toBeOnTheScreen();
  });

  it("shows how far savings go, and no breathing room, when income stops", async () => {
    await show(planComparisonStates.incomeStopped);
    expect(screen.queryByText(PLAN_RESULT.breathingRoom)).not.toBeOnTheScreen();
    expect(textIn("plan-comparison-cover-yours")).toContain("No short months in these 12 months.");
    expect(textIn("plan-comparison-cover-withPlan")).toContain("Illustration|With this plan");
    inOrder([
      PLAN_RESULT.childrenOut,
      "No short months in these 12 months.",
      PLAN_RESULT.monthByMonth,
    ]);
    expect(JSON.stringify(screen.toJSON())).not.toMatch(
      /run out|overdraft|borrow|runway|months of cover/i,
    );
  });

  it("reads Not set for every figure it does not know, never £0", async () => {
    await show(planComparisonStates.notSet);
    for (const label of [
      PLAN_RESULT.leftOver,
      PLAN_RESULT.shortMonths,
      PLAN_RESULT.savingsBalance,
    ]) {
      expect(screen.getAllByLabelText(`${label}, Not set`)).toHaveLength(2);
    }
    expect(screen.getAllByLabelText(`${PLAN_RESULT.breathingRoom}, Not set`)).toHaveLength(2);
    expect(screen.getByText(PLAN_RESULT.linkedBasis)).toBeOnTheScreen();
  });

  it("reads the new result out once typing stops, and not on arrival", async () => {
    jest.useFakeTimers();
    const said = jest.mocked(AccessibilityInfo.announceForAccessibility);
    said.mockClear();
    const { rerender } = await render(page(planComparisonStates.incomeStopped));
    await act(() => jest.runAllTimers());
    expect(said).not.toHaveBeenCalled();
    await rerender(page(planComparisonStates.bigCost));
    await act(() => jest.runAllTimers());
    expect(said.mock.calls).toEqual([["Illustration. With this plan. Left over: minus £200."]]);
    jest.useRealTimers();
  });

  it("opens a month of either period for both sides, one at a time", async () => {
    await show(planComparisonStates.bigCost);
    const user = userEvent.setup();
    const next = within(screen.getByTestId("plan-comparison-next")).getAllByRole("button");
    const after = within(screen.getByTestId("plan-comparison-after")).getAllByRole("button");
    expect([next.length, after.length]).toEqual([12, 12]);
    const february = screen.getByRole("button", {
      name: "February 2027. Estimate. Your figures: left over £400. Illustration. With this plan: left over minus £4,600",
      expanded: false,
    });
    await user.press(february);
    expect(textIn("plan-comparison-next-2027-02-withPlan")).toContain(
      "Illustration|With this plan",
    );
    expect(screen.getByLabelText("Going out, £6,500")).toBeOnTheScreen();
    expect(screen.getByLabelText("Going out, £1,500")).toBeOnTheScreen();
    await user.press(screen.getByTestId("plan-comparison-after-2027-12"));
    expect(
      screen.getByTestId("plan-comparison-after-2027-12", {}).props.accessibilityState,
    ).toMatchObject({ expanded: true });
    await user.press(screen.getByTestId("plan-comparison-next-2027-02"));
    expect(screen.queryByTestId("plan-comparison-next-2027-02-open")).not.toBeOnTheScreen();
  });

  it.each(["bigCost", "incomeStopped"] as const)(
    "hides every figure in the words and the labels: %s",
    async (state) => {
      await show(planComparisonStates[state], true);
      await userEvent.setup().press(screen.getByTestId("plan-comparison-next-2027-02"));
      expect(
        everyString().filter((text) =>
          /£\d|About \d|, \d|^\d+ months?|No short months|None/.test(text),
        ),
      ).toEqual([]);
      expect(screen.getAllByLabelText("Left over, Hidden").length).toBeGreaterThan(0);
      expect(screen.getAllByLabelText("Short months, Hidden")).toHaveLength(2);
    },
  );

  it.each(Object.entries(planComparisonStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanComparison {...props} />);
  });
});
