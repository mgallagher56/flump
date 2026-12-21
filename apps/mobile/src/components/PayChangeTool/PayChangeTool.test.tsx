import { setDisplayCurrency } from "@flump/format";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { NARROW_PAGE_LAYOUT, pageLayoutFor, PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PayChangeTool } from "./PayChangeTool";
import type { PayChangeToolProps } from "./PayChangeTool";
import { payChangeToolStates } from "./PayChangeTool.states";

const LABEL = "Change in pay a year, before tax";

const draw = (props: PayChangeToolProps) =>
  render(
    <ThemeProvider scheme="light">
      <PayChangeTool {...props} />
    </ThemeProvider>,
  );

function StatefulPayChange() {
  const [change, setChange] = useState<number | null>(null);
  const { payChange } = payChangeToolStates.starting;
  return (
    <PayChangeTool
      change={change}
      min={-31_500}
      payChange={change === 5000 ? payChange : null}
      onChangeChange={setChange}
    />
  );
}

const payChangeAt = (width: number | null) => (
  <ThemeProvider scheme="light">
    <PageLayoutContext.Provider
      value={width === null ? NARROW_PAGE_LAYOUT : pageLayoutFor("wide", width, 40)}
    >
      <StatefulPayChange />
    </PageLayoutContext.Provider>
  </ThemeProvider>
);
const payChangeFlow = () => viewStyle(screen.getByTestId("pay-change").props.style).flexDirection;

