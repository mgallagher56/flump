import { CHILD_BENEFIT } from "@flump/copy/childBenefit";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { SETTLE_MS } from "../../components/ToolOutcome/ToolOutcome";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Calculator } from "./Calculator";

/** The Child Benefit tool: web's `ChildBenefitCalculator`, with the same engine figures and words. */
const NOW = new Date("2026-12-22T12:00:00Z");

async function show() {
  // No ApiProvider and no ShellContext: a tool that read anything would throw here.
  await render(
    <ThemeProvider scheme="light">
      <Calculator slug="child-benefit-calculator" guide={null} />
    </ThemeProvider>,
  );
}

async function typeIncome(text: string) {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await user.clear(screen.getByTestId("tool-inputs-higherIncome"));
  if (text) {
    await user.type(screen.getByTestId("tool-inputs-higherIncome"), text);
  }
}
async function pickChildren(value: string) {
  await fireEvent.press(screen.getByTestId("child-benefit-children"));
  await fireEvent.press(screen.getByTestId(`child-benefit-children-option-${value}`));
}
const benefit = () => screen.getByTestId("tool-outcome-headline-figure");
const supporting = (i: number) => screen.getByTestId(`tool-outcome-supporting-${i}-figure`);

describe("the Child Benefit calculator", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("starts from web's worked example, with the line about who can get it in view", async () => {
    await show();
    // £44.95 x 53 = £2,382.35; 25% of £2,382 rounded down is £595; £1,787.35 is left.
    expect(benefit()).toHaveTextContent("£2,382");
    expect(supporting(0)).toHaveTextContent("£595");
    expect(supporting(1)).toHaveTextContent("£1,787");
    expect(screen.getByText("As at tax year 2026/27")).toBeOnTheScreen();
    expect(screen.getByTestId("child-benefit-not-checked")).toHaveTextContent(
      "The starting figures are an example. Flump does not check whether you can get Child Benefit.",
    );
    expect(screen.getByTestId("projection-notice")).toHaveTextContent(
      /^Unverified estimate\. ?Guidance, not advice\./,
    );
  });

  it("recalculates from the number of children and the income typed", async () => {
    await show();
    await pickChildren("1");
    await typeIncome("70000");
    // £27.05 x 53 = £1,433.65; 50% of £1,433 rounded down is £716; £717.65 is left.
    expect(benefit()).toHaveTextContent("£1,434");
    expect(supporting(0)).toHaveTextContent("£716");
    expect(supporting(1)).toHaveTextContent("£718");
  });

  it("says None at £60,000, and no charge at all for a blank income", async () => {
    await show();
    await typeIncome("60000");
    expect(screen.getByTestId("tool-outcome-supporting-0-text")).toHaveTextContent("None");
    expect(screen.queryByTestId("tool-outcome-supporting-1")).toBeNull();
    await typeIncome("");
    expect(screen.queryByTestId("tool-outcome-supporting-0")).toBeNull();
    expect(screen.getByTestId("child-benefit-income-needed")).toHaveTextContent(
      CHILD_BENEFIT.incomeNeeded,
    );
    // Typed again, the charge comes back.
    await typeIncome("70000");
    expect(supporting(0)).toHaveTextContent("£1,191");
    expect(supporting(1)).toHaveTextContent("£1,191");
    expect(screen.queryByTestId("child-benefit-income-needed")).toBeNull();
  });

  it("opens the working and the GOV.UK page", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await show();
    expect(screen.queryByTestId("child-benefit-link")).toBeNull();
    await fireEvent.press(screen.getByTestId("child-benefit-working-toggle"));
    expect(
      screen.getByText("The charge is paid through PAYE or Self Assessment."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("child-benefit-link"));
    expect(openURL).toHaveBeenLastCalledWith("https://www.gov.uk/child-benefit");
  });

  it("says the 2027/28 rates are provisional from 6 April 2027", async () => {
    await show();
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
    await screen.unmount();
    jest.setSystemTime(new Date("2027-04-06T12:00:00Z"));
    await show();
    expect(screen.getByTestId("child-benefit-year")).toHaveTextContent("As at tax year 2027/28");
    expect(screen.getByTestId("tax-rates-status-banner")).toHaveTextContent(
      "2027/28 rates are provisional: announced but not yet confirmed. Figures may change.",
    );
  });

  it("reads the estimate out once typing settles", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => undefined);
    await show();
    await typeIncome("80000");
    await act(() => jest.advanceTimersByTime(SETTLE_MS));
    expect(announce).toHaveBeenLastCalledWith(
      "Child Benefit for 2 children: £2,382 a year. Charge: £2,382 a year.",
    );
    await typeIncome("");
    await act(() => jest.advanceTimersByTime(SETTLE_MS));
    expect(announce).toHaveBeenLastCalledWith(
      "Child Benefit for 2 children: £2,382 a year. Add the higher income to see whether there is a charge.",
    );
  });
});
