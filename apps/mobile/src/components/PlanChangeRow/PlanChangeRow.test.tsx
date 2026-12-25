import { PLAN_USE } from "@flump/copy/planAChange";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanChangeRow } from "./PlanChangeRow";
import type { PlanChangeRowProps } from "./PlanChangeRow";
import { planChangeRowStates } from "./PlanChangeRow.states";

const show = (props: PlanChangeRowProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <PlanChangeRow {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

describe("PlanChangeRow", () => {
  const RENT = "Rent: £1,050 a month from June 2027";

  it("names the change on each of its buttons", async () => {
    const pressed = { onUse: jest.fn(), onEdit: jest.fn(), onRemove: jest.fn() };
    await show({ ...planChangeRowStates.usable, ...pressed });
    const user = userEvent.setup();
    expect(screen.getByText(RENT)).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: `Use in my budget: ${RENT}` }));
    await user.press(screen.getByRole("button", { name: `Edit ${RENT}` }));
    await user.press(screen.getByRole("button", { name: `Remove ${RENT}` }));
    expect(pressed.onUse).toHaveBeenCalledTimes(1);
    expect(pressed.onEdit).toHaveBeenCalledTimes(1);
    expect(pressed.onRemove).toHaveBeenCalledTimes(1);
  });

  it("says where a linked figure is changed, with a link and no button to use it", async () => {
    const onPress = jest.fn();
    await show({
      ...planChangeRowStates.elsewhere,
      link: { label: PLAN_USE.goTo.take_home, onPress },
    });
    expect(screen.getByText(PLAN_USE.elsewhere.take_home)).toBeOnTheScreen();
    expect(screen.queryByText(PLAN_USE.use)).not.toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("link", { name: PLAN_USE.goTo.take_home }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("hides the amount and the percentage in the words and the labels", async () => {
    await show(planChangeRowStates.usable, true);
    expect(screen.getByText("Rent: £•••• a month from June 2027")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Edit Rent: Hidden a month from June 2027" }),
    ).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain("1,050");
    await show(planChangeRowStates.elsewhere, true);
    expect(JSON.stringify(screen.toJSON())).not.toContain("10%");
  });

  it.each(Object.entries(planChangeRowStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanChangeRow {...props} />);
  });
});
