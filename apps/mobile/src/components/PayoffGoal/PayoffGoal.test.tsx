import { act, render, screen, userEvent } from "@testing-library/react-native";
import { Alert } from "react-native";
import type { AccountGoalWrites, GoalWriteResult } from "../../data/accountGoals";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PayoffGoal } from "./PayoffGoal";
import type { PayoffGoalProps } from "./PayoffGoal";
import { payoffGoalStates } from "./PayoffGoal.states";

const draw = (props: PayoffGoalProps) =>
  render(
    <ThemeProvider scheme="light">
      <PayoffGoal {...props} />
    </ThemeProvider>,
  );

const saved: GoalWriteResult = { status: "saved" };

function fakeWrites(result: GoalWriteResult = saved) {
  return {
    add: jest.fn<ReturnType<AccountGoalWrites["add"]>, Parameters<AccountGoalWrites["add"]>>(
      async () => result,
    ),
    update: jest.fn<
      ReturnType<AccountGoalWrites["update"]>,
      Parameters<AccountGoalWrites["update"]>
    >(async () => result),
    remove: jest.fn<
      ReturnType<AccountGoalWrites["remove"]>,
      Parameters<AccountGoalWrites["remove"]>
    >(async () => result),
  };
}

/** Picks an option from a SelectField's sheet. */
async function choose(field: string, value: string) {
  const user = userEvent.setup();
  await user.press(screen.getByTestId(field));
  await user.press(screen.getByTestId(`${field}-option-${value}`));
}

async function confirmAlert(
  alert: jest.SpyInstance<void, Parameters<typeof Alert.alert>>,
  label: string,
) {
  const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => {
    await buttons.find((b) => b.text === label)?.onPress?.();
  });
}

afterEach(() => jest.restoreAllMocks());

