import { INVOICING_FIELD_MESSAGES } from "@flump/finance-engine/invoicing";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import type { DraftInvoiceFormProps } from "./DraftInvoiceForm";
import { DraftInvoiceForm } from "./DraftInvoiceForm";
import { draftInvoiceFormStates } from "./DraftInvoiceForm.states";

async function renderForm(props: DraftInvoiceFormProps) {
  await render(
    <ThemeProvider scheme="light">
      <DraftInvoiceForm {...props} />
    </ThemeProvider>,
  );
}

describe("DraftInvoiceForm", () => {
  beforeEach(() => jest.useRealTimers());

  it("shows the next number, the selection, empty VAT and the live totals without VAT", async () => {
    await renderForm(draftInvoiceFormStates.twoSelected);
    expect(screen.getByText("Create draft invoice (INV-0005)")).toBeOnTheScreen();
    // By hand: 10 + 5.5 = 15.50 hrs; £625 + £440 = £1,065.
    expect(screen.getByText("2 selected (15.50 hrs)")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-vat-rate").props.value).toBe("");
    expect(screen.getByText("Leave empty for no VAT.")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-subtotal")).toHaveTextContent("£1,065");
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£1,065");
    expect(screen.queryByTestId("draft-invoice-form-vat")).toBeNull();
    expect(screen.queryByTestId("draft-invoice-form-vat-number")).toBeNull();
    expect(screen.getByText("Payment terms: 30 days")).toBeOnTheScreen();
  });

  it("adds the VAT number and VAT rows from the engine once a rate is typed", async () => {
    await renderForm(draftInvoiceFormStates.twoSelected);
    await userEvent.setup().type(screen.getByTestId("draft-invoice-form-vat-rate"), "20");
    // By hand: £1,065 x 20% = £213; total £1,278.
    expect(screen.getByLabelText("VAT number, GB123456789")).toBeOnTheScreen();
    expect(screen.getByLabelText("VAT (20%), £213")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£1,278");
  });

  it("shows Not set for a missing VAT number and pennies when the VAT is not whole pounds", async () => {
    await renderForm(draftInvoiceFormStates.noVatNumber);
    await userEvent.setup().type(screen.getByTestId("draft-invoice-form-vat-rate"), "17.5");
    // By hand: £625 x 17.5% = £109.375, half a penny up = £109.38; total £734.38.
    expect(screen.getByLabelText("VAT number, Not set")).toBeOnTheScreen();
    expect(screen.getByLabelText("VAT (17.5%), £109.38")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£734.38");
    expect(screen.getByText("Payment terms: 14 days")).toBeOnTheScreen();
  });

  it("sends the engine's trimmed body with the selected ids", async () => {
    const onSave = jest.fn();
    await renderForm({ ...draftInvoiceFormStates.twoSelected, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("draft-invoice-form-client-name"), "  Albion Retail  ");
    await user.type(screen.getByTestId("draft-invoice-form-client-email"), "ap@albion.example");
    await user.type(screen.getByTestId("draft-invoice-form-vat-rate"), "20");
    await user.type(screen.getByTestId("draft-invoice-form-notes"), "BACS only");
    await user.press(screen.getByTestId("draft-invoice-form-submit"));
    expect(onSave).toHaveBeenCalledWith({
      workLogEntryIds: [
        "22222222-2222-4222-8222-222222222201",
        "22222222-2222-4222-8222-222222222202",
      ],
      clientName: "Albion Retail",
      clientEmail: "ap@albion.example",
      clientAddress: null,
      issueDate: "2026-11-21",
      vatRatePct: 20,
      notes: "BACS only",
    });
  });

  it("shows the engine's field lines and sends nothing for a missing client, bad email, VAT over 100 or unreadable VAT", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await renderForm({ ...draftInvoiceFormStates.twoSelected, onSave, onInvalid });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("draft-invoice-form-client-email"), "not-an-email");
    await user.type(screen.getByTestId("draft-invoice-form-vat-rate"), "100.5");
    await user.press(screen.getByTestId("draft-invoice-form-submit"));

    expect(onSave).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.clientNameMissing)).toBeOnTheScreen();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.clientEmail)).toBeOnTheScreen();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.vatRate)).toBeOnTheScreen();
    // Typed values stay.
    expect(screen.getByTestId("draft-invoice-form-vat-rate").props.value).toBe("100.5");

    await user.clear(screen.getByTestId("draft-invoice-form-vat-rate"));
    await user.type(screen.getByTestId("draft-invoice-form-vat-rate"), "abc");
    await user.type(screen.getByTestId("draft-invoice-form-client-name"), "Client");
    await user.clear(screen.getByTestId("draft-invoice-form-client-email"));
    await user.press(screen.getByTestId("draft-invoice-form-submit"));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.vatRate)).toBeOnTheScreen();

    await user.clear(screen.getByTestId("draft-invoice-form-issue-date-day"));
    await user.press(screen.getByTestId("draft-invoice-form-submit"));
    expect(screen.getByText("Enter a valid issue date.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("with nothing selected says so and cannot be sent", async () => {
    const onSave = jest.fn();
    await renderForm({ ...draftInvoiceFormStates.noneSelected, onSave });
    expect(screen.getByTestId("draft-invoice-form-none-selected")).toBeOnTheScreen();
    expect(screen.getByText("0 selected (0.00 hrs)")).toBeOnTheScreen();
    await userEvent.setup().type(screen.getByTestId("draft-invoice-form-client-name"), "Client");
    await userEvent.setup().press(screen.getByTestId("draft-invoice-form-submit"));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("offline keeps typed values, says a connection is needed and sends nothing", async () => {
    const onSave = jest.fn();
    await renderForm({ ...draftInvoiceFormStates.offlineWithError, onSave });
    await userEvent.setup().type(screen.getByTestId("draft-invoice-form-client-name"), "Kept");
    expect(screen.getByTestId("draft-invoice-form-offline")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-error")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("draft-invoice-form-submit"));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByTestId("draft-invoice-form-client-name").props.value).toBe("Kept");
  });

  it.each(Object.entries(draftInvoiceFormStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<DraftInvoiceForm {...props} />);
    },
  );
});