describe("PayChangeTool", () => {
  it("shows the typed change and the engine's change with its sign, read as one item", async () => {
    await draw(payChangeToolStates.starting);
    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue("5,000");
    expect(screen.getByText("For less pay, use a minus, such as -£5,000.")).toBeOnTheScreen();
    expect(screen.getByTestId("pay-change-figure")).toHaveTextContent("+£283");
    expect(
      screen.getByLabelText("Change in take-home pay, plus £283 a month").props.accessible,
    ).toBe(true);
  });

  it("lists what changes each month, leaving out a part that does not change", async () => {
    await draw(payChangeToolStates.starting);
    const list = within(screen.getByTestId("pay-change-parts"));
    expect(list.getByText("What changes each month")).toBeOnTheScreen();
    const expected: ReadonlyArray<readonly [string, string]> = [
      ["Pay before tax", "+£416"],
      ["Income Tax", "+£79"],
      ["National Insurance", "+£33"],
      ["Pension", "+£21"],
      ["Take-home pay", "+£283"],
    ];
    for (const [label, figure] of expected) {
      expect(list.getByText(label)).toBeOnTheScreen();
      expect(list.getByText(figure)).toBeOnTheScreen();
    }
    expect(list.queryByText("Student loan")).toBeNull();
  });

  it("shows a fall with minus signs", async () => {
    await draw(payChangeToolStates.fall);
    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue("-5,000");
    expect(screen.getByTestId("pay-change-figure")).toHaveTextContent("-£284");
    expect(within(screen.getByTestId("pay-change-parts")).getByText("-£417")).toBeOnTheScreen();
  });

  it("blank is no change: £0 a month with no sign and no list, never a missing figure", async () => {
    await draw(payChangeToolStates.blank);
    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue("");
    expect(screen.getByTestId("pay-change-figure")).toHaveTextContent("£0");
    expect(screen.queryByTestId("pay-change-parts")).toBeNull();
  });

  it("passes each typed figure up, a minus included", async () => {
    const onChangeChange = jest.fn();
    await draw({ ...payChangeToolStates.blank, onChangeChange });
    await userEvent.setup().type(screen.getByLabelText(LABEL), "-12");
    expect(onChangeChange).toHaveBeenLastCalledWith(-12);
  });

  it("holds a typed figure inside the lowest change and £50,000 once focus leaves", async () => {
    const onChangeChange = jest.fn();
    await draw({ ...payChangeToolStates.blank, onChangeChange });
    const input = screen.getByLabelText(LABEL);
    await fireEvent(input, "focus");
    await fireEvent.changeText(input, "500000");
    // Mid-typing the words stay as typed.
    expect(onChangeChange).toHaveBeenLastCalledWith(500_000);
    expect(input).toHaveDisplayValue("500000");
    await fireEvent(input, "blur");
    expect(onChangeChange).toHaveBeenLastCalledWith(50_000);
    expect(input).toHaveDisplayValue("50,000");
    await fireEvent(input, "focus");
    await fireEvent.changeText(input, "-31501");
    await fireEvent(input, "blur");
    expect(onChangeChange).toHaveBeenLastCalledWith(-31_500);
    expect(input).toHaveDisplayValue("-31,500");
    // The edge: the lowest change itself stays as typed.
    await fireEvent(input, "focus");
    await fireEvent.changeText(input, "-31500");
    await fireEvent(input, "blur");
    expect(onChangeChange).toHaveBeenLastCalledWith(-31_500);
  });

  it("a minus typed alone is a fall on its way, not an error", async () => {
    const onChangeChange = jest.fn();
    await draw({ ...payChangeToolStates.blank, onChangeChange });
    await fireEvent.changeText(screen.getByLabelText(LABEL), "-");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(onChangeChange).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText(LABEL), "-a");
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
  });

  it("a lone minus beside the euro sign is a start, not an unreadable amount", async () => {
    setDisplayCurrency("EUR");
    try {
      await draw(payChangeToolStates.blank);
      for (const start of ["-€", "€-"]) {
        await fireEvent.changeText(screen.getByLabelText(LABEL), start);
        expect(screen.queryByText(/^Enter an amount in/)).toBeNull();
      }
      await fireEvent.changeText(screen.getByLabelText(LABEL), "€-a");
      expect(
        screen.getByText("Enter an amount in euros, such as 250 or 250.50."),
      ).toBeOnTheScreen();
    } finally {
      setDisplayCurrency(null);
    }
  });

  it("unreadable words keep the last readable figure and show the field error; blank stays blank", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatefulPayChange />
      </ThemeProvider>,
    );
    const input = screen.getByLabelText(LABEL);
    await fireEvent.changeText(input, "5000");
    expect(screen.getByTestId("pay-change-figure")).toHaveTextContent("+£283");
    await fireEvent.changeText(input, "abc");
    expect(screen.getByTestId("pay-change-figure")).toHaveTextContent("+£283");
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await fireEvent.changeText(input, "");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(input).toHaveDisplayValue("");
  });

  it.each(Object.entries(payChangeToolStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<PayChangeTool {...props} />);
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("puts the input beside the outcome from 840, stacked 16 apart under it and on a phone", async () => {
      await render(payChangeAt(null));
      expect(payChangeFlow()).toBeUndefined();
      expect(viewStyle(screen.getByTestId("pay-change").props.style).gap).toBe(16);
      await screen.rerender(payChangeAt(839));
      expect(payChangeFlow()).toBeUndefined();
      await screen.rerender(payChangeAt(840));
      expect(payChangeFlow()).toBe("row");
      expect(
        within(screen.getByTestId("pay-change-controls")).getByLabelText(LABEL),
      ).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("pay-change-results")).getByTestId("pay-change-outcome"),
      ).toBeOnTheScreen();
    });

    it("keeps the typed change in the same field as the page turns across 840", async () => {
      await render(payChangeAt(839));
      const field = screen.getByLabelText(LABEL);
      await fireEvent.changeText(field, "5000");
      await screen.rerender(payChangeAt(840));
      expect(screen.getByLabelText(LABEL)).toBe(field);
      expect(field).toHaveDisplayValue("5000");
      expect(screen.getByTestId("pay-change-figure")).toHaveTextContent("+£283");
      await screen.rerender(payChangeAt(839));
      expect(screen.getByLabelText(LABEL)).toBe(field);
      expect(field).toHaveDisplayValue("5000");
    });
  });
});
