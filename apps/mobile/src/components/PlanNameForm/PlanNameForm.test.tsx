import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChange";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanNameForm } from "./PlanNameForm";
import type { PlanNameFormProps } from "./PlanNameForm";
import { planNameFormStates } from "./PlanNameForm.states";

const show = async (props: PlanNameFormProps) => {
  await render(
    <ThemeProvider scheme="light">
      <PlanNameForm {...props} />
    </ThemeProvider>,
  );
  return userEvent.setup();
};

describe("PlanNameForm", () => {
  it("asks for a name before it saves, then sends it without the spaces round it", async () => {
    const onSave = jest.fn();
    const user = await show({ ...planNameFormStates.empty, onSave });
    await user.press(screen.getByRole("button", { name: "Save plan" }));
    expect(screen.getByText(PLAN_FORM_PROBLEM.name)).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/^Plan name/), " New sofa ");
    await user.press(screen.getByRole("button", { name: "Save plan" }));
    expect(onSave).toHaveBeenCalledWith("New sofa");
  });

  it("keeps the name typed while the limit shows by the Save button", async () => {
    await show(planNameFormStates.atLimit);
    expect(screen.getByTestId("plan-name-form-name").props.value).toBe("New sofa");
    expect(
      screen.getByText("You have 1 saved plan and Flump Plus can keep more."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Save plan" })).toBeEnabled();
  });

  it("cannot save while offline, and says why", async () => {
    await show(planNameFormStates.offline);
    expect(screen.getByRole("button", { name: "Save plan" })).toBeDisabled();
    expect(screen.getByTestId("plan-name-form-offline")).toBeOnTheScreen();
  });

  it.each(Object.entries(planNameFormStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanNameForm {...props} />);
  });
});
