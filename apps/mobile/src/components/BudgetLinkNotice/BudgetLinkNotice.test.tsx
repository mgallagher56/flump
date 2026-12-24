import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetLinkNotice } from "./BudgetLinkNotice";
import type { BudgetLinkNoticeProps } from "./BudgetLinkNotice";
import { budgetLinkNoticeStates } from "./BudgetLinkNotice.states";

const draw = (props: BudgetLinkNoticeProps) =>
  render(
    <ThemeProvider scheme="light">
      <BudgetLinkNotice {...props} />
    </ThemeProvider>,
  );

describe("BudgetLinkNotice", () => {
  it("shows nothing when every saved figure is in the budget", async () => {
    await draw(budgetLinkNoticeStates.none);
    expect(screen.queryByTestId("budget-link-notice")).toBeNull();
  });

  it("offers each saved figure and adds the one pressed", async () => {
    const onAdd = jest.fn(async () => undefined);
    await draw({ ...budgetLinkNoticeStates.both, onAdd });
    await userEvent.setup().press(screen.getByTestId("budget-link-notice-add-housing"));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ link: "housing" }));
  });

  it("offers to replace an entry only where one can be replaced", async () => {
    const onChooseEntry = jest.fn();
    const shown = await draw({ ...budgetLinkNoticeStates.takeHome, onChooseEntry });
    await userEvent.setup().press(screen.getByTestId("budget-link-notice-choose"));
    expect(onChooseEntry).toHaveBeenCalledTimes(1);
    await shown.unmount();
    await draw(budgetLinkNoticeStates.nothingToReplace);
    expect(screen.queryByTestId("budget-link-notice-choose")).toBeNull();
  });

  const { none: _none, ...shown } = budgetLinkNoticeStates;
  it.each(Object.entries(shown))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<BudgetLinkNotice {...props} />);
  });
});
