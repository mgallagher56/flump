import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { useState } from "react";
import { AtPageWidth, styleOf as splitStyle } from "../../testing/pageLayout";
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
  onContributionChange,
}: {
  onContributionChange: (percent: number | null, text: string) => void;
}) {
  const [percent, setPercent] = useState<number | null>(10);
  return (
    <ContributionWhatIf
      {...contributionWhatIfStates.raised}
      contribution={percent}
      onContributionChange={(next, text) => {
        onContributionChange(next, text);
        setPercent(next);
      }}
    />
  );
}

const whatIfAt = (width: number | null) => (
  <AtPageWidth width={width}>
    <StatefulContribution onContributionChange={() => undefined} />
  </AtPageWidth>
);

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
      screen.getByText(
        /Covered by tax and National Insurance relief: £39 a month\. The pot figure is in today's money, if investments grow 5% a year/,
      ),
    ).toBeOnTheScreen();
    // 120 months at 1.05 / 1.02 - 1 a year: the change x 139.03.
    expect(screen.getByLabelText("Your pot after 10 years, ~£13,400 more")).toBeOnTheScreen();
    expect(screen.getByText("As at tax year 2026/27")).toBeOnTheScreen();
    expect(textStyle(screen.getByText("-£58 a month").props.style).fontVariant).toEqual([
      "tabular-nums",
    ]);
  });

  it("self-employed: an amount in pounds, and the top-up named as the relief", async () => {
    await draw(contributionWhatIfStates.ownPayments);
    expect(screen.getByLabelText("You pay in each month")).toBeOnTheScreen();
    // 2,400 more a year is 3,000 with the top-up; relief above the basic rate gives 600 back.
    expect(screen.getByLabelText("Change in take-home pay, minus £150 a month")).toBeOnTheScreen();
    expect(screen.getByLabelText("Extra into your pension, plus £250 a month")).toBeOnTheScreen();
    expect(
      screen.getByText(/Covered by the provider's top-up and any extra tax relief: £100 a month\./),
    ).toBeOnTheScreen();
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
      screen.getByText(
        /Covered by tax and National Insurance relief: £48 a month\. The pot figure is in today's money, if investments grow 5% a year/,
      ),
    ).toBeOnTheScreen();
    // 120 months at 1.05 / 1.02 - 1 a year: the change x 139.03.
    expect(screen.getByLabelText("Your pot after 10 years, ~£16,800 less")).toBeOnTheScreen();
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
      screen.getByText(
        "Move your contribution to see the estimated effect on take-home pay and your pot.",
      ),
    ).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain("£0");
  });

  it("facts missing: what to add and the action to edit pay details, no figure", async () => {
    const onPress = jest.fn();
    await draw({
      ...contributionWhatIfStates.missing,
      profileLink: { label: "Edit pay details", onPress },
    });
    expect(
      screen.getByText(
        "Add your employment type, salary and pension details in Profile to see the estimated effect on take-home pay and your pot.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("link", { name: "Edit pay details" }));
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
    const onContributionChange = jest.fn();
    await draw({ ...contributionWhatIfStates.invalid, onContributionChange });
    expect(screen.getByText("Enter a percentage from 0 to 40 in steps of 0.5.")).toBeOnTheScreen();
    expect(
      screen.getByText("Type a percentage of your salary. A ballpark figure is fine."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId("contribution-what-if-input"), "12.5");
    expect(onContributionChange).toHaveBeenLastCalledWith(12.5, "12.5");
  });

  it("unreadable words show the field error and no outcome; blank stays blank", async () => {
    const onContributionChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <StatefulContribution onContributionChange={onContributionChange} />
      </ThemeProvider>,
    );
    const input = screen.getByTestId("contribution-what-if-input");
    expect(screen.getByText("-£58 a month")).toBeOnTheScreen();
    await fireEvent.changeText(input, "abc");
    // Passed on as no figure, so the page works nothing out for words, and the words stay to mend.
    expect(onContributionChange).toHaveBeenLastCalledWith(null, "abc");
    expect(input).toHaveDisplayValue("abc");
    expect(screen.queryByTestId("contribution-what-if-result")).toBeNull();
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

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("from 840 the contribution sits in 4 twelfths beside the outcome; stacked 12 apart under it", async () => {
      await render(whatIfAt(null));
      expect(splitStyle("contribution-what-if").flexDirection).toBeUndefined();
      expect(splitStyle("contribution-what-if").gap).toBe(12);
      expect(splitStyle("contribution-what-if-controls").gap).toBe(12);
      await screen.rerender(whatIfAt(839));
      expect(splitStyle("contribution-what-if").flexDirection).toBeUndefined();
      await screen.rerender(whatIfAt(840));
      expect(splitStyle("contribution-what-if")).toMatchObject({ flexDirection: "row", gap: 24 });
      // Web's 4 and 8 twelfths (`controlsSpan={4}` on PensionContributionScenario).
      expect(splitStyle("contribution-what-if-controls")).toMatchObject({ flexGrow: 4 });
      expect(splitStyle("contribution-what-if-results")).toMatchObject({ flexGrow: 8 });
      expect(
        within(screen.getByTestId("contribution-what-if-controls")).getByTestId(
          "contribution-what-if-input",
        ),
      ).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("contribution-what-if-results")).getByTestId(
          "contribution-what-if-result",
        ),
      ).toBeOnTheScreen();
    });

    it("keeps the typed contribution and the open details as the page turns across 840", async () => {
      await render(whatIfAt(839));
      const input = screen.getByTestId("contribution-what-if-input");
      await fireEvent.changeText(input, "12");
      await showDetails();
      expect(screen.getByTestId("contribution-what-if-result-table")).toBeOnTheScreen();
      await screen.rerender(whatIfAt(840));
      expect(splitStyle("contribution-what-if").flexDirection).toBe("row");
      expect(screen.getByTestId("contribution-what-if-input")).toBe(input);
      expect(input).toHaveDisplayValue("12");
      expect(screen.getByTestId("contribution-what-if-result-table")).toBeOnTheScreen();
      await screen.rerender(whatIfAt(839));
      expect(screen.getByTestId("contribution-what-if-input")).toBe(input);
      expect(screen.getByTestId("contribution-what-if-result-table")).toBeOnTheScreen();
    });
  });
});
