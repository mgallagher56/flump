import { NO_BUDGET_PICKS } from "@flump/finance-engine/budget";
import type { BudgetPicks } from "@flump/finance-engine/budget";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo, TextInput } from "react-native";
import { ScrollFieldIntoView } from "../../device/keyboardInset";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetPickList } from "./BudgetPickList";
import type { BudgetPickListProps } from "./BudgetPickList";
import { budgetPickListStates as states } from "./BudgetPickList.states";

type Over = Partial<BudgetPickListProps>;
function Harness({ over, onTicked }: { over: Over; onTicked: (ticked: Array<string>) => void }) {
  const [picks, setPicks] = useState<BudgetPicks>(NO_BUDGET_PICKS);
  return (
    <BudgetPickList
      {...states.nothingTicked}
      {...over}
      picks={picks}
      onPicksChange={(next) => {
        setPicks(next);
        onTicked([...next.ticked]);
      }}
    />
  );
}
const draw = async (over: Over = {}) => {
  let latest: Array<string> = [];
  await render(
    <ThemeProvider scheme="light">
      <Harness
        over={over}
        onTicked={(ticked) => {
          latest = ticked;
        }}
      />
    </ThemeProvider>,
  );
  return () => latest;
};
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole("button", { name }));
const typeOwn = async (name: string) => {
  await press("Add something else");
  await fireEvent.changeText(screen.getByTestId("budget-picks-own-name"), name);
  await press("Add to the list");
};

describe("BudgetPickList", () => {
  it("opens only the first section, and a closed one still names its costs", async () => {
    await draw();
    expect(screen.getByRole("button", { name: /^Home/ })).toBeExpanded();
    expect(screen.getByRole("button", { name: /^Bills/ })).toBeCollapsed();
    expect(screen.getByRole("button", { name: /^Pets/ }).props.accessibilityHint).toBe(
      "Pet food, pet insurance, vet bills",
    );
    expect(screen.queryByRole("button", { name: "Select all in Bills" })).toBeNull();
  });

  it("Select all ticks one section, then turns into Clear all", async () => {
    const ticked = await draw();
    await press("Select all in Home");
    expect(ticked()).toEqual(["Rent or mortgage", "Home insurance"]);
    await press("Clear all in Home");
    expect(ticked()).toEqual([]);
  });

  it("says what Select all and Clear all did", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    await draw();
    await press("Select all in Home");
    await press("Clear all in Home");
    expect(announce.mock.calls).toEqual([["2 ticked in Home"], ["Nothing ticked in Home"]]);
    announce.mockRestore();
  });

  it("a section's button says how many are ticked, and the count beside it is not read again", async () => {
    await draw();
    await press("Select all in Home");
    expect(screen.getByRole("button", { name: "Home, 2 ticked" })).toBeExpanded();
    expect(screen.queryByText("2 ticked")).toBeNull();
    expect(screen.getByText("2 ticked", { includeHiddenElements: true })).toBeTruthy();
  });

  it("the field opens with the cursor in it, and brings its button above the keyboard", async () => {
    const show = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <ScrollFieldIntoView.Provider value={show}>
          <Harness over={{}} onTicked={() => undefined} />
        </ScrollFieldIntoView.Provider>
      </ThemeProvider>,
    );
    const focus = jest.spyOn(TextInput.prototype, "focus");
    await press("Add something else");
    expect(focus).toHaveBeenCalledTimes(1);
    const field = screen.getByTestId("budget-picks-own-name");
    await fireEvent(field, "focus");
    const [frame, options] = show.mock.calls.at(-1) ?? [];
    expect(frame?.props?.testID).toBe("budget-picks-own-form");
    expect(options).toEqual({ keepEnd: true });
    const form = within(screen.getByTestId("budget-picks-own-form"));
    expect(form.getByRole("button", { name: "Add to the list" })).toBeOnTheScreen();
  });

  it("a closed section says how many are ticked in it", async () => {
    await draw();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Home insurance" }));
    await press(/^Home/);
    expect(
      screen.getByTestId("budget-picks-home-summary", { includeHiddenElements: true }),
    ).toHaveTextContent("Rent or mortgage, home insurance");
    expect(screen.getByRole("button", { name: "Home, 1 ticked" })).toBeCollapsed();
  });

  it("adds a typed cost, already ticked, and says so", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const ticked = await draw();
    await typeOwn("  Allotment ");
    expect(ticked()).toEqual(["Allotment"]);
    expect(screen.getByRole("checkbox", { name: "Allotment" })).toBeChecked();
    expect(announce).toHaveBeenCalledWith("Allotment is ticked.");
    announce.mockRestore();
  });

  it("ticks the listed cost, in its opened section, when the typed one is the same", async () => {
    const ticked = await draw();
    await typeOwn("vet");
    expect(ticked()).toEqual(["Vet bills"]);
    expect(screen.getByRole("checkbox", { name: "Vet bills" })).toBeChecked();
  });

  it("says so, and ticks nothing, when the typed cost is already in the budget", async () => {
    const ticked = await draw({ entries: [{ name: "Allotment", category: "expenses" }] });
    await typeOwn("allotment");
    expect(ticked()).toEqual([]);
    expect(screen.getByText("allotment is already in your budget.")).toBeOnTheScreen();
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<BudgetPickList {...props} />);
  });
});
