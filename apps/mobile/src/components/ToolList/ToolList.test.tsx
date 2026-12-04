import { render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { ToolList } from "./ToolList";
import type { ToolListProps } from "./ToolList";
import { toolListStates } from "./ToolList.states";

const draw = (props: ToolListProps) =>
  render(
    <ThemeProvider scheme="light">
      <ToolList {...props} />
    </ThemeProvider>,
  );

describe("ToolList", () => {
  it("lists every tool as one link, in the order given, named by its title and line", async () => {
    await draw(toolListStates.all);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => stringProp(l, "accessibilityLabel")?.split(". ")[0])).toEqual([
      "Debt payoff methods compared",
      "When a 0% balance transfer ends",
      "Overdraft interest cost calculator",
      "Mortgage overpayment or Stocks and Shares ISA",
      "Student loan repayment calculator",
      "What you keep from a pay rise",
      "Section 24 landlord tax calculator",
      "Pension contributions and income above £100,000",
    ]);
  });

  it("each row is at least 48 points and opens its slug", async () => {
    const onOpen = jest.fn();
    await draw({ ...toolListStates.one, onOpen });
    const row = screen.getByRole("link", {
      name: "Overdraft interest cost calculator. Estimate a year's interest on an arranged overdraft from the balance and rate you enter.",
    });
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
    await userEvent.setup().press(row);
    expect(onOpen).toHaveBeenCalledWith("overdraft-cost-and-payoff-calculator");
  });

  it("each tile is hidden from screen readers: the words name the row", async () => {
    await draw(toolListStates.one);
    expect(
      screen.getByTestId("tool-list-overdraft-cost-and-payoff-calculator-tile", {
        includeHiddenElements: true,
      }).props.accessibilityElementsHidden,
    ).toBe(true);
  });

  it.each(Object.entries(toolListStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ToolList {...props} />);
  });
});
