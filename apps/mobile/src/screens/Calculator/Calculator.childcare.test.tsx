import {
  CHILDCARE,
  CHILDCARE_FUNDED_LINKS,
  CHILDCARE_NI_SUBSIDY_LINK,
} from "@flump/copy/childcare";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { SETTLE_MS } from "../../components/ToolOutcome/ToolOutcome";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Calculator } from "./Calculator";

/** The childcare tool: web's `ChildcareCostCalculator`, with the same engine figures and words. */
const NOW = new Date("2026-12-22T12:00:00Z");

async function show(onAddToBudget?: (monthly: number) => void) {
  // No ApiProvider and no ShellContext: a tool that read anything would throw here.
  await render(
    <ThemeProvider scheme="light">
      <Calculator slug="childcare-cost-calculator" guide={null} onAddToBudget={onAddToBudget} />
    </ThemeProvider>,
  );
}

async function retype(key: string, text: string) {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await user.clear(screen.getByTestId(`tool-inputs-${key}`));
  if (text) {
    await user.type(screen.getByTestId(`tool-inputs-${key}`), text);
  }
}
const open = (testID: string) => fireEvent.press(screen.getByTestId(`${testID}-toggle`));
async function pickNation(value: string) {
  await fireEvent.press(screen.getByTestId("childcare-nation"));
  await fireEvent.press(screen.getByTestId(`childcare-nation-option-${value}`));
}
const month = () => screen.getByTestId("tool-outcome-headline-figure");
const year = () => screen.getByTestId("tool-outcome-supporting-0-figure");
const step = (id: string) => screen.getByTestId(`childcare-steps-row-${id}`);

