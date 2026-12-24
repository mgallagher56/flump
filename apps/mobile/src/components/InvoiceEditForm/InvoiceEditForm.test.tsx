import { INVOICE_REFUSALS, INVOICING_FIELD_MESSAGES } from "@flump/finance-engine/invoicing";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { InvoiceEditForm } from "./InvoiceEditForm";
import type { InvoiceEditFormProps } from "./InvoiceEditForm";
import { invoiceEditFormStates } from "./InvoiceEditForm.states";

async function renderForm(props: InvoiceEditFormProps) {
  await render(
    <ThemeProvider scheme="light">
      <InvoiceEditForm {...props} />
    </ThemeProvider>,
  );
}

describe("InvoiceEditForm", () => {
  beforeEach(() => jest.useRealTimers());

  it("starts from the saved draft, with an empty VAT rate for no VAT", async () => {
    await renderForm(invoiceEditFormStates.noVat);
    expect(screen.getByText("Edit draft INV-0001")).toBeOnTheScreen();
    expect(screen.getByTestId("invoice-edit-form-client-name").props.value).toBe("Draft Client Co");
    expect(screen.getByTestId("invoice-edit-form-vat-rate").props.value).toBe("");
    expect(screen.getByTestId("invoice-edit-form-notes").props.value).toBe("");
    expect(screen.getByText("Leave empty for no VAT.")).toBeOnTheScreen();
  });

  it("sends the engine's body: a cleared VAT rate is null and blank notes are null", async () => {
    const onSave = jest.fn();
    await renderForm({ ...invoiceEditFormStates.withVatAndNotes, onSave });
    const user = userEvent.setup();
    expect(screen.getByTestId("invoice-edit-form-vat-rate").props.value).toBe("20");
    await user.clear(screen.getByTestId("invoice-edit-form-vat-rate"));
    await user.clear(screen.getByTestId("invoice-edit-form-notes"));
    await user.press(screen.getByTestId("invoice-edit-form-submit"));
    expect(onSave).toHaveBeenCalledWith({
      clientName: "Albion Retail",
      vatRatePct: null,
      notes: null,
    });
  });

  it("sends a changed number, and refuses one another invoice has", async () => {
    const onSave = jest.fn();
    await renderForm({ ...invoiceEditFormStates.noVat, onSave });
    const user = userEvent.setup();
    const retype = async (text: string) => {
      await user.clear(screen.getByTestId("invoice-edit-form-number"));
      await user.type(screen.getByTestId("invoice-edit-form-number"), text);
      await user.press(screen.getByTestId("invoice-edit-form-submit"));
    };
    await retype("inv-0002");
    expect(screen.getByText(INVOICE_REFUSALS.numberTaken)).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await retype("2025-17");
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ invoiceNumber: "2025-17" }));
  });

  it("shows field lines and sends nothing for an empty client or a VAT rate over 100", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await renderForm({ ...invoiceEditFormStates.withVatAndNotes, onSave, onInvalid });
    const user = userEvent.setup();
    await user.clear(screen.getByTestId("invoice-edit-form-client-name"));
    await user.clear(screen.getByTestId("invoice-edit-form-vat-rate"));
    await user.type(screen.getByTestId("invoice-edit-form-vat-rate"), "101");
    await user.press(screen.getByTestId("invoice-edit-form-submit"));
    expect(onSave).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.clientNameMissing)).toBeOnTheScreen();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.vatRate)).toBeOnTheScreen();
    expect(screen.getByTestId("invoice-edit-form-vat-rate").props.value).toBe("101");
  });

  it("offline keeps what is typed and sends nothing", async () => {
    const onSave = jest.fn();
    await renderForm({ ...invoiceEditFormStates.offlineWithError, onSave });
    expect(screen.getByTestId("invoice-edit-form-offline")).toBeOnTheScreen();
    expect(screen.getByTestId("invoice-edit-form-vat-rate").props.value).toBe("17.5");
    await userEvent.setup().press(screen.getByTestId("invoice-edit-form-submit"));
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each(Object.entries(invoiceEditFormStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<InvoiceEditForm {...props} />);
  });
});
