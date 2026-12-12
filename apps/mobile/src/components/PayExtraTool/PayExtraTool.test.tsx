import { compareAvalancheAndSnowball } from "@flump/finance-engine/debt";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { NARROW_PAGE_LAYOUT, pageLayoutFor, PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PayExtraTool } from "./PayExtraTool";
import type { PayExtraToolProps } from "./PayExtraTool";
import { OWNER_DEBTS, payExtraToolStates } from "./PayExtraTool.states";

const draw = (props: PayExtraToolProps) =>
  render(
    <ThemeProvider scheme="light">
      <PayExtraTool {...props} />
    </ThemeProvider>,
  );

function StatefulPayExtra() {
  const [extra, setExtra] = useState<number | null>(null);
  return (
    <PayExtraTool
      {...payExtraToolStates.atMinimum}
      comparison={compareAvalancheAndSnowball(OWNER_DEBTS, extra ?? 0)}
      extra={extra}
      onExtraChange={setExtra}
    />
  );
}

const payExtraAt = (width: number | null) => (
  <ThemeProvider scheme="light">
    <PageLayoutContext.Provider
      value={width === null ? NARROW_PAGE_LAYOUT : pageLayoutFor("wide", width, 40)}
    >
      <StatefulPayExtra />
    </PageLayoutContext.Provider>
  </ThemeProvider>
);
const payExtraFlow = () => viewStyle(screen.getByTestId("pay-extra").props.style).flexDirection;

