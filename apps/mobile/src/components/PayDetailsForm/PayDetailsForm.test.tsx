import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PayDetailsForm } from "./PayDetailsForm";
import type { PayDetailsFormProps } from "./PayDetailsForm";
import { payDetailsFormStates } from "./PayDetailsForm.states";

const draw = (props: PayDetailsFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <PayDetailsForm {...props} />
    </ThemeProvider>,
  );

const user = () => userEvent.setup();
const SALARY = "Yearly salary before tax";
/** Sent with a change of pay: it began this month unless the person says. */
const BEGAN = { payPaidFrom: "2026-11", payCorrection: false };
const PENSION = "Your pension contribution (% of salary)";

describe("PayDetailsForm", () => {
  it("starts from the saved facts with web's labels and options", async () => {
    await draw(payDetailsFormStates.saved);
    expect(screen.getByLabelText(SALARY)).toHaveDisplayValue("32,000");
    expect(screen.getByLabelText(PENSION)).toHaveDisplayValue("5");
    for (const chosen of ["Employed", "England", "None", "No salary sacrifice"]) {
      expect(screen.getByRole("radio", { name: new RegExp(`^${chosen}`) })).toBeChecked();
    }
    expect(
      screen.getByRole("radio", {
        name: /^Not set \(England, Wales and Northern Ireland rates assumed\)/,
      }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: /^Plan 4 \(Scotland\)/ })).toBeOnTheScreen();
  });

  it("sends only the fields changed: a new salary alone", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    await user().clear(screen.getByLabelText(SALARY));
    await user().type(screen.getByLabelText(SALARY), "36000");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ annualSalary: 36_000, ...BEGAN });
  });

  it("asks when new pay began, and refuses a month before the pay it follows", async () => {
    const onSave = jest.fn();
    await draw({
      ...payDetailsFormStates.saved,
      payHistory: [{ id: "a", startMonth: "2026-04", current: true }],
      onSave,
    });
    const u = user();
    expect(screen.queryByText("When did this pay start?")).toBeNull();
    await u.clear(screen.getByLabelText(SALARY));
    await u.type(screen.getByLabelText(SALARY), "36000");
    expect(screen.getByText("When did this pay start?")).toBeOnTheScreen();
    await u.press(screen.getByTestId("pay-details-paid-from-month"));
    await u.press(screen.getByRole("radio", { name: "March" }));
    await u.press(screen.getByRole("button", { name: "Save details" }));
    expect(screen.getByText("Choose a month after your earlier pay began.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await u.press(screen.getByTestId("pay-details-paid-from-month"));
    await u.press(screen.getByRole("radio", { name: "September" }));
    await u.press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({
      annualSalary: 36_000,
      payPaidFrom: "2026-09",
      payCorrection: false,
    });
  });

  it("sends a mistake put right with no month, and offers that only over saved pay", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    await user().clear(screen.getByLabelText(SALARY));
    await user().type(screen.getByLabelText(SALARY), "36000");
    await user().press(screen.getByTestId("pay-details-mistake"));
    expect(screen.queryByText("When did this pay start?")).toBeNull();
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({ annualSalary: 36_000, payCorrection: true });
    await screen.unmount();
    await draw(payDetailsFormStates.notSet);
    await user().type(screen.getByLabelText(SALARY), "36000");
    expect(screen.getByText("When did this pay start?")).toBeOnTheScreen();
    expect(screen.queryByTestId("pay-details-mistake")).toBeNull();
  });

  it("sends how often pay arrives and shows the salary per pay day", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    await user().press(screen.getByRole("radio", { name: /^Every week/ }));
    // £32,000 / 52 = £615.38, shown in whole pounds as £615.
    expect(screen.getByText("£615 a week before tax")).toBeOnTheScreen();
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({ payFrequency: "weekly", paidTwiceAMonth: false });
  });

  it("sends hourly pay as the basis, rate and hours together, with the salary they set", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    await user().press(screen.getByRole("radio", { name: /^Hour/ }));
    expect(screen.queryByLabelText(SALARY)).toBeNull();
    await user().type(screen.getByLabelText("Hourly rate before tax"), "12.50");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(
      screen.getByText("Enter your hourly rate and your usual hours a week."),
    ).toBeOnTheScreen();
    await user().type(screen.getByLabelText("Usual hours a week"), "30");
    // £12.50 x 30 hours x 52 = £19,500 a year.
    expect(
      screen.getByText(
        "£19,500 a year before tax, with these hours every week of the year, paid holiday included.",
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      annualSalary: 19_500,
      ...BEGAN,
    });
  });

  it("with an hours log, works the salary out from the logged average, as the server does", async () => {
    const onSave = jest.fn();
    await draw({
      ...payDetailsFormStates.saved,
      initial: { ...payDetailsFormStates.saved.initial, loggedHoursAWeek: 25 },
      onSave,
    });
    await user().press(screen.getByRole("radio", { name: /^Hour/ }));
    await user().type(screen.getByLabelText("Hourly rate before tax"), "12.50");
    await user().type(screen.getByLabelText("Usual hours a week"), "30");
    // £12.50 x 25 logged hours x 52 = £16,250 (the usual 30 hours would be £19,500).
    expect(
      screen.getByText(
        "£16,250 a year before tax, with the average hours you logged every week of the year, paid holiday included.",
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      annualSalary: 16_250,
      ...BEGAN,
    });
  });

  it("refuses hours past a whole week", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.hourlyWeekly, onSave });
    // £19,500 / 52 = £375 a week.
    expect(
      screen.getByText(
        "£19,500 a year before tax, with these hours every week of the year, paid holiday included. That is £375 a week.",
      ),
    ).toBeOnTheScreen();
    await user().clear(screen.getByLabelText("Usual hours a week"));
    await user().type(screen.getByLabelText("Usual hours a week"), "169");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Enter usual hours a week between 0 and 168.")).toBeOnTheScreen();
  });

  it("sends an amount per pay day with its frequency and the salary they give", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    await user().press(screen.getByRole("radio", { name: /^Every 2 weeks/ }));
    await user().press(screen.getByRole("radio", { name: /^Pay day/ }));
    expect(screen.queryByLabelText(SALARY)).toBeNull();
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Enter your pay before tax for one pay day.")).toBeOnTheScreen();
    // The field names its error too while it shows.
    await user().type(screen.getByLabelText(/^Pay every 2 weeks, before tax/), "1100");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({
      payBasis: "salary",
      payFrequency: "fortnightly",
      paidTwiceAMonth: false,
      payDayAmount: 1100,
      // £1,100 x 26 = £28,600.
      annualSalary: 28_600,
      ...BEGAN,
    });
  });

  it("a saved amount moves its yearly pay with the frequency", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.perPayDay, onSave });
    expect(screen.getByLabelText("Pay each week, before tax")).toHaveDisplayValue("520");
    await user().press(screen.getByRole("radio", { name: /^Every 4 weeks/ }));
    // £520 x 13 = £6,760.
    expect(
      screen.getByText(
        "Your pay before tax, pension and salary sacrifice are taken off, not what reaches your bank account. £6,760 a year before tax, from 13 pay days.",
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({
      payBasis: "salary",
      payFrequency: "four-weekly",
      paidTwiceAMonth: false,
      payDayAmount: 520,
      annualSalary: 6760,
      ...BEGAN,
    });
  });

  it("sends pay twice a month as monthly pay with its own answer, over 24 pay days", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.perPayDay, onSave });
    await user().press(screen.getByRole("radio", { name: /^Twice a month/ }));
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({
      payBasis: "salary",
      payFrequency: "monthly",
      paidTwiceAMonth: true,
      payDayAmount: 520,
      // £520 x 24 = £12,480.
      annualSalary: 12_480,
      ...BEGAN,
    });
  });

  it("says pay twice a month has ended when it goes back to monthly", async () => {
    const onSave = jest.fn();
    const { initial } = payDetailsFormStates.saved;
    await draw({
      ...payDetailsFormStates.saved,
      initial: { ...initial, payFrequency: "twice-monthly" },
      onSave,
    });
    await user().press(screen.getByRole("radio", { name: /^Every month/ }));
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({ payFrequency: "monthly", paidTwiceAMonth: false });
  });

  it("goes back to a yearly salary from an amount per pay day, clearing the amount", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.perPayDay, onSave });
    await user().press(screen.getByRole("radio", { name: /^Year/ }));
    expect(screen.getByLabelText(SALARY)).toHaveDisplayValue("27,040");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({ payBasis: "salary", payDayAmount: null });
  });

  it("an amount below zero sends nothing", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.perPayDay, onSave });
    await user().clear(screen.getByLabelText("Pay each week, before tax"));
    await user().type(screen.getByLabelText("Pay each week, before tax"), "-5");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("goes back to a yearly salary, sending the basis and keeping the saved salary", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.hourlyWeekly, onSave });
    await user().press(screen.getByRole("radio", { name: /^Year/ }));
    expect(screen.getByLabelText(SALARY)).toHaveDisplayValue("19,500");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({ payBasis: "salary", ...BEGAN });
  });

  it("each choice in the contract's words: region, plan, employment and the method", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.notSet, onSave });
    await user().press(screen.getByRole("radio", { name: /^Scotland/ }));
    await user().press(screen.getByRole("radio", { name: /^Plan 2/ }));
    await user().press(screen.getByRole("radio", { name: /^Self-employed/ }));
    await user().press(screen.getByRole("radio", { name: /^Salary sacrifice/ }));
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({
      taxRegion: "SCOTLAND",
      studentLoanPlans: ["PLAN_2"],
      employmentType: "self-employed",
      isSalarySacrifice: true,
    });
  });

  it("Not set goes back to null; None is an empty plan list; no sacrifice clears the employer's NI", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    await user().press(screen.getByRole("radio", { name: /^Not set \(England/ }));
    await user().press(screen.getByRole("radio", { name: /^Not set \(no loan assumed\)/ }));
    await user().press(screen.getByRole("radio", { name: /^Salary sacrifice/ }));
    await user().press(screen.getByRole("radio", { name: /^No salary sacrifice/ }));
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({
      taxRegion: null,
      studentLoanPlans: null,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
    });
  });

  it("several saved plans are one option, kept unless one is picked", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.twoPlans, onSave });
    expect(screen.getByRole("radio", { name: /^Plan 1 and Postgraduate loan/ })).toBeChecked();
    await user().press(screen.getByRole("radio", { name: /^Plan 5/ }));
    await user().press(screen.getByRole("radio", { name: /^Plan 1 and Postgraduate loan/ }));
    await user().press(screen.getByRole("button", { name: "Save details" }));
    // Back on the saved pair, nothing is sent and the sheet closes as on Cancel.
    expect(onSave).not.toHaveBeenCalled();
  });

  it("a saved pension rate emptied keeps its saved value; a new one is sent", async () => {
    const onSave = jest.fn();
    const onCancel = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave, onCancel });
    await user().clear(screen.getByLabelText(PENSION));
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user().type(screen.getByLabelText(PENSION), "8");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({ pensionPercent: 8 });
  });

  it("a saved rate with 4 decimal places shows whole and edits to 4 places, as the contract keeps", async () => {
    const onSave = jest.fn();
    await draw({
      ...payDetailsFormStates.saved,
      initial: { ...payDetailsFormStates.saved.initial, pensionPercent: 3.2206 },
      onSave,
    });
    expect(screen.getByLabelText(PENSION)).toHaveDisplayValue("3.2206");
    await user().clear(screen.getByLabelText(PENSION));
    await user().type(screen.getByLabelText(PENSION), "3.2207");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(screen.queryByText("Enter a percentage from 0 to 100.")).toBeNull();
    expect(onSave).toHaveBeenCalledWith({ pensionPercent: 3.2207 });
  });

  it("pounds a month are saved as the percentage of the salary they come to", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    // 5% of £32,000 is £1,600 a year, £133.33 a month.
    expect(screen.getByText("About £133 a month")).toBeOnTheScreen();
    await user().press(screen.getByRole("radio", { name: /^£ a month/ }));
    const field = screen.getByLabelText(/^Your pension contribution \(£ a month\)/);
    expect(field).toHaveDisplayValue("133.33");
    await user().clear(field);
    await user().type(field, "200");
    // £200 x 12 = £2,400, which is 7.5% of £32,000.
    expect(screen.getByText("7.5% of salary")).toBeOnTheScreen();
    await user().press(screen.getByTestId("pay-details-save"));
    expect(onSave).toHaveBeenCalledWith({ pensionPercent: 7.5 });
  });

  it("looking at the pounds changes nothing, and typed pounds carry back to the percentage", async () => {
    const onSave = jest.fn();
    const onCancel = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave, onCancel });
    await user().press(screen.getByRole("radio", { name: /^£ a month/ }));
    await user().press(screen.getByTestId("pay-details-save"));
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user().clear(screen.getByTestId("pay-details-pension-monthly"));
    await user().type(screen.getByTestId("pay-details-pension-monthly"), "200");
    await user().press(screen.getByRole("radio", { name: /^% of salary/ }));
    expect(screen.getByTestId("pay-details-pension")).toHaveDisplayValue("7.5");
  });

  it("a salary changed after the pounds keeps the pounds and moves the percentage", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    await user().press(screen.getByRole("radio", { name: /^£ a month/ }));
    await user().clear(screen.getByTestId("pay-details-pension-monthly"));
    await user().type(screen.getByTestId("pay-details-pension-monthly"), "200");
    await user().clear(screen.getByTestId("pay-details-salary"));
    await user().type(screen.getByTestId("pay-details-salary"), "48000");
    await user().press(screen.getByTestId("pay-details-save"));
    // £2,400 a year is 5% of £48,000.
    expect(onSave).toHaveBeenCalledWith({ ...BEGAN, annualSalary: 48_000, pensionPercent: 5 });
  });

  it("pounds past a month's pay say what to fix and send nothing", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    await user().press(screen.getByRole("radio", { name: /^£ a month/ }));
    await user().clear(screen.getByTestId("pay-details-pension-monthly"));
    // £32,000 / 12 = £2,666.67.
    await user().type(screen.getByTestId("pay-details-pension-monthly"), "2700");
    await user().press(screen.getByTestId("pay-details-save"));
    expect(
      screen.getByText("Enter an amount up to your pay for a month, before tax."),
    ).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("with no salary only the percentage can be typed, and one line says why", async () => {
    await draw(payDetailsFormStates.notSet);
    expect(screen.getByText("Add your salary to enter pounds a month.")).toBeOnTheScreen();
    expect(screen.getByTestId("pay-details-pension-unit-monthly")).toBeDisabled();
  });

  it("a rate over 100 or a salary below zero says what to fix and sends nothing", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.saved, onSave });
    await user().clear(screen.getByTestId("pay-details-pension"));
    await user().type(screen.getByTestId("pay-details-pension"), "101");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(screen.getByText("Enter a percentage from 0 to 100.")).toBeOnTheScreen();
    // The control says its error with its name, as every form field does.
    expect(
      screen.getByLabelText(`${PENSION}. Enter a percentage from 0 to 100.`),
    ).toBeOnTheScreen();
    await user().clear(screen.getByTestId("pay-details-pension"));
    await user().type(screen.getByTestId("pay-details-pension"), "100");
    await user().clear(screen.getByTestId("pay-details-salary"));
    await user().type(screen.getByTestId("pay-details-salary"), "-5");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(screen.queryByText("Enter a percentage from 0 to 100.")).toBeNull();
    const belowZero = "This amount cannot be below £0. Enter it without a minus sign.";
    expect(screen.getByText(belowZero)).toBeOnTheScreen();
    expect(screen.getByLabelText(`${SALARY}. ${belowZero}`)).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("offline: what was typed stays, Save is off and says why", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.offline, onSave });
    expect(screen.getByTestId("pay-details-offline")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Save details" })).toBeDisabled();
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("offline on a phone that keeps changes: Save works and one line says the change is kept here", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.savesLater, onSave });
    expect(screen.getByTestId("pay-details-later")).toHaveTextContent(
      "You are offline. Saving keeps this change on your phone and sends it when you reconnect.",
    );
    expect(screen.queryByTestId("pay-details-offline")).toBeNull();
    const salary = screen.getByLabelText(SALARY);
    await user().clear(salary);
    await user().type(salary, "33000");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({ annualSalary: 33_000, ...BEGAN });
  });

  it("says where the year of birth and the employer's contribution are, with the links", async () => {
    const onPress = jest.fn();
    await draw({
      ...payDetailsFormStates.saved,
      elsewhere: [{ label: "Open Your pension", onPress }],
    });
    expect(
      screen.getByText(
        "Your employer's pension contribution is on Your pension. Your year of birth is on Profile.",
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole("link", { name: "Open Your pension" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(payDetailsFormStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<PayDetailsForm {...props} />);
  });
});

describe("PayDetailsForm outside the UK", () => {
  it("asks for take-home pay and the job alone, and sends only what changed", async () => {
    const onSave = jest.fn();
    await draw({ ...payDetailsFormStates.outsideUk, onSave });
    for (const field of ["frequency", "basis", "salary", "region", "student-loan", "pension"]) {
      expect(screen.queryByTestId(`pay-details-${field}`)).toBeNull();
    }
    await user().type(screen.getByLabelText("Monthly take-home pay"), "2700");
    await user().press(screen.getByRole("button", { name: "Save details" }));
    expect(onSave).toHaveBeenCalledWith({ monthlyTakeHome: 2700, ...BEGAN });
  });
});
