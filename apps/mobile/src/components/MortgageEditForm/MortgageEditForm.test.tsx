import { FIX_FIELDS } from "@flump/copy/accountForms";
import { render, screen, userEvent } from "@testing-library/react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MortgageEditForm } from "./MortgageEditForm";
import type { MortgageEditFormProps } from "./MortgageEditForm";
import { mortgageEditFormStates as states } from "./MortgageEditForm.states";

const draw = (props: MortgageEditFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <MortgageEditForm {...props} />
    </ThemeProvider>,
  );

const user = () => userEvent.setup();
const field = (id: string) => screen.getByTestId(`mortgage-edit-${id}`);
const retype = async (id: string, text: string) => {
  await user().clear(field(id));
  if (text) {
    await user().type(field(id), text);
  }
};
const save = () => user().press(field("save"));

describe("MortgageEditForm", () => {
  it("a home's: web's title and fields, with the saved figures", async () => {
    await draw(states.home);
    expect(screen.getByRole("header", { name: "Edit your mortgage details" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Remaining balance")).toHaveDisplayValue("186,000");
    expect(screen.getByLabelText("Interest rate")).toHaveDisplayValue("4.5");
    expect(screen.getByLabelText("Years left")).toHaveDisplayValue("18");
    expect(screen.getByLabelText("Months")).toHaveDisplayValue("2");
    expect(screen.getByText("Fixed rate end date (optional)")).toBeOnTheScreen();
    expect(screen.getByLabelText("Monthly payment")).toHaveDisplayValue("1,250");
    expect(screen.getByLabelText("What your home is worth")).toHaveDisplayValue("310,000");
    // 310,000 - 186,000 = 124,000.
    expect(field("equity-value")).toHaveTextContent("£124,000");
    expect(screen.getByRole("radio", { name: "Repayment" })).toBeChecked();
    expect(screen.queryByTestId("mortgage-edit-estimate")).toBeNull();
    expect(screen.queryByTestId("mortgage-edit-property")).toBeNull();
  });

  it("a buy to let's: its own title, and no term, fixed rate or payment", async () => {
    await draw(states.buyToLet);
    expect(screen.getByRole("header", { name: "Edit your buy to let mortgage" })).toBeOnTheScreen();
    expect(screen.getByLabelText("What the property is worth")).toHaveDisplayValue("230,000");
    expect(screen.getByRole("radio", { name: "Interest-only" })).toBeChecked();
    for (const id of ["years", "months", "fixed-rate", "payment", "estimate"]) {
      expect(screen.queryByTestId(`mortgage-edit-${id}`)).toBeNull();
    }
  });

  it("no payment typed: the estimate for the typed figures", async () => {
    await draw(states.noPayment);
    // 186,000 at 4.5% over 218 months: 1,250.47 a month, shown £1,250.
    expect(field("estimate")).toHaveTextContent(/Monthly payment \(estimate\).*£1,250/);
    await user().press(screen.getByRole("radio", { name: "Interest-only" }));
    // 186,000 x 4.5% / 12 = 697.50.
    expect(field("estimate")).toHaveTextContent(/£69[78]/);
  });

  it("more than one possible property: a choice in place of the value", async () => {
    const onSave = jest.fn().mockResolvedValue(null);
    await draw({ ...states.chooseHome, onSave });
    expect(screen.queryByLabelText("What your home is worth")).toBeNull();
    expect(screen.queryByTestId("mortgage-edit-equity")).toBeNull();
    await user().press(field("property"));
    await user().press(field("property-option-p2"));
    await save();
    expect(onSave.mock.calls[0]?.[1]).toMatchObject({ propertyId: "p2" });
  });

  it("no property free: says so with nothing to choose", async () => {
    await draw(states.noneFree);
    expect(screen.queryByTestId("mortgage-edit-property")).toBeNull();
    expect(screen.queryByLabelText("What your home is worth")).toBeNull();
  });

  it("saves the figures typed beside those it opened with", async () => {
    const onSave = jest.fn().mockResolvedValue(null);
    await draw({ ...states.home, onSave });
    await retype("balance", "184000");
    await retype("home-value", "320000");
    await save();
    expect(onSave).toHaveBeenCalledTimes(1);
    const [opened, edit] = onSave.mock.calls[0] ?? [];
    expect(opened).toEqual(states.home.saved);
    expect(edit).toEqual({
      ...states.home.saved,
      mortgage: { ...states.home.saved.mortgage, balance: "184000" },
      homeValue: 320_000,
    });
  });

  it("a figure it cannot read is marked and nothing is saved", async () => {
    const onSave = jest.fn();
    const onAlert = jest.fn();
    await draw({ ...states.home, onSave, onAlert });
    await retype("balance", "abc");
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(onAlert).toHaveBeenCalledTimes(1);
    expect(field("alert")).toHaveTextContent(FIX_FIELDS);
    await retype("balance", "184000");
    expect(screen.queryByTestId("mortgage-edit-alert")).toBeNull();
  });

  it("what went wrong is said, and a mortgage already stored is not sent twice", async () => {
    const onSave = jest
      .fn()
      .mockResolvedValueOnce({ message: "Not all of it was saved.", mortgageStored: true })
      .mockResolvedValue(null);
    await draw({ ...states.home, onSave });
    await retype("balance", "184000");
    await retype("home-value", "320000");
    await save();
    expect(field("alert")).toHaveTextContent("Not all of it was saved.");
    expect(field("balance")).toHaveDisplayValue("184,000");
    await save();
    const [opened, edit] = onSave.mock.calls[1] ?? [];
    expect(opened.mortgage).toEqual(edit.mortgage);
    expect(opened.homeValue).toBe(310_000);
    expect(edit.homeValue).toBe(320_000);
  });

  it("choosing another mortgage and Cancel are the page's", async () => {
    const onSelectAccount = jest.fn();
    const onCancel = jest.fn();
    await draw({
      ...states.home,
      accounts: [...states.home.accounts, { value: "m2", label: "Second charge (£30,000)" }],
      onSelectAccount,
      onCancel,
    });
    await user().press(field("account"));
    await user().press(field("account-option-m2"));
    expect(onSelectAccount).toHaveBeenCalledWith("m2");
    await user().press(field("cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("offline: Save waits for a connection, or keeps the change here", async () => {
    const onSave = jest.fn().mockResolvedValue(null);
    await draw({ ...states.offline, onSave });
    expect(field("offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
    expect(field("save")).toBeDisabled();
    await save();
    expect(onSave).not.toHaveBeenCalled();
    await screen.unmount();
    await draw({ ...states.savesLater, onSave });
    expect(field("later")).toHaveTextContent(OFFLINE_EDITS.formNote);
    await save();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<MortgageEditForm {...props} />);
  });
});
