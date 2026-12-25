import { SAVE } from "@flump/copy/settings";
import { render, screen, userEvent } from "@testing-library/react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TaxPotCard } from "./TaxPotCard";
import type { TaxPotCardProps } from "./TaxPotCard";
import { taxPotCardStates } from "./TaxPotCard.states";

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const ui = (props: TaxPotCardProps) => (
  <ThemeProvider scheme="light">
    <TaxPotCard {...props} />
  </ThemeProvider>
);
async function choose(value: string) {
  await user().press(screen.getByTestId("tax-pot-account"));
  await user().press(screen.getByTestId(`tax-pot-account-option-${value}`));
}
const save = () => user().press(screen.getByRole("button", { name: "Save account" }));

describe("TaxPotCard", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("reads the monthly amount as an estimate, and each bill with what is counted", async () => {
    await render(ui(taxPotCardStates.partWay));
    // 3,650: 3,000 to the first bill, 650 to the second. 2,600 - 650 = 1,950 over 13 months = 150.
    expect(screen.getByTestId("tax-pot-monthly")).toHaveAccessibleName(
      "Monthly amount to reach the bills, Estimate, £150, £150 a month until 31 January 2028.",
    );
    expect(screen.getByTestId("tax-pot-bills-row-2025/26")).toHaveAccessibleName(
      "2025/26 estimated bill, £3,000, Due 31 January 2027. £3,000 counted from Savings pot.",
    );
    expect(screen.getByTestId("tax-pot-bills-row-2026/27")).toHaveAccessibleName(
      "2026/27 estimated bill, £2,600, Due 31 January 2028. £650 counted from Savings pot. £1,950 not yet in the pot, over 13 months.",
    );
    expect(screen.getByTestId("tax-pot-notes")).toHaveTextContent(
      /£1,500 on 31 January 2027 and £1,500 on 31 July 2027.*does not allow for these earlier dates/,
    );
    expect(screen.queryByTestId("tax-pot-save")).toBeNull();
  });

  it("reads each dated payment and what it is made of, with payments on account included", async () => {
    await render(ui(taxPotCardStates.withPayments));
    expect(screen.getByTestId("tax-pot-monthly")).toHaveAccessibleName(
      "Monthly amount to reach the payments, Estimate, £427, £427 a month until 31 January 2028, then £92 a month until 31 July 2028.",
    );
    const january = screen.getByTestId("tax-pot-bills-row-2028-01-31");
    expect(january).toHaveAccessibleName(/^Payment due 31 January 2028, £5,238, 2026\/27/);
    expect(january).toHaveAccessibleName(/First payment on account towards 2027\/28: £1,746/);
    expect(screen.getByTestId("tax-pot-covers-payments")).toBeChecked();
  });

  it("saves what the amount covers as it changes, and says so", async () => {
    const onSaveCovers = jest.fn().mockResolvedValue("saved");
    await render(ui({ ...taxPotCardStates.noEstimateYet, onSaveCovers }));
    await user().press(screen.getByTestId("tax-pot-covers-payments"));
    expect(onSaveCovers.mock.calls).toEqual([[true]]);
    expect(screen.getByTestId("tax-pot-toast")).toHaveTextContent("Tax pot payments saved");
  });

  it.each([
    ["failed", "We could not save what your tax pot covers. Nothing has changed. Try again."],
    ["conflict", SAVE.conflict],
  ] as const)("says why when what it covers is not saved: %s", async (result, message) => {
    const onSaveCovers = jest.fn().mockResolvedValue(result);
    await render(ui({ ...taxPotCardStates.withPayments, onSaveCovers }));
    await user().press(screen.getByTestId("tax-pot-covers-bills"));
    expect(onSaveCovers.mock.calls).toEqual([[false]]);
    expect(screen.getByTestId("tax-pot-covers-error")).toHaveTextContent(message);
    expect(screen.queryByTestId("tax-pot-toast")).toBeNull();
  });

  it("says plainly when the account reaches every bill", async () => {
    await render(ui(taxPotCardStates.covered));
    expect(screen.getByTestId("tax-pot-monthly")).toHaveAccessibleName(
      "Monthly amount to reach the bills, Estimate, £0, The counted balance of Savings pot is at or above the estimated bills shown here.",
    );
  });

  it("keeps what else the figures rest on closed until asked for", async () => {
    await render(ui(taxPotCardStates.partWay));
    expect(screen.queryByText(/whole balance/)).toBeNull();
    await user().press(screen.getByRole("button", { name: "About these figures" }));
    expect(screen.getByText(/^Flump counts the whole balance of Savings pot/)).toBeOnTheScreen();
    expect(
      screen.getByText(/^The estimate for the 2026 to 2027 tax year counts monthly/),
    ).toBeOnTheScreen();
  });

  it("keeps the picker with no estimate, and shows no amount at all", async () => {
    await render(ui(taxPotCardStates.noEstimateYet));
    expect(screen.getByTestId("tax-pot-account")).toBeOnTheScreen();
    expect(screen.queryByTestId("tax-pot-monthly")).toBeNull();
    expect(screen.queryByTestId("tax-pot-bills")).toBeNull();
    expect(screen.queryByText(/£/)).toBeNull();
    expect(
      screen.getByText("There is no estimate for the 2026 to 2027 tax year yet."),
    ).toBeOnTheScreen();
  });

  it("says there is nothing to choose when no account can be a tax pot", async () => {
    await render(ui(taxPotCardStates.noChoices));
    expect(screen.getByTestId("tax-pot-no-choices")).toHaveTextContent(
      "No current or savings account in Accounts can be chosen. Closed accounts, accounts in another currency, a child's money, Junior ISAs and Lifetime ISAs are left out.",
    );
    expect(screen.queryByTestId("tax-pot-account")).toBeNull();
  });

  it("saves on Save only, then says so", async () => {
    const onSave = jest.fn().mockResolvedValue("saved");
    await render(ui({ ...taxPotCardStates.noAccountChosen, onSave }));
    await choose("saver");
    expect(onSave).not.toHaveBeenCalled();
    await save();
    expect(onSave.mock.calls).toEqual([["saver"]]);
    expect(screen.getByTestId("tax-pot-toast")).toHaveTextContent("Tax pot account saved");
  });

  it("saves no account as null, from a button that says so", async () => {
    const onSave = jest.fn().mockResolvedValue("saved");
    await render(ui({ ...taxPotCardStates.partWay, onSave }));
    await choose("");
    await user().press(screen.getByRole("button", { name: "Remove as tax pot" }));
    expect(onSave.mock.calls).toEqual([[null]]);
    expect(screen.getByTestId("tax-pot-toast")).toHaveTextContent("Tax pot account removed");
  });

  it("says a choice kept on the phone is sent later, never that it is saved", async () => {
    const onSave = jest.fn().mockResolvedValue("kept");
    await render(ui({ ...taxPotCardStates.noAccountChosen, notSent: "Not sent yet", onSave }));
    expect(screen.getByTestId("tax-pot-not-sent")).toHaveTextContent("Not sent yet");
    await choose("current");
    await save();
    expect(screen.getByTestId("tax-pot-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
  });

  it.each([
    ["failed", "We could not save your tax pot account. Nothing has changed. Try again."],
    ["conflict", SAVE.conflict],
  ] as const)("keeps the choice when the save is %s, and says why", async (result, message) => {
    const onSave = jest.fn().mockResolvedValue(result);
    await render(ui({ ...taxPotCardStates.noAccountChosen, onSave }));
    await choose("saver");
    await save();
    expect(screen.getByTestId("tax-pot-error")).toHaveTextContent(message);
    expect(screen.queryByTestId("tax-pot-toast")).toBeNull();
    expect(screen.getByRole("button", { name: "Save account" })).toBeEnabled();
    await choose("current");
    expect(screen.queryByTestId("tax-pot-error")).toBeNull();
  });

  it("follows an account saved elsewhere, but keeps a choice not saved yet", async () => {
    const { rerender } = await render(ui(taxPotCardStates.noAccountChosen));
    await rerender(ui(taxPotCardStates.partWay));
    expect(screen.getByTestId("tax-pot-account")).toHaveTextContent(/Savings pot/);
    await choose("current");
    await rerender(ui(taxPotCardStates.noAccountChosen));
    expect(screen.getByTestId("tax-pot-account")).toHaveTextContent(/Everyday account/);
    expect(screen.getByTestId("tax-pot-save")).toBeOnTheScreen();
    // The account waiting to be saved is gone: nothing is left to save.
    await rerender(ui(taxPotCardStates.noChoices));
    expect(screen.queryByTestId("tax-pot-save")).toBeNull();
  });

  it("goes back to the saved account when the one waiting to be saved is gone", async () => {
    const { rerender } = await render(ui(taxPotCardStates.partWay));
    await choose("current");
    const { pot } = taxPotCardStates.partWay;
    await rerender(
      ui({ ...taxPotCardStates.partWay, pot: { ...pot, choices: pot.choices.slice(0, 1) } }),
    );
    expect(screen.getByTestId("tax-pot-account")).toHaveTextContent(/Savings pot/);
    expect(screen.queryByTestId("tax-pot-save")).toBeNull();
  });
});
