import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import { focusScreenReader } from "../../device/focusScreenReader";
import { SAVED_ORDER } from "../../features/budget/yearPlanTestData";
import { ShowInPage } from "../../navigation/showInPage";
import { SCREEN_READER_SETTLE_MS } from "../../navigation/useFocusAfterDraw";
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

const pressing = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(() => jest.advanceTimersByTime(SCREEN_READER_SETTLE_MS));

type Reason = GoalsInOrderProps["order"]["problem"];

function Refused({ reason }: { reason: Reason }) {
  const { saved } = goalsInOrderStates;
  const [problem, setProblem] = useState<Reason>(null);
  const keep = () => {
    setProblem(reason);
    return Promise.resolve(false);
  };
  return <GoalsInOrder {...saved} order={{ ...saved.order, problem, keep }} />;
}

describe("GoalsInOrder", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(focusScreenReader).mockReset();
  });
  afterEach(() => jest.useRealTimers());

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
    const user = pressing();
    await user.press(screen.getByLabelText("Move Holiday up"));
    expect(announce).toHaveBeenLastCalledWith("Holiday is now 1 of 2.");
    await settle();
    expect(focusScreenReader).not.toHaveBeenCalled();
    expect(
      row("debt-card").getByLabelText("In this order, February 2028, 5 months later"),
    ).toBeOnTheScreen();
    expect(keep).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("goals-in-order-keep"));
    expect(keep).toHaveBeenCalledWith([SAVED_ORDER[1], SAVED_ORDER[0]]);
    expect(screen.getByLabelText("Your order is saved. Your order")).toBeOnTheScreen();
    await settle();
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
  });

  it("goes back to the saved order, with the screen reader on its heading", async () => {
    const clearProblem = jest.fn();
    const { saved } = goalsInOrderStates;
    await draw({ ...saved, order: { ...saved.order, clearProblem } });
    const user = pressing();
    await user.press(screen.getByLabelText("Take out of the order: Card"));
    expect(screen.getByLabelText("Card taken out of the order. This order")).toBeOnTheScreen();
    await user.press(screen.getByTestId("goals-in-order-back"));
    expect(screen.getByText("1. Card")).toBeOnTheScreen();
    expect(screen.getByLabelText("Your order")).toBeOnTheScreen();
    await settle();
    expect(focusScreenReader).toHaveBeenCalled();
    expect(clearProblem).toHaveBeenCalledTimes(2);
  });

  it("moves the screen reader only once the new heading is drawn", async () => {
    const seen: Array<string> = [];
    jest.mocked(focusScreenReader).mockImplementation(() => {
      seen.push(
        screen.queryByText("This order") ? "This order" : "Your order",
        screen.queryByLabelText("Take out of the order: Card") ? "still there" : "gone",
      );
    });
    await draw(goalsInOrderStates.saved);
    const user = pressing();
    await user.press(screen.getByLabelText("Take out of the order: Card"));
    await settle();
    expect(seen).toEqual(["This order", "gone"]);
    await user.press(screen.getByTestId("goals-in-order-back"));
    await settle();
    expect(seen.slice(2)).toEqual(["Your order", "still there"]);
  });

  it.each(["plus", "conflict", "failed"] as const)(
    "moves the screen reader to the reason an order is not kept, without saying it twice: %s",
    async (reason) => {
      const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
      await render(
        <ThemeProvider scheme="light">
          <Refused reason={reason} />
        </ThemeProvider>,
      );
      await pressing().press(screen.getByLabelText("Move Holiday up"));
      announce.mockClear();
      await pressing().press(screen.getByTestId("goals-in-order-keep"));
      await settle();
      expect(focusScreenReader).toHaveBeenCalledTimes(1);
      const moved = jest.mocked(focusScreenReader).mock.calls[0]?.[0];
      expect(moved).toHaveProperty("props.testID", "goals-in-order-problem");
      expect(announce).not.toHaveBeenCalled();
    },
  );

  it("brings a refusal into view for everyone, with its way to Flump Plus", async () => {
    const show = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <ShowInPage.Provider value={show}>
          <Refused reason="plus" />
        </ShowInPage.Provider>
      </ThemeProvider>,
    );
    await pressing().press(screen.getByLabelText("Move Holiday up"));
    expect(show).not.toHaveBeenCalled();
    await pressing().press(screen.getByTestId("goals-in-order-keep"));
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toHaveProperty("props.testID", "goals-in-order-refusal");
    const shown = within(screen.getByTestId("goals-in-order-refusal"));
    expect(shown.getByTestId("goals-in-order-problem")).toBeOnTheScreen();
    expect(shown.getByTestId("goals-in-order-plus-link")).toBeOnTheScreen();
  });

  it("says each of two adds in a row on a view, as an iPhone keeps a Text's first label while its words stay", async () => {
    await draw(goalsInOrderStates.nothingInTheOrder);
    const user = pressing();
    for (const [name, place] of [
      ["Card", "1 of 1"],
      ["Holiday", "2 of 2"],
    ]) {
      await user.press(screen.getByLabelText(`Add to the order: ${name}`));
      const heading = screen.getByRole("header", { name: `${name} is now ${place}. This order` });
      expect(heading.type).toBe("View");
    }
  });

  it("keeps its place when a move up follows an add at once", async () => {
    await draw(goalsInOrderStates.nothingInTheOrder);
    const user = pressing();
    await user.press(screen.getByLabelText("Add to the order: Card"));
    await user.press(screen.getByLabelText("Add to the order: Holiday"));
    await user.press(screen.getByLabelText("Move Holiday up"));
    await settle();
    expect(focusScreenReader).not.toHaveBeenCalled();
    expect(screen.getByLabelText("This order")).toBeOnTheScreen();
  });

  it("leads to Flump Plus when keeping an order is refused, and only then", async () => {
    const onOpenPlus = jest.fn();
    const drawn = await draw({ ...goalsInOrderStates.keepingNeedsPlus, onOpenPlus });
    await pressing().press(screen.getByRole("link", { name: "See Flump Plus" }));
    expect(onOpenPlus).toHaveBeenCalledTimes(1);
    await drawn.unmount();
    await draw(goalsInOrderStates.saved);
    expect(screen.queryByText("See Flump Plus")).toBeNull();
  });

  it("keeps the place of a saved goal that has no row, such as one already reached", async () => {
    const keep = jest.fn(() => Promise.resolve(true));
    const { saved } = goalsInOrderStates;
    const reached = { kind: "goal", id: "reached" };
    await draw({ ...saved, order: { ...saved.order, saved: [reached, ...SAVED_ORDER], keep } });
    const user = pressing();
    await user.press(screen.getByLabelText("Move Holiday up"));
    await user.press(screen.getByTestId("goals-in-order-keep"));
    expect(keep).toHaveBeenCalledWith([reached, SAVED_ORDER[1], SAVED_ORDER[0]]);
  });

  it("leaves a move made while an order is being saved", async () => {
    const saving = Promise.withResolvers<boolean>();
    const { saved } = goalsInOrderStates;
    await draw({ ...saved, order: { ...saved.order, keep: () => saving.promise } });
    const user = pressing();
    await user.press(screen.getByLabelText("Move Holiday up"));
    await user.press(screen.getByTestId("goals-in-order-keep"));
    await user.press(screen.getByLabelText("Take out of the order: Card"));
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    await act(async () => saving.resolve(true));
    expect(announce).toHaveBeenCalledWith("Your order is saved.");
    expect(screen.getByLabelText("Card taken out of the order. This order")).toBeOnTheScreen();
    expect(screen.getByTestId("goals-in-order-keep")).toBeOnTheScreen();
    expect(screen.queryByText("2. Card")).toBeNull();
  });

  it("leads to where a goal or a debt is added when there are none", async () => {
    const onOpenSavings = jest.fn();
    const onOpenDebt = jest.fn();
    await draw({ ...goalsInOrderStates.noGoalsOrDebts, onOpenSavings, onOpenDebt });
    const user = pressing();
    await user.press(screen.getByText("Go to Savings"));
    await user.press(screen.getByText("Go to Cards and loans"));
    expect([onOpenSavings.mock.calls.length, onOpenDebt.mock.calls.length]).toEqual([1, 1]);
  });

  it("lets an order be tried offline, and says that keeping it needs a connection", async () => {
    await draw({ ...goalsInOrderStates.nothingInTheOrder, offline: true });
    await pressing().press(screen.getByLabelText("Add to the order: Card"));
    expect(row("debt-card").getByText("September 2027")).toBeOnTheScreen();
    expect(screen.getByText(/Keeping it needs a connection/)).toBeOnTheScreen();
    expect(screen.queryByTestId("goals-in-order-keep")).toBeNull();
  });

  it("gives no month while a payment may not be in the budget, and opens the budget", async () => {
    const onOpenBudget = jest.fn();
    await draw({ ...goalsInOrderStates.paymentNotLinked, onOpenBudget });
    expect(screen.queryByText("In this order")).toBeNull();
    await pressing().press(screen.getByText("Link a budget entry"));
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
