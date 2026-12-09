import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ContributionWhatIf } from "./ContributionWhatIf";
import type { ContributionWhatIfProps } from "./ContributionWhatIf";
import { contributionWhatIfStates } from "./ContributionWhatIf.states";

const draw = (props: ContributionWhatIfProps) =>
  render(
    <ThemeProvider scheme="light">
      <ContributionWhatIf {...props} />
    </ThemeProvider>,
  );

function StatefulContribution({
  onPercentChange,
}: {
  onPercentChange: (percent: number | null, text: string) => void;
}) {
  const [percent, setPercent] = useState<number | null>(10);
  return (
    <ContributionWhatIf
      {...contributionWhatIfStates.raised}
      percent={percent}
      onPercentChange={(next, text) => {
        onPercentChange(next, text);
        setPercent(next);
      }}
    />
  );
}

const showDetails = async () => {
  await fireEvent.press(screen.getByTestId("contribution-what-if-result-details-toggle"));
};

describe("ContributionWhatIf", () => {
  it("the home owner up to 10%: the take-home change, what reaches the pension and the relief", async () => {
    await draw(contributionWhatIfStates.raised);
    // Change 58,000 x 2% = 1,160 a year, net pay, so Income Tax only: 1,160 x 40% = 464 less.
    // Take-home -(1,160 - 464) = -696 a year, -58 a month; the pension +1,160 / 12 = +96.67,
    // +£97; relief 96.67 - 58 = 38.67, £39.
    expect(screen.getByLabelText("Change in take-home pay, minus £58 a month")).toBeOnTheScreen();
    expect(screen.getByLabelText("Extra into your pension, plus £97 a month")).toBeOnTheScreen();
    expect(
      screen.getByText("Covered by tax and National Insurance relief: £39 a month."),
    ).toBeOnTheScreen();
    expect(screen.getByText("As at tax year 2026/27")).toBeOnTheScreen();
    expect(textStyle(screen.getByText("-£58 a month").props.style).fontVariant).toEqual([
      "tabular-nums",
    ]);
  });

  it("Show details lists the parts that change, as web's table", async () => {
    await draw(contributionWhatIfStates.raised);
    expect(screen.queryByTestId("contribution-what-if-result-table")).toBeNull();
    await showDetails();
    expect(
      screen.getByRole("header", { name: "Where the change in take-home pay comes from" }),
    ).toBeOnTheScreen();
    // 1,160 x 40% = 464 less Income Tax; net pay leaves National Insurance unchanged.
    expect(screen.getByLabelText("Income Tax, Change a year, minus £464")).toBeOnTheScreen();
    expect(screen.queryByTestId("contribution-what-if-result-row-nationalInsurance")).toBeNull();
  });

  it("down to 5.5%: take-home rises and the pension falls", async () => {
    await draw(contributionWhatIfStates.lowered);
    // Change 58,000 x -2.5% = -1,450 a year; tax +580 (40%). Take-home +870 a year, +72.50 a
    // month shown +£73; the pension -120.83, -£121; relief 120.83 - 72.50 = 48.33, £48.
    expect(screen.getByLabelText("Change in take-home pay, plus £73 a month")).toBeOnTheScreen();
    expect(screen.getByLabelText("Extra into your pension, minus £121 a month")).toBeOnTheScreen();
    expect(
      screen.getByText("Covered by tax and National Insurance relief: £48 a month."),
    ).toBeOnTheScreen();
    await showDetails();
    expect(screen.getByLabelText("Income Tax, Change a year, £580")).toBeOnTheScreen();
  });

  it("how the change is paid sits behind the i, in web's words for net pay", async () => {
    await draw(contributionWhatIfStates.raised);
    await fireEvent.press(screen.getByRole("button", { name: "About How the change is paid" }));
    expect(
      screen.getByText(
        "Assumes the change is taken from your pay before Income Tax, like your contribution.",
      ),
    ).toBeOnTheScreen();
  });

  it("at the saved rate: No change in words, never £0", async () => {
    await draw(contributionWhatIfStates.saved);
    expect(screen.getByTestId("contribution-what-if-result-no-change")).toHaveTextContent(
      "No change",
    );
    expect(
      screen.getByText("Move your contribution to see the estimated effect on take-home pay."),
    ).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain("£0");
  });

  it("facts missing: what to add and the link to Profile, no figure", async () => {
    const onPress = jest.fn();
    await draw({
      ...contributionWhatIfStates.missing,
      profileLink: { label: "Open Profile on the website", onPress },
    });
    expect(
      screen.getByText(
        "Add your employment type, salary and pension details in Profile to see the estimated effect on take-home pay.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("link", { name: "Open Profile on the website" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/£\d/);
  });

  it("a year with no published rates: the refusal line in place of a figure, never £0", async () => {
    await draw(contributionWhatIfStates.refused);
    expect(screen.getByTestId("contribution-what-if-result")).toHaveTextContent(/Scottish/);
    expect(screen.queryByTestId("contribution-what-if-result-take-home")).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/£\d/);
  });

  it("the input passes what is typed up, with its helper and error", async () => {
    const onPercentChange = jest.fn();
    await draw({ ...contributionWhatIfStates.invalid, onPercentChange });
    expect(screen.getByText("Enter a percentage from 0 to 40, in steps of 0.5.")).toBeOnTheScreen();
    expect(
      screen.getByText("Type a percentage of your salary. A ballpark figure is fine."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId("contribution-what-if-input"), "12.5");
    expect(onPercentChange).toHaveBeenLastCalledWith(12.5, "12.5");
  });

  it("unreadable words keep the last readable figure and show the field error; blank stays blank", async () => {
    const onPercentChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <StatefulContribution onPercentChange={onPercentChange} />
      </ThemeProvider>,
    );
    const input = screen.getByTestId("contribution-what-if-input");
    expect(screen.getByText("-£58 a month")).toBeOnTheScreen();
    await fireEvent.changeText(input, "abc");
    expect(onPercentChange).not.toHaveBeenCalled();
    expect(screen.getByText("-£58 a month")).toBeOnTheScreen();
    expect(
      screen.getByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(input, "");
    expect(
      screen.queryByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
    ).toBeNull();
    expect(input).toHaveDisplayValue("");
  });

  it.each(Object.entries(contributionWhatIfStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<ContributionWhatIf {...props} />);
    },
  );
});
