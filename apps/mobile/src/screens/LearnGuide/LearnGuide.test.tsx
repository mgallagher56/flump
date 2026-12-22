import { getLearnGuide } from "@repo/ui/learn";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";
import { trackAppEvent } from "../../data/visitCounting";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { LearnGuide } from "./LearnGuide";

jest.mock("../../data/visitCounting", () => ({ trackAppEvent: jest.fn() }));

async function show(
  slug: Parameters<typeof getLearnGuide>[0],
  { showCalculators = true, onOpenTool = jest.fn() } = {},
) {
  await render(
    <ThemeProvider scheme="light">
      <LearnGuide
        guide={getLearnGuide(slug)}
        onOpenTool={onOpenTool}
        onOpenHelp={jest.fn()}
        showCalculators={showCalculators}
      />
    </ThemeProvider>,
  );
  return onOpenTool;
}

describe("LearnGuide", () => {
  it("counts the guide opened, by its fixed slug only, once", async () => {
    jest.mocked(trackAppEvent).mockClear();
    await show("reading-your-payslip");
    await screen.rerender(
      <ThemeProvider scheme="light">
        <LearnGuide
          guide={getLearnGuide("reading-your-payslip")}
          onOpenTool={jest.fn()}
          onOpenHelp={jest.fn()}
        />
      </ThemeProvider>,
    );
    expect(jest.mocked(trackAppEvent).mock.calls).toEqual([
      [{ name: "learn-open", data: { guide: "reading-your-payslip" } }],
    ]);
  });

  it("shows the line, each section as a heading with its words, then the notice", async () => {
    await show("reading-your-payslip");
    expect(
      screen.getByText(
        "What each line on a payslip means: gross pay, tax code, Income Tax, National Insurance, pension and student loan.",
      ),
    ).toBeOnTheScreen();
    const headings = screen.getAllByRole("header").map((h) => String(h.props.children));
    expect(headings).toEqual([
      "What a payslip shows",
      "Gross pay and net pay",
      "Your tax code",
      "Income Tax",
      "National Insurance",
      "Pension contributions",
      "Student loan repayments",
      "Other lines",
      "Calculators for this topic",
      "Government services",
    ]);
    // A section's list, after its paragraphs.
    expect(
      screen.getByText(
        "BR: all pay from this job is taxed at the basic rate, often used for a second job.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("learn-guide-notice")).toHaveTextContent(
      "General guidance about how these things work in the UK. It is not advice about your own situation. Rules and figures checked December 2026.",
    );
  });

  it("opens a calculator in the app and a GOV.UK link in the browser", async () => {
    jest.useRealTimers();
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const onOpenTool = await show("reading-your-payslip");
    await userEvent.press(screen.getByRole("link", { name: "What you keep from a pay rise" }));
    expect(onOpenTool.mock.calls).toEqual([["uk-pay-rise-take-home-calculator"]]);
    await userEvent.press(screen.getByRole("link", { name: "Read about tax codes on GOV.UK" }));
    expect(openURL).toHaveBeenCalledWith("https://www.gov.uk/tax-codes");
    openURL.mockRestore();
  });

  it("leaves out calculator links while the calculators area is not open", async () => {
    await show("reading-your-payslip", { showCalculators: false });
    expect(screen.queryByTestId("learn-guide-calculators")).toBeNull();
    expect(screen.queryByText("Calculators for this topic")).toBeNull();
    expect(screen.getByTestId("learn-guide-links")).toBeOnTheScreen();
  });

  it("shows the topic's one fixed help line: debt's on debt, MoneyHelper's on pensions", async () => {
    await show("understanding-debt");
    expect(screen.getByTestId("debt-help-link")).toBeOnTheScreen();
    expect(screen.queryByTestId("moneyhelper-guidance")).toBeNull();
    await show("understanding-pensions");
    expect(screen.getByTestId("moneyhelper-guidance")).toBeOnTheScreen();
    expect(screen.queryByTestId("debt-help-link")).toBeNull();
  });

  it("has no help line, calculators or links where the guide has none", async () => {
    await show("understanding-savings");
    expect(screen.queryByTestId("debt-help-link")).toBeNull();
    expect(screen.queryByTestId("moneyhelper-guidance")).toBeNull();
    expect(screen.queryByTestId("learn-guide-calculators")).toBeNull();
    expect(screen.queryByTestId("learn-guide-links")).toBeNull();
  });
});
