import { render, screen, userEvent } from "@testing-library/react-native";
import { stringProp } from "../../testing/hostTree";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Learn } from "./Learn";

async function show(onOpenGuide = jest.fn()) {
  // No ApiProvider and no ShellContext: the list reads nothing, so it shows the same offline.
  await render(
    <ThemeProvider scheme="light">
      <Learn onOpenGuide={onOpenGuide} />
    </ThemeProvider>,
  );
  return onOpenGuide;
}

describe("Learn", () => {
  it("has web's line, then the twelve guides in web's order as equal rows", async () => {
    await show();
    expect(
      screen.getByText(
        "How everyday money, renting, debt, mortgages, savings, investing, pensions and self-employment work in the UK, in plain words.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole("link").map((l) => stringProp(l, "testID"))).toEqual([
      "learn-list-money-habits",
      "learn-list-reading-your-payslip",
      "learn-list-help-with-living-costs",
      "learn-list-costs-that-build-up",
      "learn-list-spotting-scams",
      "learn-list-understanding-debt",
      "learn-list-renting-a-home",
      "learn-list-understanding-mortgages",
      "learn-list-understanding-savings",
      "learn-list-understanding-investing",
      "learn-list-understanding-pensions",
      "learn-list-working-for-yourself",
    ]);
    expect(
      screen.getByRole("link", {
        name: /^Reading your payslip\. What each line on a payslip means/,
      }),
    ).toBeOnTheScreen();
  });

  it("opens the guide that was pressed, by its slug", async () => {
    jest.useRealTimers();
    const onOpenGuide = await show();
    await userEvent.press(screen.getByTestId("learn-list-understanding-debt"));
    expect(onOpenGuide.mock.calls).toEqual([["understanding-debt"]]);
  });
});
