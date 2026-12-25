import { STAMP_DUTY } from "@flump/copy/mortgageEstimates";
import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanChoice } from "./PlanChoice";
import { planChoiceStates } from "./PlanChoice.states";

describe("PlanChoice", () => {
  it("picks nothing for the person, says what is wrong and hands back the answer", async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <PlanChoice {...planChoiceStates.wrong} onChange={onChange} />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("radio", { checked: true })).not.toBeOnTheScreen();
    expect(screen.getByText(STAMP_DUTY.firstTimeBuyerHint)).toBeOnTheScreen();
    expect(screen.getByText(PLAN_FORM_PROBLEM.firstTime)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("radio", { name: STAMP_DUTY.no }));
    expect(onChange).toHaveBeenCalledWith("no");
  });

  it.each(Object.entries(planChoiceStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanChoice {...props} />);
  });
});