describe("PayExtraTool", () => {
  it("at £0: the prompt in place of a change, and the interest at minimum payments", async () => {
    await draw(payExtraToolStates.atMinimum);
    expect(screen.getByText("At minimum payments")).toBeOnTheScreen();
    expect(screen.getByText("Type an amount to see what changes")).toBeOnTheScreen();
    // Observed from the engine for the same debts (debt-page.test.ts pins the sums): £822.
    expect(
      screen.getByText("Interest over the next 12 months, at minimum payments: £822"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("pay-extra-note")).toBeNull();
  });

  it("£100 extra: ten months sooner, the interest saved and the interest this year", async () => {
    await draw(payExtraToolStates.withExtra);
    expect(screen.getByText("With the extra payment")).toBeOnTheScreen();
    // Engine: minimum only clears in 37 months, with £100 extra in 27, so 10 months sooner.
    expect(screen.getByText("Debt-free 10 months sooner")).toBeOnTheScreen();
    expect(
      screen.getByText("Interest compared with minimum payments only: £658 less."),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Interest over the next 12 months, with the extra payment: £692"),
    ).toBeOnTheScreen();
  });

  it("the yearly table, behind Show data, with both columns once there is an extra", async () => {
    await draw(payExtraToolStates.withExtra);
    expect(screen.queryByTestId("pay-extra-table")).toBeNull();
    await userEvent.setup().press(screen.getByText("Show data"));
    expect(screen.getByText("Debt remaining every 12 months and at the end")).toBeOnTheScreen();
    // Month 0 is November 2026 at the whole £9,600; month 12, November 2027.
    expect(
      screen.getByLabelText(
        "Nov 2026, With the extra payment £9,600, Minimum payments only £9,600",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Nov 2027")).toBeOnTheScreen();
  });

  it("the summary sentence stands in for the chart", async () => {
    await draw(payExtraToolStates.withExtra);
    expect(screen.getByTestId("pay-extra-summary").props.children).toMatch(
      /^Illustration: paid off in 2 years 3 months, £[\d,]+ interest, paying the highest rate first\.$/,
    );
  });

  it("typing an amount calls back with the figure; nothing else is changed", async () => {
    const onExtraChange = jest.fn();
    await draw({ ...payExtraToolStates.atMinimum, onExtraChange });
    await userEvent.setup().type(screen.getByTestId("pay-extra-extra"), "150");
    expect(onExtraChange).toHaveBeenLastCalledWith(150);
  });

  it("Use the left over sets the extra to the pound, and hides once used", async () => {
    const onExtraChange = jest.fn();
    await draw({ ...payExtraToolStates.atMinimum, monthlySurplus: 312.6, onExtraChange });
    await userEvent.setup().press(screen.getByRole("button", { name: "Use the £313 left over" }));
    expect(onExtraChange).toHaveBeenCalledWith(313);
    await draw({
      ...payExtraToolStates.withExtra,
      comparison: compareAvalancheAndSnowball(OWNER_DEBTS, 313),
      extra: 313,
      monthlySurplus: 312.6,
    });
    expect(screen.queryByTestId("pay-extra-use-left-over")).toBeNull();
  });

  it("no left over: no button", async () => {
    await draw({ ...payExtraToolStates.atMinimum, monthlySurplus: -40 });
    expect(screen.queryByTestId("pay-extra-use-left-over")).toBeNull();
  });

  it("no budget: the link to set one up opens the Budget tab", async () => {
    const onSetUpBudget = jest.fn();
    await draw({ ...payExtraToolStates.noBudget, onSetUpBudget });
    await userEvent.setup().press(
      screen.getByRole("link", {
        name: "Set up your budget to see what you have left over each month",
      }),
    );
    expect(onSetUpBudget).toHaveBeenCalledTimes(1);
  });

  it("a rate missing leaves Interest this year out, as web", async () => {
    await draw(payExtraToolStates.interestUnknown);
    expect(screen.queryByTestId("pay-extra-interest-year")).toBeNull();
  });

  it("the order choice says what each order does, and calls back", async () => {
    const onOrderChange = jest.fn();
    await draw({ ...payExtraToolStates.atMinimum, onOrderChange });
    expect(screen.getByText("Both orders give the same result for your debts.")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("pay-extra-order-snowball"));
    expect(onOrderChange).toHaveBeenCalledWith("snowball");
  });

  it("unreadable words keep the last readable figure and show the field error; blank stays blank", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatefulPayExtra />
      </ThemeProvider>,
    );
    const input = screen.getByTestId("pay-extra-extra");
    await fireEvent.changeText(input, "100");
    expect(screen.getByText("Debt-free 10 months sooner")).toBeOnTheScreen();
    await fireEvent.changeText(input, "abc");
    expect(screen.getByText("Debt-free 10 months sooner")).toBeOnTheScreen();
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await fireEvent.changeText(input, "");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(input).toHaveDisplayValue("");
  });

  it.each(Object.entries(payExtraToolStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PayExtraTool {...props} />);
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("from 840 the extra payment sits beside the order, outcome and table; stacked 16 apart under it", async () => {
      await render(payExtraAt(null));
      expect(payExtraFlow()).toBeUndefined();
      expect(viewStyle(screen.getByTestId("pay-extra").props.style).gap).toBe(16);
      await screen.rerender(payExtraAt(839));
      expect(payExtraFlow()).toBeUndefined();
      await screen.rerender(payExtraAt(840));
      expect(payExtraFlow()).toBe("row");
      const controls = within(screen.getByTestId("pay-extra-controls"));
      expect(controls.getByTestId("pay-extra-extra")).toBeOnTheScreen();
      expect(controls.queryByTestId("pay-extra-order")).toBeNull();
      const results = within(screen.getByTestId("pay-extra-results"));
      expect(results.getByTestId("pay-extra-order")).toBeOnTheScreen();
      expect(results.getByTestId("pay-extra-result")).toBeOnTheScreen();
      expect(results.getByTestId("pay-extra-summary")).toBeOnTheScreen();
    });

    it("keeps the typed extra and the open table as the page turns across 840", async () => {
      await render(payExtraAt(839));
      const input = screen.getByTestId("pay-extra-extra");
      await fireEvent.changeText(input, "100");
      await userEvent.setup().press(screen.getByRole("button", { name: "Show data" }));
      expect(screen.getByTestId("pay-extra-table")).toBeOnTheScreen();
      await screen.rerender(payExtraAt(840));
      expect(payExtraFlow()).toBe("row");
      expect(screen.getByTestId("pay-extra-extra")).toBe(input);
      expect(input).toHaveDisplayValue("100");
      expect(screen.getByText("Debt-free 10 months sooner")).toBeOnTheScreen();
      expect(screen.getByTestId("pay-extra-table")).toBeOnTheScreen();
      await screen.rerender(payExtraAt(839));
      expect(screen.getByTestId("pay-extra-extra")).toBe(input);
      expect(screen.getByTestId("pay-extra-table")).toBeOnTheScreen();
    });
  });
});
