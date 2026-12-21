import { INVOICING_FIELD_MESSAGES } from "@flump/finance-engine/invoicing";
import { setDisplayCurrency } from "@flump/format";
import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import type { InvoicingSettingsFormProps } from "./InvoicingSettingsForm";
import { InvoicingSettingsForm } from "./InvoicingSettingsForm";
import { invoicingSettingsFormStates } from "./InvoicingSettingsForm.states";

/** Holds the typed values, as the screen does. */
function Harness(props: InvoicingSettingsFormProps) {
  const [values, setValues] = useState(props.values);
  return <InvoicingSettingsForm {...props} values={values} onChange={setValues} />;
}

async function renderForm(props: InvoicingSettingsFormProps, scheme: "light" | "dark" = "light") {
  await render(
    <ThemeProvider scheme={scheme}>
      <Harness {...props} />
    </ThemeProvider>,
  );
}

/** The saved settings' form in a page this wide (null: a phone). */
const savedAt = (width: number | null) => (
  <AtPageWidth width={width}>
    <Harness {...invoicingSettingsFormStates.saved} />
  </AtPageWidth>
);

const field = (id: string) => screen.getByTestId(`invoicing-settings-form-${id}`);

describe("InvoicingSettingsForm", () => {
  beforeEach(() => jest.useRealTimers());

  it("on a wide page from 840 the fields sit three across, keeping what was typed", async () => {
    await render(savedAt(null));
    expect(styleOf("invoicing-settings-form-fields")).toMatchObject({ gap: 16 });
    const name = field("business-name");
    await userEvent.setup().clear(name);
    await userEvent.setup().type(name, "Ada Works");
    for (const width of [839, 840, 839]) {
      await screen.rerender(savedAt(width));
      expect(styleOf("invoicing-settings-form-fields").flexWrap).toBe(
        width < 840 ? undefined : "wrap",
      );
      // Web's formGrid: a third each, 16 between, so 8 either side of each cell.
      expect(styleOf("invoicing-settings-form-business-name-cell")).toEqual(
        width < 840 ? {} : { width: `${100 / 3}%`, paddingHorizontal: 8 },
      );
      expect(field("business-name")).toBe(name);
      expect(name.props.value).toBe("Ada Works");
    }
  });

  it("names the hourly rate in the person's own currency", async () => {
    setDisplayCurrency("EUR");
    try {
      await renderForm(invoicingSettingsFormStates.saved);
      expect(screen.getByText("Default hourly rate (€)")).toBeOnTheScreen();
      expect(screen.queryByText("Default hourly rate (£)")).toBeNull();
    } finally {
      setDisplayCurrency(null);
    }
  });

  it("shows web's eight fields from the saved settings, the next number line and the save", async () => {
    await renderForm(invoicingSettingsFormStates.saved);
    for (const label of [
      "Default hourly rate (£)",
      "Business name",
      "Business email",
      "Business address",
      "VAT number (optional)",
      "Invoice prefix",
      "Next invoice number",
      "Default payment terms (days)",
    ]) {
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    }
    expect(field("default-rate").props.value).toBe("80");
    expect(field("business-name").props.value).toBe("Studio North Ltd");
    expect(field("next-sequence").props.value).toBe("5");
    expect(field("payment-terms").props.value).toBe("30");
    expect(screen.getByText("Next invoice will be formatted as INV-0005.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Save invoicing settings" })).toBeOnTheScreen();
  });

  it("starts never-saved settings with an empty rate, never a suggested one", async () => {
    await renderForm(invoicingSettingsFormStates.neverSaved);
    expect(field("default-rate").props.value).toBe("");
    expect(field("business-email").props.value).toBe("");
    expect(field("invoice-prefix").props.value).toBe("INV-");
  });

  it("sends the engine's body: blanks are null and a blank prefix is INV-", async () => {
    const onSave = jest.fn();
    await renderForm({ ...invoicingSettingsFormStates.saved, onSave });
    const user = userEvent.setup();
    await user.clear(field("default-rate"));
    await user.clear(field("vat-number"));
    await user.clear(field("invoice-prefix"));
    await user.clear(field("business-name"));
    await user.type(field("business-name"), "  Studio North and Co  ");
    await user.press(field("submit"));
    expect(onSave).toHaveBeenCalledWith({
      defaultHourlyRate: null,
      businessName: "Studio North and Co",
      businessAddress: "14 King Street, Manchester",
      businessEmail: "billing@studionorth.example",
      vatNumber: null,
      invoicePrefix: "INV-",
      nextInvoiceSequence: 5,
      defaultPaymentTermsDays: 30,
    });
  });

  it("draws the rate, next number and payment terms as figures and sends a typed amount as a number", async () => {
    const onSave = jest.fn();
    await renderForm({ ...invoicingSettingsFormStates.saved, onSave });
    for (const id of ["default-rate", "next-sequence", "payment-terms"]) {
      expect(JSON.stringify(field(id).props.style)).toContain("tabular-nums");
    }
    expect(field("default-rate").props.keyboardType).toBe("decimal-pad");
    expect(field("next-sequence").props.keyboardType).toBe("number-pad");
    expect(field("payment-terms").props.keyboardType).toBe("number-pad");
    const user = userEvent.setup();
    await user.clear(field("default-rate"));
    await user.type(field("default-rate"), "£1,250.50");
    await user.clear(field("payment-terms"));
    await user.type(field("payment-terms"), "14");
    await user.press(field("submit"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ defaultHourlyRate: 1250.5, defaultPaymentTermsDays: 14 }),
    );
  });

  it("makes every field read-only while a save is in flight", async () => {
    await renderForm(invoicingSettingsFormStates.saving);
    for (const id of [
      "default-rate",
      "business-name",
      "business-email",
      "business-address",
      "vat-number",
      "invoice-prefix",
      "next-sequence",
      "payment-terms",
    ]) {
      expect(field(id).props.editable).toBe(false);
    }
  });

  it("shows each field's line, read with the field's name, and sends nothing", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await renderForm({ ...invoicingSettingsFormStates.saved, onSave, onInvalid });
    const user = userEvent.setup();
    await user.clear(field("default-rate"));
    await user.type(field("default-rate"), "12.345");
    await user.clear(field("business-email"));
    await user.type(field("business-email"), "not an email");
    await user.clear(field("invoice-prefix"));
    await user.type(field("invoice-prefix"), "A".repeat(21));
    await user.clear(field("next-sequence"));
    await user.type(field("next-sequence"), "0");
    await user.clear(field("payment-terms"));
    await user.type(field("payment-terms"), "366");
    await user.press(field("submit"));

    expect(onSave).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("invoicing-settings-form-fix")).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        `Default hourly rate (£). ${INVOICING_FIELD_MESSAGES.defaultHourlyRate}`,
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(`Business email. ${INVOICING_FIELD_MESSAGES.businessEmail}`),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(`Invoice prefix. ${INVOICING_FIELD_MESSAGES.invoicePrefixTooLong}`),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(`Next invoice number. ${INVOICING_FIELD_MESSAGES.nextInvoiceSequence}`),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        `Default payment terms (days). ${INVOICING_FIELD_MESSAGES.defaultPaymentTermsDays}`,
      ),
    ).toBeOnTheScreen();
    // What was typed stays.
    expect(field("payment-terms").props.value).toBe("366");

    // Editing a field clears its own line only.
    await user.clear(field("payment-terms"));
    await user.type(field("payment-terms"), "14");
    expect(screen.queryByText(INVOICING_FIELD_MESSAGES.defaultPaymentTermsDays)).toBeNull();
    expect(screen.getByText(INVOICING_FIELD_MESSAGES.businessEmail)).toBeOnTheScreen();
  });

  it("offline hides the save and keeps what was typed", async () => {
    const onSave = jest.fn();
    await renderForm({ ...invoicingSettingsFormStates.offlineWithConflict, onSave });
    expect(screen.getByText(SAVE_NEEDS_CONNECTION)).toBeOnTheScreen();
    expect(screen.queryByTestId("invoicing-settings-form-submit")).toBeNull();
    expect(field("business-name").props.value).toBe("Studio North and Co");
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("uses no red token at rest in %s", async (scheme, tokens) => {
    await renderForm(invoicingSettingsFormStates.saved, scheme);
    const tree = JSON.stringify(screen.toJSON());
    expect(tree).not.toContain(tokens.colors["status.danger.text"]);
    expect(tree).not.toContain(tokens.colors["status.danger.solid"]);
  });

  it.each(Object.entries(invoicingSettingsFormStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<InvoicingSettingsForm {...props} />);
    },
  );
});
