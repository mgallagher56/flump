import { render, screen, userEvent } from "@testing-library/react-native";
import { Text } from "../../components/Text/Text";
import { stringProp } from "../../testing/hostTree";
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

describe("Calculators", () => {
  it("has web's line without 'No account needed', then the eight tools in web's order", async () => {
    await show();
    expect(
      screen.getByText("Calculators for UK debt, mortgages, student loans and tax."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/No account needed/)).toBeNull();
    expect(screen.getAllByRole("link").map((l) => stringProp(l, "testID"))).toEqual([
      "tool-list-uk-debt-snowball-vs-avalanche-calculator",
      "tool-list-0-percent-balance-transfer-payoff-calculator",
      "tool-list-overdraft-cost-and-payoff-calculator",
      "tool-list-mortgage-overpayment-vs-isa-calculator",
      "tool-list-uk-student-loan-overpay-or-invest-calculator",
      "tool-list-uk-pay-rise-take-home-calculator",
      "tool-list-section-24-landlord-tax-calculator",
      "tool-list-uk-100k-tax-trap-calculator",
    ]);
  });

  it("signedOut shows web's full 'No account needed.' line and renders its footer", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Calculators
          signedOut
          onOpenTool={jest.fn()}
          footer={<Text testID="signed-out-footer">Sign in prompt</Text>}
        />
      </ThemeProvider>,
    );
    expect(
      screen.getByText(
        "Calculators for UK debt, mortgages, student loans and tax. No account needed.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("signed-out-footer")).toBeOnTheScreen();
  });

  it("a row opens its tool in the app", async () => {
    const onOpenTool = await show();
    await userEvent
      .setup()
      .press(screen.getByTestId("tool-list-overdraft-cost-and-payoff-calculator"));
    expect(onOpenTool).toHaveBeenCalledWith("overdraft-cost-and-payoff-calculator");
  });

  it("shows no figure: the only pound sign is in a tool's name", async () => {
    await show();
    expect(screen.getAllByText(/£\d/).map((t) => stringProp(t, "children"))).toEqual([
      "Pension contributions and income above £100,000",
    ]);
  });
  it("signed out, with its footer, holds at 200% text", async () => {
    await expectHoldsAtDoubleText(
      <Calculators signedOut onOpenTool={jest.fn()} footer={<Text>Sign in prompt</Text>} />,
    );
  });
});
