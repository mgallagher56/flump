import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanLineChoices } from "./PlanLineChoices";
import type { PlanLineChoicesProps } from "./PlanLineChoices";
import { planLineChoicesStates } from "./PlanLineChoices.states";

const { nonePicked, onePicked, wrong } = planLineChoicesStates;
const [PAY, LODGER] = nonePicked.offered;

async function show(props: PlanLineChoicesProps) {
  const onPick = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <PlanLineChoices {...props} onPick={onPick} />
    </ThemeProvider>,
  );
  return { onPick, user: userEvent.setup() };
}

describe("PlanLineChoices", () => {
  it("ticks nothing for the person and says when a line is needed", async () => {
    await show(wrong);
    expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(2);
    expect(screen.getByText(PLAN_FORM_PROBLEM.line)).toBeOnTheScreen();
  });

  it("hands back the lines ticked, in the budget's order", async () => {
    const { onPick, user } = await show(onePicked);
    await user.press(screen.getByRole("checkbox", { name: "Take-home pay" }));
    expect(onPick).toHaveBeenLastCalledWith([PAY, LODGER]);
    await user.press(screen.getByRole("checkbox", { name: "Lodger" }));
    expect(onPick).toHaveBeenLastCalledWith([]);
  });

  it.each(Object.entries(planLineChoicesStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanLineChoices {...props} />);
  });
});
