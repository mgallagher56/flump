import { INVOICE_REFUSALS, INVOICING_FIELD_MESSAGES } from "@flump/finance-engine/invoicing";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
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

const BRITANNIA = draftInvoiceFormStates.twoSelected.entries;
const clientNameTyped = () =>
  String(screen.getByTestId("draft-invoice-form-client-name").props.value);
const beta = (id: string, invoiceId: string | null, description: string) => ({
  id,
  date: "2026-11-19",
  description,
  hoursWorked: 2,
  hourlyRate: 80,
  amount: 160,
  clientName: "Beta Ltd",
  invoiceId,
});
const WORK = [
  ...BRITANNIA,
  beta("22222222-2222-4222-8222-222222222203", null, "Beta review"),
  beta("22222222-2222-4222-8222-222222222204", "INV", "Already billed"),
];

async function chooseClient(name: string) {
  await userEvent.press(screen.getByTestId("draft-invoice-form-work-filters-client"));
  await userEvent.press(screen.getByRole("radio", { name }));
}

const formWith = (entries: DraftInvoiceFormProps["entries"]) => (
  <ThemeProvider scheme="light">
    <DraftInvoiceForm {...draftInvoiceFormStates.twoSelected} entries={entries} />
  </ThemeProvider>
);

describe("DraftInvoiceForm", () => {
  beforeEach(() => jest.useRealTimers());

  it("opens on the newest work's client, with their work ticked and their name filled in", async () => {
    await renderForm({ ...draftInvoiceFormStates.twoSelected, entries: WORK });
    expect(screen.getByTestId("draft-invoice-form-client-name").props.value).toBe("Beta Ltd");
    // By hand: Beta's one entry, 2 hours, £160.
    expect(screen.getByText("1 selected (2.00 hrs)")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£160");
    expect(screen.queryByText("Already billed")).toBeNull();
  });

  it("opens on the client and dates the work log is narrowed to", async () => {
    await renderForm({
      ...draftInvoiceFormStates.twoSelected,
      entries: WORK,
      startFrom: { client: "Britannia Media Ltd", fromDate: "2026-11-18", toDate: "" },
    });
    expect(screen.getByTestId("draft-invoice-form-client-name").props.value).toBe(
      "Britannia Media Ltd",
    );
    expect(screen.getByTestId("draft-invoice-form-work-filters-from-day").props.value).toBe("18");
    // By hand: of Britannia's two entries, only 18 November's 10 hours, £625, is in the range.
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£625");
  });

  it("another client ticks their work instead and renames the invoice, until a name is typed", async () => {
    await renderForm({ ...draftInvoiceFormStates.twoSelected, entries: WORK });
    await chooseClient("Britannia Media Ltd");
    expect(clientNameTyped()).toBe("Britannia Media Ltd");
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£1,065");
    await fireEvent.changeText(screen.getByTestId("draft-invoice-form-client-name"), "Accounts");
    await chooseClient("Beta Ltd");
    expect(clientNameTyped()).toBe("Accounts");
    expect(screen.getByTestId("draft-invoice-form-total")).toHaveTextContent("£160");
  });

  it("drops a filled-in name once that client's work is billed somewhere else", async () => {
    await render(formWith(WORK));
    expect(clientNameTyped()).toBe("Beta Ltd");
    await screen.rerender(formWith(BRITANNIA));
    expect(clientNameTyped()).toBe("");
    expect(screen.getByText("0 selected (0.00 hrs)")).toBeOnTheScreen();
  });

  it("bills only what is shown: ticked work the dates leave out drops off", async () => {
    const onSave = jest.fn();
    await renderForm({ ...draftInvoiceFormStates.twoSelected, onSave });
    await fireEvent.changeText(
      screen.getByTestId("draft-invoice-form-work-filters-from-day"),
      "18",
    );
    await fireEvent.changeText(
      screen.getByTestId("draft-invoice-form-work-filters-from-month"),
      "11",
    );
    await fireEvent.changeText(
      screen.getByTestId("draft-invoice-form-work-filters-from-year"),
      "2026",
    );
    expect(screen.getByText("1 selected (10.00 hrs)")).toBeOnTheScreen();
    await userEvent.press(screen.getByTestId("draft-invoice-form-submit"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ workLogEntryIds: ["22222222-2222-4222-8222-222222222201"] }),
    );
  });

  it("shows the next number, the selection, empty VAT and the live totals without VAT", async () => {
    await renderForm(draftInvoiceFormStates.twoSelected);
    expect(screen.getByText("Create invoice INV-0005")).toBeOnTheScreen();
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
    await user.clear(screen.getByTestId("draft-invoice-form-client-name"));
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

  it("takes a past invoice's own number, and refuses one already used", async () => {
    const onSave = jest.fn();
    await renderForm({ ...draftInvoiceFormStates.twoSelected, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("draft-invoice-form-number"), "INV-0004");
    await user.press(screen.getByTestId("draft-invoice-form-submit"));
    expect(screen.getByText(INVOICE_REFUSALS.numberTaken)).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(screen.getByTestId("draft-invoice-form-number"));
    await user.type(screen.getByTestId("draft-invoice-form-number"), "2025-17");
    expect(screen.getByText("Create invoice 2025-17")).toBeOnTheScreen();
    await user.press(screen.getByTestId("draft-invoice-form-submit"));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ invoiceNumber: "2025-17" }));
  });

  it("shows the engine's field lines and sends nothing for a missing client, bad email, VAT over 100 or unreadable VAT", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await renderForm({ ...draftInvoiceFormStates.twoSelected, onSave, onInvalid });
    const user = userEvent.setup();
    await user.clear(screen.getByTestId("draft-invoice-form-client-name"));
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

  it("with nothing ticked keeps the button on, and pressing it asks for an entry", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await renderForm({ ...draftInvoiceFormStates.nothingToBill, onSave, onInvalid });
    expect(screen.getByText("0 selected (0.00 hrs)")).toBeOnTheScreen();
    expect(screen.queryByText("Select at least one work log entry.")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("draft-invoice-form-submit"));
    expect(screen.getByText("Select at least one work log entry.")).toBeOnTheScreen();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("offline keeps typed values, says a connection is needed and sends nothing", async () => {
    const onSave = jest.fn();
    await renderForm({ ...draftInvoiceFormStates.offlineWithError, onSave });
    await userEvent.setup().clear(screen.getByTestId("draft-invoice-form-client-name"));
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
