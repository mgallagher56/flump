import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { InvoiceCard } from "./InvoiceCard";
import type { InvoiceCardProps } from "./InvoiceCard";
import { invoiceCardStates } from "./InvoiceCard.states";

async function renderCard(props: InvoiceCardProps, scheme: "light" | "dark" = "light") {
  await render(
    <ThemeProvider scheme={scheme}>
      <InvoiceCard {...props} />
    </ThemeProvider>,
  );
}

describe("InvoiceCard", () => {
  beforeEach(() => jest.useRealTimers());

  it("a draft shows web's title, meta line with Issued, stored figures, notes fallback and its four actions", async () => {
    await renderCard(invoiceCardStates.draft);
    const id = "invoice-card-33333333-3333-4333-8333-333333333301";
    expect(screen.getByText("INV-0001: Draft Client Co")).toBeOnTheScreen();
    expect(screen.getByTestId(`${id}-meta`)).toHaveTextContent(
      "Issued 15 Nov 2026 · Due 15 Dec 2026 · Tax year 2026/27",
    );
    expect(screen.getByText("Draft")).toBeOnTheScreen();
    expect(screen.getByLabelText("Hours (1 items), 3.33 hrs")).toBeOnTheScreen();
    expect(screen.getByLabelText("Subtotal, £333.33")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total, £333.33")).toBeOnTheScreen();
    expect(screen.queryByText("Total with VAT")).toBeNull();
    expect(screen.getByText("No payment notes added.")).toBeOnTheScreen();
    expect(screen.getByText("Edit draft")).toBeOnTheScreen();
    expect(screen.getByText("Issue invoice")).toBeOnTheScreen();
    expect(screen.getByText("Void invoice")).toBeOnTheScreen();
    expect(screen.getByText("Delete draft")).toBeOnTheScreen();
    expect(screen.queryByText("Mark as paid")).toBeNull();
    expect(screen.queryByText("Add to Self Assessment")).toBeNull();
    expect(screen.getByText("Print or save as PDF on the website")).toBeOnTheScreen();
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

  it("a void invoice shows 0 items and its stored figures, with no write action", async () => {
    await renderCard(invoiceCardStates.void);
    expect(screen.getByText("Void")).toBeOnTheScreen();
    expect(screen.getByLabelText("Hours (0 items), 0.00 hrs")).toBeOnTheScreen();
    expect(screen.getByLabelText("Subtotal, £500")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total, £500")).toBeOnTheScreen();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("Print or save as PDF on the website")).toBeOnTheScreen();
  });

  it("offline hides every write and keeps the website link", async () => {
    await renderCard(invoiceCardStates.offlineDraft);
    for (const label of ["Edit draft", "Issue invoice", "Void invoice", "Delete draft"]) {
      expect(screen.queryByText(label)).toBeNull();
    }
    expect(screen.getByText("Print or save as PDF on the website")).toBeOnTheScreen();
  });

  it("names the website when the link cannot open the invoicing page itself", async () => {
    const onOpenWebsite = jest.fn();
    await renderCard({ ...invoiceCardStates.websiteNotExact, onOpenWebsite });
    const link = screen.getByRole("link", {
      name: "Open the Flump website. Print or save as PDF on the website.",
    });
    await userEvent.setup().press(link);
    expect(onOpenWebsite).toHaveBeenCalledTimes(1);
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

  it.each(Object.entries(invoiceCardStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<InvoiceCard {...props} />);
  });
});
