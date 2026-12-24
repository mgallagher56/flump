import { selectInvoicingPage } from "@flump/finance-engine/invoicing";
import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { stringProp } from "../../testing/hostTree";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { InvoiceCard } from "./InvoiceCard";
import type { InvoiceCardProps } from "./InvoiceCard";
import { invoiceCardStates } from "./InvoiceCard.states";

/** The issued invoice with VAT in a page this wide (null: a phone). */
const issuedAt = (width: number | null) => (
  <AtPageWidth width={width}>
    <InvoiceCard {...invoiceCardStates.issuedWithVat} />
  </AtPageWidth>
);

async function renderCard(props: InvoiceCardProps, scheme: "light" | "dark" = "light") {
  await render(
    <ThemeProvider scheme={scheme}>
      <InvoiceCard {...props} />
    </ThemeProvider>,
  );
}

describe("InvoiceCard", () => {
  beforeEach(() => jest.useRealTimers());

  it("a draft shows web's title, meta line with Issue date, stored figures, notes fallback and its three actions", async () => {
    await renderCard(invoiceCardStates.draft);
    const id = "invoice-card-33333333-3333-4333-8333-333333333301";
    expect(screen.getByText("INV-0001: Draft Client Co")).toBeOnTheScreen();
    expect(screen.getByTestId(`${id}-meta`)).toHaveTextContent(
      "Issue date 15 Nov 2026 · Due 15 Dec 2026 · Tax year 2026/27",
    );
    expect(screen.getByText("Draft")).toBeOnTheScreen();
    expect(screen.getByLabelText("Hours (1 item), 3.33 hrs")).toBeOnTheScreen();
    expect(screen.getByLabelText("Subtotal, £333.33")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total, £333.33")).toBeOnTheScreen();
    expect(screen.queryByText("Total with VAT")).toBeNull();
    expect(screen.getByText("No payment notes added.")).toBeOnTheScreen();
    expect(screen.getByText("Edit draft")).toBeOnTheScreen();
    expect(screen.getByText("Issue invoice")).toBeOnTheScreen();
    expect(screen.queryByText("Void invoice")).toBeNull();
    expect(screen.getByText("Delete draft")).toBeOnTheScreen();
    expect(screen.queryByText("Mark as paid")).toBeNull();
    expect(screen.queryByText("Add to Self Assessment")).toBeNull();
    expect(screen.getByText("Preview invoice")).toBeOnTheScreen();
  });

  it("an issued invoice with VAT shows the VAT number beside the rate, Total with VAT, notes and Mark as paid and Void", async () => {
    const onMarkPaid = jest.fn();
    const onVoid = jest.fn();
    await renderCard({ ...invoiceCardStates.issuedWithVat, onMarkPaid, onVoid });
    expect(screen.getByLabelText("VAT (20%) · GB123456789, £80")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total with VAT, £480")).toBeOnTheScreen();
    expect(screen.getByText("Notes: BACS within 30 days")).toBeOnTheScreen();
    expect(screen.queryByText("Edit draft")).toBeNull();
    expect(screen.queryByText("Issue invoice")).toBeNull();
    expect(screen.queryByText("Delete draft")).toBeNull();
    await userEvent.setup().press(screen.getByLabelText("Mark as paid INV-0002"));
    await userEvent.setup().press(screen.getByLabelText("Void invoice INV-0002"));
    expect(onMarkPaid).toHaveBeenCalledWith(expect.objectContaining({ invoiceNumber: "INV-0002" }));
    expect(onVoid).toHaveBeenCalledWith(expect.objectContaining({ invoiceNumber: "INV-0002" }));
    expect(screen.getByLabelText("Restore INV-0002 to draft")).toBeOnTheScreen();
  });

  it("a paid invoice offers Add to Self Assessment with web's helper sentence, and the meta line ends with Paid", async () => {
    const onSyncToTax = jest.fn();
    await renderCard({ ...invoiceCardStates.paidNotAdded, onSyncToTax });
    expect(
      screen.getByTestId("invoice-card-33333333-3333-4333-8333-333333333303-meta"),
    ).toHaveTextContent(
      "Issued 10 Oct 2026 · Due 9 Nov 2026 · Tax year 2026/27 · Paid 20 Nov 2026",
    );
    expect(
      screen.getByText(
        "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Void invoice")).toBeNull();
    await userEvent.setup().press(screen.getByLabelText("Add to Self Assessment INV-0003"));
    expect(onSyncToTax).toHaveBeenCalledTimes(1);
  });

  it("a paid invoice already added shows Added to Self Assessment and View in Self Assessment", async () => {
    const onViewSelfAssessment = jest.fn();
    await renderCard({ ...invoiceCardStates.paidAdded, onViewSelfAssessment });
    expect(screen.getByText("Added to Self Assessment")).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Add to Self Assessment/)).toBeNull();
    await userEvent.setup().press(screen.getByText("View in Self Assessment"));
    expect(onViewSelfAssessment).toHaveBeenCalledTimes(1);
  });

  it("a void invoice without kept entries says so and shows its stored figures, with only restore to draft as a write", async () => {
    const onRestoreDraft = jest.fn();
    await renderCard({ ...invoiceCardStates.void, onRestoreDraft });
    expect(screen.getByText("Void")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Hours and entries, Not kept for this void invoice"),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Subtotal, £500")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total, £500")).toBeOnTheScreen();
    // The undo icon beside the status, and Preview invoice, which writes nothing to the account.
    expect(screen.getAllByRole("button")).toHaveLength(2);
    await userEvent.setup().press(screen.getByLabelText("Restore INV-0005 to draft"));
    expect(onRestoreDraft).toHaveBeenCalledWith(
      expect.objectContaining({ invoiceNumber: "INV-0005" }),
    );
    expect(screen.getByLabelText("Preview invoice INV-0005")).toBeOnTheScreen();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("a void invoice has no line for payment notes, given or not; an issued one has", async () => {
    const { card } = invoiceCardStates.void;
    const withNotes = selectInvoicingPage(
      { invoicePrefix: "INV-", nextInvoiceSequence: 7, defaultPaymentTermsDays: 30 },
      [],
      (["void", "issued"] as const).map((status) => ({
        ...card.invoice,
        id: status,
        status,
        notes: "Please pay by BACS",
      })),
      "2026-11-21",
    ).invoices;
    const shown: Array<string | undefined> = [];
    for (const each of [...withNotes, { ...card, invoice: { ...card.invoice, id: "none" } }]) {
      await renderCard({ ...invoiceCardStates.void, card: each });
      const line = screen.queryByTestId(`invoice-card-${each.invoice.id}-notes`);
      shown.push(line ? stringProp(line, "children") : undefined);
      await screen.unmount();
    }
    expect(shown).toEqual([undefined, "Notes: Please pay by BACS", undefined]);
  });

  it("the status sits level with the restore icon, not at the top of its row", async () => {
    await renderCard(invoiceCardStates.void);
    const [box] = screen.getAllByTestId(/-status-box$/);
    expect(StyleSheet.flatten(box?.props.style)).not.toHaveProperty("alignSelf");
    expect(StyleSheet.flatten(box?.parent?.props.style)).toMatchObject({ alignItems: "center" });
  });

  it("a void invoice shows the hours kept when it was voided", async () => {
    await renderCard(invoiceCardStates.voidWithLines);
    expect(screen.getByLabelText("Hours (1 item), 3.33 hrs")).toBeOnTheScreen();
  });

  it("a paid invoice warns beside Add to Self Assessment when that tax year has other income", async () => {
    await renderCard(invoiceCardStates.paidWithOtherIncome);
    expect(
      screen.getByText(/already has other self-employed income in 2026\/27/),
    ).toBeOnTheScreen();
  });

  it("offline hides every write and keeps Preview invoice, which needs no connection", async () => {
    await renderCard(invoiceCardStates.offlineDraft);
    for (const label of ["Edit draft", "Issue invoice", "Void invoice", "Delete draft"]) {
      expect(screen.queryByText(label)).toBeNull();
    }
    expect(screen.getByText("Preview invoice")).toBeOnTheScreen();
  });

  it("Preview invoice hands the invoice over", async () => {
    const onPreview = jest.fn();
    await renderCard({ ...invoiceCardStates.issuedWithVat, onPreview });
    await userEvent.setup().press(screen.getByLabelText("Preview invoice INV-0002"));
    expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({ invoiceNumber: "INV-0002" }));
  });

  it("uses no red token on an issued, unpaid invoice in either theme", async () => {
    for (const scheme of ["light", "dark"] as const) {
      await renderCard(invoiceCardStates.issuedWithVat, scheme);
      const tokens = scheme === "light" ? light : dark;
      const tree = JSON.stringify(screen.toJSON());
      expect(tree).not.toContain(tokens.colors["status.danger.text"]);
      expect(tree).not.toContain(tokens.colors["status.danger.solid"]);
      await screen.unmount();
    }
  });

  it("on a wide page from 840 the totals sit four across, each label over its figure, as web's", async () => {
    const id = "invoice-card-33333333-3333-4333-8333-333333333302";
    await render(issuedAt(null));
    // A phone: one line each, label then figure, 8 apart.
    expect(styleOf(`${id}-totals`)).toMatchObject({ gap: 8 });
    expect(styleOf(`${id}-totals`).flexWrap).toBeUndefined();
    expect(styleOf(`${id}-vat-row`)).toMatchObject({ flexDirection: "row" });
    const total = screen.getByTestId(`${id}-total`);
    await screen.rerender(issuedAt(839));
    expect(styleOf(`${id}-totals`).flexWrap).toBeUndefined();
    await screen.rerender(issuedAt(840));
    expect(styleOf(`${id}-totals`)).toMatchObject({ flexWrap: "wrap", rowGap: 12 });
    for (const part of ["hours", "subtotal", "vat", "total"]) {
      // A quarter each, 12 between: 6 either side of each cell.
      expect(styleOf(`${id}-${part}-row`)).toMatchObject({ width: "25%", paddingHorizontal: 6 });
      expect(styleOf(`${id}-${part}-row`).flexDirection).toBeUndefined();
    }
    expect(screen.getByTestId(`${id}-total`)).toBe(total);
  });

  it.each(Object.entries(invoiceCardStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<InvoiceCard {...props} />);
  });
});
