import { fireEvent, render, screen } from "@testing-library/react-native";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { expectStampLeavesRoom } from "../../testing/stampAtLargeText";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PensionDetails } from "./PensionDetails";
import type { PensionDetailsProps } from "./PensionDetails";
import { pensionDetailsStates } from "./PensionDetails.states";

const draw = (props: PensionDetailsProps) =>
  render(
    <ThemeProvider scheme="light">
      <PensionDetails {...props} />
    </ThemeProvider>,
  );

const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
};

/** The form on a page this wide, or on a phone (null). */
const formAt = (width: number | null) => (
  <AtPageWidth width={width}>
    <PensionDetails {...pensionDetailsStates.editing} />
  </AtPageWidth>
);

describe("PensionDetails", () => {
  it("its stamp stops growing at large text, so the heading has the room", async () => {
    await expectStampLeavesRoom(
      <PensionDetails {...pensionDetailsStates.owner} />,
      "pension-details-tile",
    );
  });

  it("web's heading and sentence with the sky tile, the salary and contributions in view with no button", async () => {
    await draw(pensionDetailsStates.owner);
    expect(screen.getByRole("header", { name: "Your pots" })).toBeOnTheScreen();
    expect(
      screen.getByText("What is paid straight into each pot, then what goes in from your salary."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Salary and contributions" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Salary, £58,000 a year")).toBeOnTheScreen();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("while editing, the form takes the place of the facts and their heading", async () => {
    await draw(pensionDetailsStates.editing);
    expect(screen.getByTestId("pension-details-form")).toBeOnTheScreen();
    expect(screen.queryByRole("header", { name: "Salary and contributions" })).toBeNull();
    expect(screen.queryByTestId("pension-details-salary")).toBeNull();
  });

  it("the home owner's facts, each rate with its pounds a month", async () => {
    await draw(pensionDetailsStates.owner);
    expect(screen.getByLabelText("Salary, £58,000 a year")).toBeOnTheScreen();
    // 58,000 x 8% / 12 = 386.67, about £387; 58,000 x 5% / 12 = 241.67, about £242.
    expect(screen.getByLabelText("You pay, 8% of salary, about £387 a month")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Employer pays, 5% of salary, about £242 a month"),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Method, No salary sacrifice")).toBeOnTheScreen();
    expect(screen.queryByTestId("pension-details-rates-note")).toBeNull();
    expect(textStyle(screen.getByText("£58,000 a year").props.style).fontVariant).toEqual([
      "tabular-nums",
    ]);
  });

  it("nothing answered: Not set, never 0 or a stand-in rate, and the rates note", async () => {
    await draw(pensionDetailsStates.unanswered);
    expect(screen.getByLabelText("You pay, Not set")).toBeOnTheScreen();
    expect(screen.getByLabelText("Employer pays, Not set")).toBeOnTheScreen();
    expect(screen.getByLabelText("Method, Not set")).toBeOnTheScreen();
    expect(
      screen.getByText("Add your rates from your payslip to see what goes in each month."),
    ).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain("0% of salary");
  });

  it("no salary: the salary is Not set and the rates have no pounds beside them", async () => {
    await draw({ ...pensionDetailsStates.owner, hasSalary: false, annualSalary: 0 });
    expect(screen.getByLabelText("Salary, Not set")).toBeOnTheScreen();
    expect(screen.getByLabelText("You pay, 8% of salary")).toBeOnTheScreen();
  });

  it("salary sacrifice with the employer's National Insurance, in web's words", async () => {
    await draw(pensionDetailsStates.sacrificeNi);
    expect(
      screen.getByLabelText(
        "Method, Salary sacrifice with your employer's National Insurance added",
      ),
    ).toBeOnTheScreen();
  });

  it("Edit, named as web's, asks the screen to open the form", async () => {
    const onEditingChange = jest.fn();
    await draw({ ...pensionDetailsStates.owner, onEditingChange });
    expect(screen.getByRole("button", { name: "Edit salary and contributions" })).toBeOnTheScreen();
    await press("pension-details-edit");
    expect(onEditingChange).toHaveBeenCalledWith(true);
  });

  it("offline there is no Edit, and no form even when asked", async () => {
    await draw({ ...pensionDetailsStates.offline, editing: true });
    expect(screen.queryByTestId("pension-details-form")).toBeNull();
    expect(screen.queryByTestId("pension-details-edit")).toBeNull();
  });

  it("offline with edits kept, the form says the save is kept on the phone; online it does not", async () => {
    await draw(pensionDetailsStates.savesLater);
    expect(screen.getByTestId("pension-details-form-later")).toHaveTextContent(
      "You are offline. Saving keeps this change on your phone and sends it when you reconnect.",
    );
    await screen.unmount();
    await draw(pensionDetailsStates.editing);
    expect(screen.queryByTestId("pension-details-form-later")).toBeNull();
  });

  it("the form starts from the saved figures and sends what was typed, the method unchanged", async () => {
    const onSave = jest.fn().mockResolvedValue("saved");
    const onEditingChange = jest.fn();
    await draw({ ...pensionDetailsStates.editing, onSave, onEditingChange });
    // The pounds beside each rate come from the salary in the form: 58,000 x 8% / 12 = 386.67.
    expect(screen.getByText("About £387 a month")).toBeOnTheScreen();
    await type("pension-details-form-employee", "5.5");
    await type("pension-details-form-employer", "");
    await press("pension-details-form-save");
    expect(onSave).toHaveBeenCalledWith({
      annualSalary: 58_000,
      employeePercent: 5.5,
      employerPercent: null,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
      methodChanged: false,
    });
    expect(onEditingChange).toHaveBeenCalledWith(false);
  });

  it("turning salary sacrifice on marks the method changed; off takes the National Insurance off", async () => {
    const onSave = jest.fn().mockResolvedValue("saved");
    await draw({ ...pensionDetailsStates.editing, onSave });
    expect(
      screen.getByRole("switch", { name: "Employer adds its National Insurance" }),
    ).toBeDisabled();
    expect(screen.getByText("Only with salary sacrifice")).toBeOnTheScreen();
    await press("pension-details-form-sacrifice");
    await press("pension-details-form-employer-ni");
    await press("pension-details-form-save");
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isSalarySacrifice: true,
        isSalarySacrificeEmployerNi: true,
        methodChanged: true,
      }),
    );
    await press("pension-details-form-sacrifice");
    await press("pension-details-form-save");
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ isSalarySacrifice: false, isSalarySacrificeEmployerNi: false }),
    );
  });

  it("a rate above 100 is refused under its field and nothing is sent", async () => {
    const onSave = jest.fn();
    await draw({ ...pensionDetailsStates.editing, onSave });
    await type("pension-details-form-employer", "101");
    await press("pension-details-form-save");
    expect(screen.getByText("Enter a percentage from 0 to 100.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    // 100 itself is a rate the profile takes.
    await type("pension-details-form-employer", "100");
    await press("pension-details-form-save");
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("the salary check the screen gives decides the salary's error", async () => {
    const onSave = jest.fn();
    await draw({
      ...pensionDetailsStates.editing,
      onSave,
      checkSalary: (_value, text) => (text === "abc" ? "Enter an amount in pounds." : null),
    });
    await type("pension-details-form-salary", "abc");
    await press("pension-details-form-save");
    expect(screen.getByText("Enter an amount in pounds.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("a refused save keeps the form and says so; a conflict says the latest is loaded", async () => {
    const onSave = jest.fn().mockResolvedValueOnce("failed").mockResolvedValueOnce("conflict");
    const onEditingChange = jest.fn();
    await draw({ ...pensionDetailsStates.editing, onSave, onEditingChange });
    await press("pension-details-form-save");
    expect(screen.getByTestId("pension-details-form-alert")).toHaveTextContent(
      "We could not save that change. Nothing has changed. Try again.",
    );
    await press("pension-details-form-save");
    expect(screen.getByTestId("pension-details-form-alert")).toHaveTextContent(
      /changed somewhere else/,
    );
    expect(onEditingChange).not.toHaveBeenCalled();
  });

  it("Cancel closes the form without saving", async () => {
    const onSave = jest.fn();
    const onEditingChange = jest.fn();
    await draw({ ...pensionDetailsStates.editing, onSave, onEditingChange });
    await press("pension-details-form-cancel");
    expect(onEditingChange).toHaveBeenCalledWith(false);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("the form's fields three across on a wide page, the switches under them, as web's editGrid; one tree", async () => {
    const { rerender } = await render(formAt(null));
    // A phone: one under another, 16 apart, as before.
    expect(styleOf("pension-details-form-fields")).toEqual({ gap: 16 });
    expect(styleOf("pension-details-form-salary-cell")).toEqual({});
    const salary = screen.getByTestId("pension-details-form-salary");
    await fireEvent.changeText(salary, "41000");
    await rerender(formAt(1024));
    // Web's `gap: 12px` both ways: 12 down, and 6 either side of each cell across.
    expect(styleOf("pension-details-form-fields")).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      rowGap: 12,
      marginHorizontal: -6,
    });
    for (const id of ["salary", "employee", "employer"]) {
      expect(styleOf(`pension-details-form-${id}-cell`)).toEqual({
        width: `${100 / 3}%`,
        paddingHorizontal: 6,
      });
    }
    // The switches run the whole row (web's `gridColumn: 1 / -1`), still 16 apart.
    expect(styleOf("pension-details-form-method")).toEqual({
      width: "100%",
      paddingHorizontal: 6,
      gap: 16,
    });
    // Restyled, not drawn afresh: the typed salary stays.
    expect(screen.getByTestId("pension-details-form-salary")).toBe(salary);
    expect(salary).toHaveDisplayValue("41000");
    await rerender(formAt(null));
    expect(styleOf("pension-details-form-fields")).toEqual({ gap: 16 });
    expect(salary).toHaveDisplayValue("41000");
  });

  it.each(Object.entries(pensionDetailsStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PensionDetails {...props} />);
  });
});
