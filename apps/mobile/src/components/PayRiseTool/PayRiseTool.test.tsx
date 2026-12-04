import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { PayRiseTool } from "./PayRiseTool";
import type { PayRiseToolProps } from "./PayRiseTool";
import { payRiseToolStates } from "./PayRiseTool.states";

const draw = (props: PayRiseToolProps) =>
  render(
    <ThemeProvider scheme="light">
      <PayRiseTool {...props} />
    </ThemeProvider>,
  );

describe("PayRiseTool", () => {
  it("shows the typed rise and the engine's change with its sign, read as one item", async () => {
    await draw(payRiseToolStates.starting);
    expect(screen.getByLabelText("Pay rise a year, before tax")).toHaveDisplayValue("5,000");
    expect(screen.getByTestId("pay-rise-figure")).toHaveTextContent("+£283");
    expect(
      screen.getByLabelText("Change in take-home pay, plus £283 a month").props.accessible,
    ).toBe(true);
  });

  it("blank is no rise: +£0 a month, never a missing figure", async () => {
    await draw(payRiseToolStates.blank);
    expect(screen.getByLabelText("Pay rise a year, before tax")).toHaveDisplayValue("");
    expect(screen.getByTestId("pay-rise-figure")).toHaveTextContent("+£0");
  });

  it("passes each typed figure up, and only that", async () => {
    const onSalaryIncreaseChange = jest.fn();
    await draw({ ...payRiseToolStates.blank, onSalaryIncreaseChange });
    await userEvent.setup().type(screen.getByLabelText("Pay rise a year, before tax"), "12");
    expect(onSalaryIncreaseChange).toHaveBeenLastCalledWith(12);
  });

  it.each(Object.entries(payRiseToolStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<PayRiseTool {...props} />);
  });
});