describe("PayoffGoal", () => {
  it("with no month: the sentence and Set a month, no figures", async () => {
    await draw(payoffGoalStates.noMonth);
    expect(screen.getByText("Paid off by")).toBeOnTheScreen();
    expect(
      screen.getByText("Pick a month to see the monthly payment it takes to clear this."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Set a month" })).toBeOnTheScreen();
    expect(screen.queryByTestId("payoff-goal-goal")).toBeNull();
  });

  it("with a month: the title, the engine's lines and Change month and Remove", async () => {
    await draw(payoffGoalStates.withMonth);
    expect(screen.getByTestId("payoff-goal-title")).toHaveTextContent("Paid off by June 2027");
    expect(
      screen.getByText("That is £194 a month more than the £150 saved as your payment."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Change month" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Remove" })).toBeOnTheScreen();
    expect(screen.queryByTestId("payoff-goal-note")).toBeNull();
    expect(screen.queryByRole("button", { name: "Set a month" })).toBeNull();
  });

  it("a mortgage shows the lender note", async () => {
    await draw(payoffGoalStates.mortgage);
    expect(screen.getByTestId("payoff-goal-note")).toHaveTextContent(
      "Lenders often limit how much you can overpay each year, and some charge for paying off early.",
    );
  });

  it("sets a month as the first of that month, with one key for the add", async () => {
    const writes = fakeWrites();
    const makeKey = jest.fn(() => "key-1");
    await draw({ ...payoffGoalStates.noMonth, writes, makeKey });
    await userEvent.setup().press(screen.getByRole("button", { name: "Set a month" }));
    await choose("payoff-goal-form-month", "3");
    await choose("payoff-goal-form-year", "2028");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    expect(writes.add).toHaveBeenCalledWith(
      "card",
      { label: null, targetAmount: null, targetDate: "2028-03-01" },
      "key-1",
    );
    expect(screen.getByTestId("payoff-goal-toast")).toHaveTextContent("Month saved.");
    expect(screen.queryByTestId("payoff-goal-form")).toBeNull();
  });

  it("asks for both a month and a year before saving", async () => {
    const writes = fakeWrites();
    await draw({ ...payoffGoalStates.noMonth, writes });
    await userEvent.setup().press(screen.getByRole("button", { name: "Set a month" }));
    await choose("payoff-goal-form-month", "3");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    expect(screen.getByText("Choose a month and a year.")).toBeOnTheScreen();
    expect(writes.add).not.toHaveBeenCalled();
  });

  it("refuses this month and takes next month (today is December 2026)", async () => {
    const writes = fakeWrites();
    await draw({ ...payoffGoalStates.noMonth, writes });
    await userEvent.setup().press(screen.getByRole("button", { name: "Set a month" }));
    await choose("payoff-goal-form-month", "12");
    await choose("payoff-goal-form-year", "2026");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    expect(screen.getByText("Choose a month after this one.")).toBeOnTheScreen();
    expect(writes.add).not.toHaveBeenCalled();
    // January 2027 is the first later month: 2027 * 12 + 1 > 2026 * 12 + 12.
    await choose("payoff-goal-form-month", "1");
    await choose("payoff-goal-form-year", "2027");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    expect(writes.add.mock.calls[0]?.[1].targetDate).toBe("2027-01-01");
  });

  it("changing starts on the saved month and keeps the goal's label", async () => {
    const writes = fakeWrites();
    const goal = { ...payoffGoalStates.withMonth.goal, label: "Card" };
    await draw({ ...payoffGoalStates.withMonth, goal, writes });
    await userEvent.setup().press(screen.getByRole("button", { name: "Change month" }));
    expect(screen.getByTestId("payoff-goal-form-month")).toHaveTextContent("June");
    expect(screen.getByTestId("payoff-goal-form-year")).toHaveTextContent("2027");
    await choose("payoff-goal-form-month", "9");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    expect(writes.update).toHaveBeenCalledWith("p1", {
      label: "Card",
      targetAmount: null,
      targetDate: "2027-09-01",
    });
    expect(screen.getByTestId("payoff-goal-toast")).toHaveTextContent("Month changed.");
  });

  it("a month already set on another device says so in its own words", async () => {
    const writes = fakeWrites({ status: "exists" });
    await draw({ ...payoffGoalStates.noMonth, writes });
    await userEvent.setup().press(screen.getByRole("button", { name: "Set a month" }));
    await choose("payoff-goal-form-month", "3");
    await choose("payoff-goal-form-year", "2028");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    expect(screen.getByTestId("payoff-goal-save-error")).toHaveTextContent(
      "A month is already set for this. It now shows here.",
    );
    // The form closes, so the month read again shows and Save cannot write over it.
    expect(screen.queryByTestId("payoff-goal-form")).toBeNull();
  });

  it("a change answered with a conflict closes the form on the latest month", async () => {
    const writes = fakeWrites({ status: "conflict" });
    await draw({ ...payoffGoalStates.withMonth, writes });
    await userEvent.setup().press(screen.getByRole("button", { name: "Change month" }));
    await choose("payoff-goal-form-month", "9");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    expect(screen.getByTestId("payoff-goal-save-error")).toHaveTextContent(
      "This month was changed somewhere else. It now shows the latest.",
    );
    expect(screen.queryByTestId("payoff-goal-form")).toBeNull();
    expect(screen.getByTestId("payoff-goal-title")).toHaveTextContent("Paid off by June 2027");
  });

  it("a different month after a failed add gets a new key", async () => {
    const writes = fakeWrites({ status: "failed", kind: "server" });
    const makeKey = jest.fn().mockReturnValueOnce("key-1").mockReturnValueOnce("key-2");
    await draw({ ...payoffGoalStates.noMonth, writes, makeKey });
    await userEvent.setup().press(screen.getByRole("button", { name: "Set a month" }));
    await choose("payoff-goal-form-month", "3");
    await choose("payoff-goal-form-year", "2028");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    await choose("payoff-goal-form-month", "4");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    expect(writes.add.mock.calls.map((call) => call[2])).toEqual(["key-1", "key-2"]);
  });

  it("a retry of the same failed add keeps its key", async () => {
    const writes = fakeWrites({ status: "failed", kind: "server" });
    const makeKey = jest.fn().mockReturnValueOnce("key-1").mockReturnValueOnce("key-2");
    await draw({ ...payoffGoalStates.noMonth, writes, makeKey });
    await userEvent.setup().press(screen.getByRole("button", { name: "Set a month" }));
    await choose("payoff-goal-form-month", "3");
    await choose("payoff-goal-form-year", "2028");
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    await userEvent.setup().press(screen.getByRole("button", { name: "Save month" }));
    expect(writes.add.mock.calls.map((call) => call[2])).toEqual(["key-1", "key-1"]);
  });

  it("remove asks first; Cancel sends nothing, Remove removes it", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const writes = fakeWrites();
    await draw({ ...payoffGoalStates.withMonth, writes });
    await userEvent.setup().press(screen.getByRole("button", { name: "Remove" }));
    expect(alert.mock.calls.at(-1)?.[0]).toBe("Remove the paid-off-by month?");
    await confirmAlert(alert, "Cancel");
    expect(writes.remove).not.toHaveBeenCalled();
    await userEvent.setup().press(screen.getByRole("button", { name: "Remove" }));
    await confirmAlert(alert, "Remove");
    expect(writes.remove).toHaveBeenCalledWith("p1");
    expect(screen.getByTestId("payoff-goal-toast")).toHaveTextContent("Month removed.");
  });

  it("a failed read says so with Try again, never Set a month", async () => {
    const onRetry = jest.fn();
    await draw({ ...payoffGoalStates.error, onRetry });
    expect(screen.getByTestId("payoff-goal-error")).toHaveTextContent(
      "We could not load your paid-off-by month.",
    );
    expect(screen.queryByRole("button", { name: "Set a month" })).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("offline: a line and nothing that writes", async () => {
    await draw(payoffGoalStates.offline);
    expect(screen.getByTestId("payoff-goal-offline")).toHaveTextContent(
      "Your paid-off-by month shows when you are back online.",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("offline with a month read: the figures stay, no Change month or Remove", async () => {
    await draw({ ...payoffGoalStates.withMonth, offline: true });
    expect(screen.getByTestId("payoff-goal-title")).toHaveTextContent("Paid off by June 2027");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