describe("the childcare cost calculator", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("hands the shown cost a month to Budget, only when Budget can take it and there is one", async () => {
    const add = jest.fn();
    await show(add);
    await fireEvent.press(screen.getByRole("button", { name: "Add to budget" }));
    expect(add.mock.calls).toEqual([[401]]);
    await retype("hoursPerWeek", "0");
    expect(screen.queryByRole("button", { name: "Add to budget" })).toBeNull();
    await screen.unmount();
    await show();
    expect(screen.queryByRole("button", { name: "Add to budget" })).toBeNull();
  });

  it("starts from web's worked example, with the support choices open", async () => {
    await show();
    // By hand: 860 unfunded hours x £7 = £6,020, less 20% = £4,816, / 12 = £401.33.
    expect(month()).toHaveTextContent("£401");
    expect(year()).toHaveTextContent("£4,816");
    expect(screen.getByText("Support rules for 2026/27")).toBeOnTheScreen();
    expect(screen.getByTestId("tool-inputs-fundedHoursPerYear")).toHaveDisplayValue("1140");
    expect(screen.queryByTestId("childcare-steps")).toBeNull();
    expect(screen.getByTestId("projection-notice")).toHaveTextContent(
      /^Unverified estimate\. ?Guidance, not advice\./,
    );
    // Beside the figures, in view before any drawer is opened (advice policy v1.3).
    expect(screen.getByTestId("childcare-not-checked")).toHaveTextContent(
      "The starting figures are an example. Flump does not check whether a family can get this support.",
    );
  });

  it("recalculates as hours, weeks, cost and funded hours are typed", async () => {
    await show();
    await retype("hoursPerWeek", "22.5");
    await retype("weeksPerYear", "48");
    await retype("hourlyRate", "6.50");
    await retype("fundedHoursPerYear", "570");
    // 1,080 - 570 = 510 hours x £6.50 = £3,315, less 20% (£663) = £2,652, / 12 = £221.
    expect(month()).toHaveTextContent("£221");
    expect(year()).toHaveTextContent("£2,652");
  });

  it("a blank field asks for figures, and hours past the limit are held", async () => {
    await show();
    await retype("hourlyRate", "");
    expect(screen.getByText(CHILDCARE.nothingEntered)).toBeOnTheScreen();
    // Words on both figures, never a £0 that reads as an estimate.
    expect(screen.getByTestId("tool-outcome-headline-text")).toHaveTextContent("No estimate yet");
    expect(screen.getByTestId("tool-outcome-supporting-0-text")).toHaveTextContent(
      "No estimate yet",
    );
    await retype("weeksPerYear", "60");
    expect(screen.getByTestId("tool-inputs-weeksPerYear")).toHaveDisplayValue("52");
  });

  it("Northern Ireland brings its own hours, its subsidy and its pages", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await show();
    expect(screen.queryByTestId("childcare-ni-subsidy")).toBeNull();
    await pickNation("northernIreland");
    expect(screen.getByTestId("tool-inputs-fundedHoursPerYear")).toHaveDisplayValue("855");
    await retype("fundedHoursPerYear", "475");
    await open("childcare-working");
    // Signed vector (c).
    expect(step("full")).toHaveTextContent(/£14,000\.00/);
    expect(step("funded")).toHaveTextContent(/£3,325\.00/);
    expect(step("niSubsidy")).toHaveTextContent(/£1,601\.25/);
    expect(step("taxFree")).toHaveTextContent(/£1,814\.75/);
    expect(step("cost")).toHaveTextContent(/£7,259\.00/);
    await open("childcare-conditions");
    await fireEvent.press(screen.getByTestId("childcare-link-funded"));
    expect(openURL).toHaveBeenLastCalledWith(CHILDCARE_FUNDED_LINKS.northernIreland.url);
    await fireEvent.press(screen.getByTestId("childcare-link-ni-subsidy"));
    expect(openURL).toHaveBeenLastCalledWith(CHILDCARE_NI_SUBSIDY_LINK.url);
    await fireEvent.press(screen.getByTestId("childcare-ni-subsidy"));
    expect(screen.queryByTestId("childcare-steps-row-niSubsidy")).toBeNull();
  });

  it("keeps funded hours the person typed when the nation changes", async () => {
    await show();
    await retype("fundedHoursPerYear", "0");
    await pickNation("wales");
    expect(screen.getByTestId("tool-inputs-fundedHoursPerYear")).toHaveDisplayValue("0");
  });

  it("Tax-Free Childcare off takes its row, its higher limit and the subsidy away", async () => {
    await show();
    await pickNation("northernIreland");
    await open("childcare-working");
    await fireEvent.press(screen.getByTestId("childcare-tax-free"));
    // 2,000 - 855 = 1,145 hours x £7.
    expect(year()).toHaveTextContent("£8,015");
    expect(screen.queryByTestId("childcare-steps-row-taxFree")).toBeNull();
    expect(screen.queryByTestId("childcare-higher-limit")).toBeNull();
    expect(screen.queryByTestId("childcare-ni-subsidy")).toBeNull();
  });

  it("names the limit reached, and the higher one for a disabled child", async () => {
    await show();
    await retype("fundedHoursPerYear", "0");
    await open("childcare-working");
    // 20% of £14,000 is £2,800: held at £2,000, and in full under the higher limit.
    expect(step("taxFree")).toHaveTextContent(/£2,000/);
    expect(step("taxFree")).toHaveTextContent(/at its limit of £500 every 3 months/);
    await fireEvent.press(screen.getByTestId("childcare-higher-limit"));
    expect(step("taxFree")).toHaveTextContent(/£2,800/);
    expect(step("taxFree")).not.toHaveTextContent(/limit/);
  });

  it("says its rules may be out of date from 6 April 2027", async () => {
    await show();
    expect(screen.queryByTestId("childcare-rules-out-of-date")).toBeNull();
    await screen.unmount();
    jest.setSystemTime(new Date("2027-04-06T12:00:00Z"));
    await show();
    expect(screen.getByTestId("childcare-rules-out-of-date")).toHaveTextContent(
      /^This uses the 2026\/27 rules\. The 2027\/28 rules are not in Flump yet/,
    );
  });

  it("reads the estimate out once typing settles", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => undefined);
    await show();
    await retype("fundedHoursPerYear", "0");
    await act(() => jest.advanceTimersByTime(SETTLE_MS));
    // £14,000 - £2,000 = £12,000, / 12.
    expect(announce).toHaveBeenLastCalledWith(
      "Illustration: estimated childcare cost £1,000 a month",
    );
  });
});
