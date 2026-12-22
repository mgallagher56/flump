import { render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ParentalLeavePlanner } from "./ParentalLeavePlanner";
import type { ParentalLeavePlannerProps } from "./ParentalLeavePlanner";
import { parentalLeavePlannerStates } from "./ParentalLeavePlanner.states";

const user = userEvent.setup();

async function open(props: ParentalLeavePlannerProps) {
  await render(
    <ThemeProvider scheme="light">
      <ParentalLeavePlanner {...props} />
    </ThemeProvider>,
  );
  await user.press(screen.getByRole("button", { name: "Show estimate: parental leave pay" }));
}

const retype = async (label: string, text: string) => {
  const field = screen.getByLabelText(label);
  await user.clear(field);
  if (text) {
    await user.type(field, text);
  }
};
const choose = async (type: string) => {
  await user.press(screen.getByTestId("parental-leave-type"));
  await user.press(screen.getByTestId(`parental-leave-type-option-${type}`));
};
const outcome = () => screen.getByTestId("parental-leave-outcome");

describe("ParentalLeavePlanner", () => {
  it("is closed at first, with nothing worked out on screen", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ParentalLeavePlanner {...parentalLeavePlannerStates.employed} />
      </ThemeProvider>,
    );
    expect(screen.getByText("Parental leave pay")).toBeOnTheScreen();
    expect(screen.queryByTestId("parental-leave-outcome")).toBeNull();
  });

  it("shows web's worked example, with the ninth month a press away", async () => {
    await open(parentalLeavePlannerStates.employed);
    // The engine test's figures: £32,000, 39 weeks of maternity leave from January 2027.
    expect(
      screen.getByLabelText(
        "Less than usual during leave, £10,446, Estimated take-home pay is £9,471 over 9 months. Usually it is £19,917.",
      ),
    ).toBeOnTheScreen();
    const months = within(screen.getByTestId("parental-leave-months"));
    expect(months.getByText("January 2027")).toBeOnTheScreen();
    expect(months.getByText("£2,059")).toBeOnTheScreen();
    expect(
      months.getByText("£1,315 less than usual, includes £37 of tax paid back"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("September 2027")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Show the later months" }));
    expect(screen.getByText("September 2027")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "From April 2027 this uses the proposed rate of £201.11 a week, which is not yet law.",
      ),
    ).toBeOnTheScreen();
  });

  it("a later start spreads the shortfall over the months left, and reset puts it back", async () => {
    await open(parentalLeavePlannerStates.employed);
    expect(within(outcome()).queryByText(/before leave/)).toBeNull();
    await user.press(screen.getByTestId("parental-leave-start"));
    await user.press(screen.getByTestId("parental-leave-start-option-2027-03"));
    expect(
      within(outcome()).getByLabelText("Spread over the 2 months before leave, £5,101 a month"),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId("parental-leave-reset"));
    expect(within(outcome()).getByText("£10,446")).toBeOnTheScreen();
  });

  it("a new kind of leave starts at its paid weeks and opens its own GOV.UK page", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await open(parentalLeavePlannerStates.employed);
    await user.press(screen.getByTestId("parental-leave-type"));
    await user.press(screen.getByTestId("parental-leave-type-option-paternity"));
    expect(screen.getByLabelText("Weeks off")).toHaveDisplayValue("2");
    await user.press(screen.getByRole("link", { name: /^Paternity leave on GOV.UK/ }));
    expect(openURL).toHaveBeenCalledWith("https://www.gov.uk/paternity-pay-leave/eligibility");
    openURL.mockRestore();
  });

  it("holds the weeks at the most allowed, and counts the months with no pay", async () => {
    await open(parentalLeavePlannerStates.employed);
    await retype("Weeks off", "60");
    expect(screen.getByLabelText("Weeks off")).toHaveDisplayValue("52");
    // Paid to 30 September, off to 30 December: October and November have no pay.
    expect(screen.getByLabelText("Months with no pay, 2")).toBeOnTheScreen();
  });

  it("blank weeks ask for them instead of showing £0", async () => {
    await open(parentalLeavePlannerStates.employed);
    await retype("Weeks off", "");
    expect(
      within(outcome()).getByText("Enter the weeks off to see an estimate."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("parental-leave-months")).toBeNull();
  });

  it("shows no estimate while the weeks cannot be read, and says what to type", async () => {
    await open(parentalLeavePlannerStates.employed);
    await retype("Weeks off", "1.5");
    expect(screen.getByText("Enter a whole number, such as 12.")).toBeOnTheScreen();
    expect(
      within(outcome()).getByText("Enter the weeks off to see an estimate."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("parental-leave-months")).toBeNull();
    expect(screen.getByLabelText(/^Weeks off/)).toHaveDisplayValue("1.5");
    // Another kind of leave fills the weeks in again, and the error goes with the words.
    await user.press(screen.getByTestId("parental-leave-type"));
    await user.press(screen.getByTestId("parental-leave-type-option-paternity"));
    expect(screen.queryByText("Enter a whole number, such as 12.")).toBeNull();
    expect(screen.getByLabelText("Weeks off")).toHaveDisplayValue("2");
  });

  it("an unreadable allowance leaves no error behind when its field comes back", async () => {
    await open(parentalLeavePlannerStates.employed);
    await choose("maternityAllowance");
    await retype("Maternity Allowance a week", "1.234");
    const error = screen.getByLabelText(/^Maternity Allowance a week\. /).props.accessibilityLabel;
    await choose("paternity");
    await choose("maternityAllowance");
    expect(screen.queryByLabelText(error)).toBeNull();
    expect(screen.getByLabelText("Maternity Allowance a week")).toHaveDisplayValue("");
  });

  it("the later months stay open while the weeks are typed again", async () => {
    await open(parentalLeavePlannerStates.employed);
    await user.press(screen.getByRole("button", { name: "Show the later months" }));
    await retype("Weeks off", "52");
    expect(screen.getByText("December 2027")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Hide the later months" }));
    expect(screen.queryByText("December 2027")).toBeNull();
  });

  it("says when the employer's pay is not all counted, until a run has weeks and a share", async () => {
    const words = /^Your employer's extra pay is not all counted yet\./;
    await open(parentalLeavePlannerStates.employed);
    expect(screen.queryByText(words)).toBeNull();
    await user.press(
      screen.getByRole("switch", { name: "My employer pays more than the statutory amount" }),
    );
    await retype("Share of usual pay for those weeks", "90");
    expect(screen.getByText(words)).toBeOnTheScreen();
    const said = jest.mocked(AccessibilityInfo.announceForAccessibility);
    expect(said).toHaveBeenLastCalledWith(
      expect.stringMatching(/during leave\. Your employer's extra pay is not all counted yet\./),
    );
    await retype("First weeks at a higher rate", "6");
    expect(screen.queryByText(words)).toBeNull();
    expect(said).toHaveBeenLastCalledWith(expect.stringMatching(/during leave$/));
    // "1" on the way to "1.5" is not kept as the weeks.
    await retype("First weeks at a higher rate", "1.5");
    expect(screen.getByText("Enter a whole number, such as 12.")).toBeOnTheScreen();
    expect(screen.getByText(words)).toBeOnTheScreen();
  });

  it("takes the employer's two runs, and statutory pay on top up to usual pay", async () => {
    await open(parentalLeavePlannerStates.employed);
    await retype("Weeks off", "4");
    expect(screen.queryByLabelText("First weeks at a higher rate")).toBeNull();
    await user.press(
      screen.getByRole("switch", { name: "My employer pays more than the statutory amount" }),
    );
    await retype("First weeks at a higher rate", "2");
    await retype("Share of usual pay for those weeks", "100");
    await retype("Weeks after that", "2");
    await retype("Share of usual pay after that", "50");
    expect(within(outcome()).getByText("Less than usual during leave")).toBeOnTheScreen();
    await user.press(screen.getByRole("switch", { name: /Statutory pay is added on top/ }));
    expect(within(outcome()).getByText("The same as usual during leave")).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Go to Savings goals" })).toBeOnTheScreen();
  });

  it("a self-employed person types their Maternity Allowance, with no employer pay to add", async () => {
    await open(parentalLeavePlannerStates.selfEmployed);
    expect(screen.queryByRole("switch")).toBeNull();
    // A blank amount is never £0.
    expect(
      within(outcome()).getByText("Enter the weekly allowance to see an estimate."),
    ).toBeOnTheScreen();
    await retype("Maternity Allowance a week", "140");
    // 31 days at £20, in January, March, May, July and August.
    expect(within(screen.getByTestId("parental-leave-months")).getAllByText("£620")).toHaveLength(
      5,
    );
  });

  it("says when every month is before tax", async () => {
    await open(parentalLeavePlannerStates.beforeTax);
    expect(
      screen.getByText(/so every month is shown before tax, usual pay included\.$/),
    ).toBeOnTheScreen();
  });

  it("says so when leave brings in more than usual", async () => {
    await open(parentalLeavePlannerStates.selfEmployed);
    await retype("Maternity Allowance a week", "900");
    expect(within(outcome()).getByText("More than usual during leave")).toBeOnTheScreen();
  });

  it("starts again when the person becomes self-employed with the section open", async () => {
    await open(parentalLeavePlannerStates.employed);
    await retype("Weeks off", "20");
    await screen.rerender(
      <ThemeProvider scheme="light">
        <ParentalLeavePlanner {...parentalLeavePlannerStates.selfEmployed} />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText("Weeks off")).toHaveDisplayValue("39");
    expect(
      within(outcome()).getByText("Enter the weekly allowance to see an estimate."),
    ).toBeOnTheScreen();
  });

  it("says beside the headline, above the months, that Flump does not check who qualifies", async () => {
    await open(parentalLeavePlannerStates.employed);
    const drawn = JSON.stringify(screen.toJSON());
    const at = [
      "Less than usual during leave",
      "Flump does not check whether you qualify.",
      "Estimated take-home pay by month",
    ].map((words) => drawn.indexOf(words));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it("opens Savings for a goal, only while goals are open to the person", async () => {
    const onOpenSavings = jest.fn();
    await open({ ...parentalLeavePlannerStates.employed, onOpenSavings });
    await user.press(screen.getByRole("link", { name: "Go to Savings goals" }));
    expect(onOpenSavings).toHaveBeenCalledTimes(1);
  });

  it("leaves the goals link out while they are not", async () => {
    await open(parentalLeavePlannerStates.noGoals);
    expect(screen.queryByRole("link", { name: "Go to Savings goals" })).toBeNull();
  });

  it("holds at double text size", async () => {
    await expectHoldsAtDoubleText(
      <ParentalLeavePlanner {...parentalLeavePlannerStates.employed} />,
    );
  });
});
