import { render, screen, userEvent } from "@testing-library/react-native";
import { paymentDetailsNote } from "../../copy/imports";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BusinessDetailsSheet } from "./BusinessDetailsSheet";
import type { BusinessDetailsSheetProps } from "./BusinessDetailsSheet";
import { businessDetailsSheetStates } from "./BusinessDetailsSheet.states";

const draw = (props: BusinessDetailsSheetProps) =>
  render(
    <ThemeProvider scheme="light">
      <BusinessDetailsSheet {...props} />
    </ThemeProvider>,
  );

describe("BusinessDetailsSheet", () => {
  it("says it in web's words: what changes, what to check and what undo can and cannot do", async () => {
    await draw(businessDetailsSheetStates.open);
    expect(screen.getByRole("header", { name: "Change your business details?" })).toBeOnTheScreen();
    expect(
      screen.getByText(
        "An AI connection proposed new business details. Once saved, every invoice, including ones already issued or sent, prints the new business name, email, address or VAT number.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Check each value before you save:")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "You can undo this for 30 days. Undo cannot recall invoices already printed or sent.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Change and save" })).toBeOnTheScreen();
  });

  it("shows each business detail now and after, and nothing else the change touches", async () => {
    await draw(businessDetailsSheetStates.open);
    expect(
      screen.getByTestId("business-details-sheet-s1-businessName").props.accessibilityLabel,
    ).toBe("Business name. Now: Marsh Web. After: Marsh Web Ltd.");
    // An empty value reads "Not set", as in web's table.
    expect(
      screen.getByTestId("business-details-sheet-s1-businessEmail").props.accessibilityLabel,
    ).toBe("Business email. Now: Not set. After: hello@example.test.");
    // The default hourly rate is not a detail every invoice prints.
    expect(screen.queryByTestId("business-details-sheet-s1-defaultHourlyRate")).toBeNull();
  });

  it("repeats the note when a staged value looks like bank details", async () => {
    await draw(businessDetailsSheetStates.looksLikeBankDetails);
    expect(screen.getByText(paymentDetailsNote(["businessAddress"]))).toBeOnTheScreen();
  });

  it("confirms from Change and save only, and cancels from Cancel", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await draw({ ...businessDetailsSheetStates.open, onConfirm, onCancel });
    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Change and save" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("shows Saving… while it saves and the error in the sheet that was confirmed", async () => {
    await draw(businessDetailsSheetStates.saving);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeOnTheScreen();
    await screen.unmount();
    await draw(businessDetailsSheetStates.failed);
    expect(screen.getByTestId("business-details-sheet-error")).toBeOnTheScreen();
  });

  it.each(Object.entries(businessDetailsSheetStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<BusinessDetailsSheet {...props} />);
    },
  );
});
