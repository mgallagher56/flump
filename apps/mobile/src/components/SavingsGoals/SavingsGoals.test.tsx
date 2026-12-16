import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { Alert } from "react-native";
import type { AccountGoalWrites, GoalWriteResult } from "../../data/accountGoals";
import { gridLines } from "../../testing/pageGrid";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { NARROW_PAGE_LAYOUT, pageLayoutFor, PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SavingsGoals } from "./SavingsGoals";
import type { SavingsGoalsProps } from "./SavingsGoals";
import { savingsGoalsStates } from "./SavingsGoals.states";

const draw = (props: SavingsGoalsProps) =>
  render(
    <ThemeProvider scheme="light">
      <SavingsGoals {...props} />
    </ThemeProvider>,
  );

const saved: GoalWriteResult = { status: "saved" };

function fakeWrites(result: GoalWriteResult = saved) {
  const writes = {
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
  return writes;
}

const keyMaker = () => {
  let n = 0;
  return jest.fn(() => `key-${++n}`);
};

/** Presses a button of the platform alert the last Alert.alert call opened. */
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

const goalsAt = (width: number | null) => (
  <ThemeProvider scheme="light">
    <PageLayoutContext.Provider
      value={width === null ? NARROW_PAGE_LAYOUT : pageLayoutFor("wide", width, 40)}
    >
      <SavingsGoals {...savingsGoalsStates.three} />
    </PageLayoutContext.Provider>
  </ThemeProvider>
);
/** The goal ids in each row, top to bottom. */
const goalRows = () =>
  gridLines("savings-goals-grid").map((line) =>
    line.flatMap((cell) =>
      within(cell)
        .queryAllByTestId(/^savings-goals-goal-g\d$/)
        .map((card) => String(card.props.testID)),
    ),
  );

describe("SavingsGoals", () => {
  beforeEach(() => jest.useRealTimers());

  it("shows web's heading, each goal and the line for all spent", async () => {
    await draw(savingsGoalsStates.two);
    expect(screen.getByRole("header", { name: "Your goals" })).toBeOnTheScreen();
    expect(
      screen.getByText("Estimates from each account's balance, monthly saving and interest rate."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("savings-goals-goal-g1-title")).toHaveTextContent("Holiday");
    expect(screen.getByTestId("savings-goals-goal-g2-title")).toHaveTextContent("Goal");
    expect(screen.getByTestId("savings-goals-summary")).toHaveTextContent(
      "With every goal spent today, your savings would be £5,100.",
    );
  });

  it("with one goal the line for all spent is not shown", async () => {
    await draw(savingsGoalsStates.onAccount);
    expect(screen.queryByTestId("savings-goals-summary")).toBeNull();
  });

  it("with none, says how to start and offers Add a goal", async () => {
    await draw(savingsGoalsStates.empty);
    expect(screen.getByText("Add a goal to see how long it could take.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Add a goal" })).toBeOnTheScreen();
  });

  it("a failed read says so with Try again, never no goals or Add", async () => {
    const onRetry = jest.fn();
    await draw({ ...savingsGoalsStates.error, onRetry });
    expect(screen.getByTestId("savings-goals-error")).toHaveTextContent(
      "We could not load your goals.",
    );
    expect(screen.queryByRole("button", { name: "Add a goal" })).toBeNull();
    expect(screen.queryByText("Add a goal to see how long it could take.")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("offline with none read says they show when back online, and offers no add", async () => {
    await draw(savingsGoalsStates.offline);
    expect(screen.getByText("Your goals show when you are back online.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Add a goal" })).toBeNull();
  });

  it("offline with goals read shows them read-only", async () => {
    await draw({ ...savingsGoalsStates.two, offline: true });
    expect(screen.getByTestId("savings-goals-goal-g1-title")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Change Holiday" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add a goal" })).toBeNull();
  });

  it("no account to add on hides Add a goal", async () => {
    await draw({ ...savingsGoalsStates.empty, accounts: [] });
    expect(screen.queryByRole("button", { name: "Add a goal" })).toBeNull();
  });

  it("opens the goal's account from its card", async () => {
    const onOpenAccount = jest.fn();
    await draw({ ...savingsGoalsStates.two, onOpenAccount });
    await userEvent.setup().press(screen.getByRole("link", { name: "Open Cash ISA" }));
    expect(onOpenAccount).toHaveBeenCalledWith("isa");
  });

  it("adds a goal on the chosen account with the sheet's key, then says it is saved", async () => {
    const writes = fakeWrites();
    const makeKey = keyMaker();
    await draw({ ...savingsGoalsStates.onAccount, writes, makeKey });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Add a goal" }));
    expect(await screen.findByTestId("savings-goals-sheet")).toBeOnTheScreen();
    await user.type(screen.getByTestId("goal-form-label"), "Car");
    await user.type(screen.getByTestId("goal-form-amount"), "8000");
    await user.press(screen.getByTestId("goal-form-save"));
    expect(writes.add).toHaveBeenCalledWith(
      "easy",
      { label: "Car", targetAmount: 8000, targetDate: null },
      "key-1",
    );
    expect(screen.queryByTestId("savings-goals-sheet")).toBeNull();
    expect(screen.getByTestId("savings-goals-toast")).toHaveTextContent("Goal saved.");
  });

  it("a failed add keeps the sheet open with web's words, and the same add retried keeps its key", async () => {
    const writes = fakeWrites({ status: "failed", kind: "unavailable" });
    const makeKey = keyMaker();
    await draw({ ...savingsGoalsStates.onAccount, writes, makeKey });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Add a goal" }));
    await user.type(screen.getByTestId("goal-form-label"), "Car");
    await user.press(screen.getByTestId("goal-form-save"));
    expect(screen.getByTestId("goal-form-error")).toHaveTextContent(
      "We could not reach Flump. Check your connection and try again.",
    );
    await user.press(screen.getByTestId("goal-form-save"));
    expect(writes.add.mock.calls.map((c) => c[2])).toEqual(["key-1", "key-1"]);
    // A changed goal is a new add with a new key.
    await user.type(screen.getByTestId("goal-form-label"), "s");
    await user.press(screen.getByTestId("goal-form-save"));
    expect(writes.add.mock.calls.at(-1)?.[2]).toBe("key-2");
  });

  it("says when the most goals are held", async () => {
    await draw({ ...savingsGoalsStates.onAccount, writes: fakeWrites({ status: "limit" }) });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Add a goal" }));
    await user.type(screen.getByTestId("goal-form-label"), "Car");
    await user.press(screen.getByTestId("goal-form-save"));
    expect(screen.getByTestId("goal-form-error")).toHaveTextContent(
      "An account can hold up to 20 goals, and you can have up to 100.",
    );
  });

  it("changes a goal from its saved values, and a 412 says it changed elsewhere", async () => {
    const writes = fakeWrites({ status: "conflict" });
    await draw({ ...savingsGoalsStates.two, writes });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Change Holiday" }));
    expect(screen.getByTestId("goal-form-label").props.value).toBe("Holiday");
    await user.press(screen.getByRole("button", { name: "Save changes" }));
    expect(writes.update).toHaveBeenCalledWith("g1", {
      label: "Holiday",
      targetAmount: 3000,
      targetDate: "2027-08-01",
    });
    expect(screen.getByTestId("goal-form-error")).toHaveTextContent(
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    );
  });

  it("a saved change closes the sheet and says so", async () => {
    await draw({ ...savingsGoalsStates.two, writes: fakeWrites() });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Change Holiday" }));
    await user.press(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.queryByTestId("savings-goals-sheet")).toBeNull();
    expect(screen.getByTestId("savings-goals-toast")).toHaveTextContent("Goal changed.");
  });

  it("a change to a goal removed elsewhere closes the sheet and says so", async () => {
    await draw({ ...savingsGoalsStates.two, writes: fakeWrites({ status: "gone" }) });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Change Holiday" }));
    await user.press(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.queryByTestId("savings-goals-sheet")).toBeNull();
    expect(screen.getByTestId("savings-goals-toast")).toHaveTextContent(
      "This goal was removed somewhere else.",
    );
  });

  it("old goals on another type: no heading or add, web's button words", async () => {
    await draw(savingsGoalsStates.legacy);
    expect(screen.queryByRole("header")).toBeNull();
    expect(screen.queryByRole("button", { name: "Add a goal" })).toBeNull();
    expect(screen.getByRole("button", { name: "Change Holiday" })).toHaveTextContent("Change goal");
    expect(screen.getByRole("button", { name: "Remove Holiday" })).toHaveTextContent("Remove goal");
  });

  it("old goals with none left show nothing", async () => {
    await draw({ ...savingsGoalsStates.legacy, items: [], records: [] });
    expect(screen.queryByTestId("savings-goals")).toBeNull();
  });

  it("removing the last old goal still says it was removed", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const writes = fakeWrites();
    const view = await draw({ ...savingsGoalsStates.legacy, writes });
    await userEvent.setup().press(screen.getByRole("button", { name: "Remove Holiday" }));
    await confirmAlert(alert, "Remove goal");
    expect(writes.remove).toHaveBeenCalledWith("g1");
    // The screen's list no longer holds it.
    await view.rerender(
      <ThemeProvider scheme="light">
        <SavingsGoals {...savingsGoalsStates.legacy} writes={writes} items={[]} records={[]} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("savings-goals-toast")).toHaveTextContent("Goal removed.");
  });

  it("remove asks first; Cancel sends nothing and the remove button removes it", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const writes = fakeWrites();
    await draw({ ...savingsGoalsStates.two, writes });
    await userEvent.setup().press(screen.getByRole("button", { name: "Remove Holiday" }));
    expect(alert.mock.calls.at(-1)?.[0]).toBe("Remove Holiday?");
    await confirmAlert(alert, "Cancel");
    expect(writes.remove).not.toHaveBeenCalled();
    await userEvent.setup().press(screen.getByRole("button", { name: "Remove Holiday" }));
    await confirmAlert(alert, "Remove goal");
    expect(writes.remove).toHaveBeenCalledWith("g1");
    expect(screen.getByTestId("savings-goals-toast")).toHaveTextContent("Goal removed.");
  });

  it("a failed remove from the list says so under the goals", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await draw({
      ...savingsGoalsStates.two,
      writes: fakeWrites({ status: "failed", kind: "server" }),
    });
    await userEvent.setup().press(screen.getByRole("button", { name: "Remove Holiday" }));
    await confirmAlert(alert, "Remove goal");
    expect(screen.getByTestId("savings-goals-list-error")).toHaveTextContent(
      "That did not work because of a problem on our side. Try again in a moment.",
    );
  });

  it.each(Object.entries(savingsGoalsStates))(
    "%s holds at double text size",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<SavingsGoals {...props} />);
    },
  );

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("on a phone and under 840: one column 12 apart, as before", async () => {
      await render(goalsAt(null));
      expect(goalRows()).toEqual([]);
      expect(viewStyle(screen.getByTestId("savings-goals-grid").props.style).gap).toBe(12);
      await screen.rerender(goalsAt(839));
      expect(goalRows()).toEqual([]);
    });

    it("from 840 two across, 12 apart, the third keeping a cell's width; still two from 1024", async () => {
      for (const width of [840, 1024]) {
        await render(goalsAt(width));
        expect(goalRows()).toEqual([
          ["savings-goals-goal-g1", "savings-goals-goal-g2"],
          ["savings-goals-goal-g3"],
        ]);
        expect(screen.getAllByTestId("savings-goals-grid-empty")).toHaveLength(1);
        expect(viewStyle(screen.getByTestId("savings-goals-grid").props.style).gap).toBe(12);
        // Each card grows to its row's height.
        expect(viewStyle(screen.getByTestId("savings-goals-goal-g1").props.style).flexGrow).toBe(1);
        await screen.unmount();
      }
    });
  });
});
