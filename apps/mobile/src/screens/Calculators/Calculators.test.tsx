import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Text } from "../../components/Text/Text";
import { stringProp } from "../../testing/hostTree";
import { gridLines } from "../../testing/pageGrid";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Calculators } from "./Calculators";

async function show(onOpenTool = jest.fn()) {
  // No ApiProvider and no ShellContext: the list reads nothing, so it shows the same offline.
  await render(
    <ThemeProvider scheme="light">
      <Calculators onOpenTool={onOpenTool} />
    </ThemeProvider>,
  );
  return onOpenTool;
}

/** Lays the page out at a width, as the tablet does on first draw or a turn. */
const layOut = async (width: number) =>
  act(async () => {
    await fireEvent(screen.getByTestId("calculators"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 1000 } },
    });
  });
const rows = () => gridLines("calculator-sections").length;

describe("Calculators", () => {
  it("signed in, says it is free during the beta, then the eleven tools in four sections", async () => {
    await show();
    expect(screen.getByText("Free during the beta.")).toBeOnTheScreen();
    expect(screen.getAllByRole("header").map((h) => stringProp(h, "children"))).toEqual([
      "Pay and student loans",
      "Family and shared costs",
      "Debt and borrowing",
      "Home and tax",
    ]);
    expect(screen.queryByText(/No account needed/)).toBeNull();
    expect(screen.getAllByRole("link").map((l) => stringProp(l, "testID"))).toEqual([
      "tool-list-uk-pay-rise-take-home-calculator",
      "tool-list-uk-student-loan-overpay-or-invest-calculator",
      "tool-list-childcare-cost-calculator",
      "tool-list-child-benefit-calculator",
      "tool-list-split-a-bill-calculator",
      "tool-list-uk-debt-snowball-vs-avalanche-calculator",
      "tool-list-0-percent-balance-transfer-payoff-calculator",
      "tool-list-overdraft-cost-and-payoff-calculator",
      "tool-list-mortgage-overpayment-vs-isa-calculator",
      "tool-list-section-24-landlord-tax-calculator",
      "tool-list-uk-100k-tax-trap-calculator",
    ]);
  });

  it("signedOut adds 'No account needed.' and renders its footer", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Calculators
          signedOut
          onOpenTool={jest.fn()}
          footer={<Text testID="signed-out-footer">Sign in prompt</Text>}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText("Free during the beta. No account needed.")).toBeOnTheScreen();
    expect(screen.getByTestId("signed-out-footer")).toBeOnTheScreen();
  });

  it("a picture card and a row each open their tool in the app", async () => {
    const onOpenTool = await show();
    await userEvent.setup().press(screen.getByTestId("tool-list-childcare-cost-calculator"));
    expect(onOpenTool).toHaveBeenCalledWith("childcare-cost-calculator");
    await userEvent
      .setup()
      .press(screen.getByTestId("tool-list-overdraft-cost-and-payoff-calculator"));
    expect(onOpenTool).toHaveBeenCalledWith("overdraft-cost-and-payoff-calculator");
  });

  it("says no figure: the pictures' example figures are hidden, and the name is a tool's", async () => {
    await show();
    expect(screen.getAllByText(/£\d/).map((t) => stringProp(t, "children"))).toEqual([
      "Pensions and income above £100,000",
    ]);
  });
  it("signed out, with its footer, holds at 200% text", async () => {
    await expectHoldsAtDoubleText(
      <Calculators signedOut onOpenTool={jest.fn()} footer={<Text>Sign in prompt</Text>} />,
    );
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    it("runs wide from 840 with the sections two across, and is one column under it", async () => {
      await show();
      await layOut(839);
      expect(rows()).toBe(0);
      await layOut(840);
      expect(rows()).toBe(2);
      // Three would fit from 1024, but four sections make two even lines.
      await layOut(1376);
      expect(rows()).toBe(2);
      expect(screen.getAllByRole("link")).toHaveLength(11);
    });
  });
});
