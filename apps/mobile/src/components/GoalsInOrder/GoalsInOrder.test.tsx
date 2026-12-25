import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { focusScreenReader } from "../../device/focusScreenReader";
import { SAVED_ORDER } from "../../features/budget/yearPlanTestData";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { GoalsInOrder } from "./GoalsInOrder";
import type { GoalsInOrderProps } from "./GoalsInOrder";
import { goalsInOrderStates } from "./GoalsInOrder.states";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const draw = (props: GoalsInOrderProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <GoalsInOrder {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );
const row = (id: string) => within(screen.getByTestId(`goal-order-${id}`));

describe("GoalsInOrder", () => {
  beforeEach(() => jest.mocked(focusScreenReader).mockClear());

  it("shows the month for each one in the saved order", async () => {
    await draw(goalsInOrderStates.saved);
    expect(screen.getByText("Your budget leaves £95 each month.")).toBeOnTheScreen();
    expect(row("debt-card").getByLabelText("In this order, September 2027")).toBeOnTheScreen();
    expect(row("debt-card").getByLabelText("At what you pay now, December 2028")).toBeOnTheScreen();
    expect(row("goal-fund").queryByText("In this order")).toBeNull();
    expect(screen.queryByTestId("goals-in-order-keep")).toBeNull();
  });

  it("sets an order being tried beside the saved one, and keeps it only when asked", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const keep = jest.fn(() => Promise.resolve(true));
    const { saved } = goalsInOrderStates;
    await draw({ ...saved, order: { ...saved.order, keep } });
    const user = userEvent.setup();
    await user.press(screen.getByLabelText("Move Holiday up"));
    expect(announce).toHaveBeenLastCalledWith("Holiday is now 1 of 2.");
    expect(
      row("debt-card").getByLabelText("In this order, February 2028, 5 months later"),
    ).toBeOnTheScreen();
    expect(keep).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("goals-in-order-keep"));
    expect(keep).toHaveBeenCalledWith([SAVED_ORDER[1], SAVED_ORDER[0]]);
    expect(announce).toHaveBeenLastCalledWith("Your order is saved.");
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
  });

  it("goes back to the saved order, with the screen reader on its heading", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const clearProblem = jest.fn();
    const { saved } = goalsInOrderStates;
    await draw({ ...saved, order: { ...saved.order, clearProblem } });
    const user = userEvent.setup();
    await user.press(screen.getByLabelText("Take out of the order: Card"));
    expect(screen.getByText("This order")).toBeOnTheScreen();
    await user.press(screen.getByTestId("goals-in-order-back"));
    expect(screen.getByText("1. Card")).toBeOnTheScreen();
    expect(announce).toHaveBeenLastCalledWith("Your order");
    expect(focusScreenReader).toHaveBeenCalledTimes(2);
    expect(clearProblem).toHaveBeenCalledTimes(2);
  });

  it("keeps the place of a saved goal that has no row, such as one already reached", async () => {
    const keep = jest.fn(() => Promise.resolve(true));
    const { saved } = goalsInOrderStates;
    const reached = { kind: "goal", id: "reached" };
    await draw({ ...saved, order: { ...saved.order, saved: [reached, ...SAVED_ORDER], keep } });
    const user = userEvent.setup();
    await user.press(screen.getByLabelText("Move Holiday up"));
    await user.press(screen.getByTestId("goals-in-order-keep"));
    expect(keep).toHaveBeenCalledWith([reached, SAVED_ORDER[1], SAVED_ORDER[0]]);
  });

  it("leaves a move made while an order is being saved", async () => {
    const saving = Promise.withResolvers<boolean>();
    const { saved } = goalsInOrderStates;
    await draw({ ...saved, order: { ...saved.order, keep: () => saving.promise } });
    const user = userEvent.setup();
    await user.press(screen.getByLabelText("Move Holiday up"));
    await user.press(screen.getByTestId("goals-in-order-keep"));
    await user.press(screen.getByLabelText("Take out of the order: Card"));
    await act(async () => saving.resolve(true));
    expect(screen.getByTestId("goals-in-order-keep")).toBeOnTheScreen();
    expect(screen.queryByText("2. Card")).toBeNull();
  });

  it("leads to where a goal or a debt is added when there are none", async () => {
    const onOpenSavings = jest.fn();
    const onOpenDebt = jest.fn();
    await draw({ ...goalsInOrderStates.noGoalsOrDebts, onOpenSavings, onOpenDebt });
    const user = userEvent.setup();
    await user.press(screen.getByText("Go to Savings"));
    await user.press(screen.getByText("Go to Cards and loans"));
    expect([onOpenSavings.mock.calls.length, onOpenDebt.mock.calls.length]).toEqual([1, 1]);
  });

  it("lets an order be tried offline, and says that keeping it needs a connection", async () => {
    await draw({ ...goalsInOrderStates.nothingInTheOrder, offline: true });
    await userEvent.setup().press(screen.getByLabelText("Add to the order: Card"));
    expect(row("debt-card").getByText("September 2027")).toBeOnTheScreen();
    expect(screen.getByText(/Keeping it needs a connection/)).toBeOnTheScreen();
    expect(screen.queryByTestId("goals-in-order-keep")).toBeNull();
  });

  it("gives no month while a payment may not be in the budget, and opens the budget", async () => {
    const onOpenBudget = jest.fn();
    await draw({ ...goalsInOrderStates.paymentNotLinked, onOpenBudget });
    expect(screen.queryByText("In this order")).toBeNull();
    await userEvent.setup().press(screen.getByText("Link a budget entry"));
    expect(onOpenBudget).toHaveBeenCalled();
  });

  it("never says there are no goals when they could not be read", async () => {
    await draw(goalsInOrderStates.goalsNotRead);
    expect(screen.getByText("We could not load your goals.")).toBeOnTheScreen();
    expect(screen.queryByText(/no goals or debts/)).toBeNull();
  });

  it("gives no amount away where amounts are hidden", async () => {
    await draw(goalsInOrderStates.nothingLeft, true);
    expect(screen.queryByText(/£|leaves nothing|paid/)).toBeNull();
    expect(row("debt-card").getAllByText("December 2028")).not.toHaveLength(0);
  });

  it.each(Object.entries(goalsInOrderStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<GoalsInOrder {...props} />);
  });
});
