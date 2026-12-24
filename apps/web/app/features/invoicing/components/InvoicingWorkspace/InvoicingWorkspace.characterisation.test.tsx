import type { InvoiceDto, InvoicingSettingsDto, WorkLogEntryDto } from "@flump/api-contract";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { InvoicingWorkspace } from "./InvoicingWorkspace";

const NOTHING_IN_SELF_ASSESSMENT = { otherIncomeTaxYears: [], invoiceRecords: [] };

const downloadCsvMock = vi.fn<(filename: string, csv: string) => void>();

vi.mock("~/utils/downloadCsv", () => ({
  downloadCsv: (filename: string, csv: string) => downloadCsvMock(filename, csv),
}));

const baseSettings: InvoicingSettingsDto = {
  id: "11111111-1111-4111-8111-111111111111",
  defaultHourlyRate: 80,
  businessName: "Studio North Ltd",
  businessAddress: "14 King Street, Manchester",
  businessEmail: "billing@studionorth.example",
  vatNumber: "GB123456789",
  invoicePrefix: "INV-",
  nextInvoiceSequence: 3,
  defaultPaymentTermsDays: 30,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-15T10:00:00.000Z",
};

const makeWorkLog = (overrides: Partial<WorkLogEntryDto> & { id: string }): WorkLogEntryDto => ({
  date: "2026-11-18",
  description: "Design review",
  hoursWorked: 2,
  hourlyRate: 80,
  amount: 160,
  clientName: "Britannia Media Ltd",
  incomeSource: "self-employed",
  invoiceId: null,
  notes: null,
  createdAt: "2026-11-18T17:00:00.000Z",
  updatedAt: "2026-11-18T17:00:00.000Z",
  ...overrides,
});

const makeInvoice = (overrides: Partial<InvoiceDto> & { id: string }): InvoiceDto => ({
  invoiceNumber: "INV-0001",
  status: "issued",
  clientName: "Albion Retail",
  clientEmail: "finance@albion.example",
  clientAddress: "10 High Street, Leeds",
  issueDate: "2026-11-06",
  dueDate: "2026-12-06",
  paidDate: null,
  taxYear: "2026/27",
  lineCount: 1,
  totalHours: 10,
  subtotal: 800,
  vatRatePct: 20,
  vatAmount: 160,
  total: 960,
  notes: "Pay within 30 days",
  taxRecordId: null,
  voidedLines: null,
  entries: [],
  createdAt: "2026-11-06T09:00:00.000Z",
  updatedAt: "2026-11-06T09:00:00.000Z",
  ...overrides,
});

const kpiValues = (label: string) => {
  const card = screen.getByText(label).closest<HTMLElement>("[data-kpi-card]");
  if (!card) {
    throw new Error(`Missing KPI card for ${label}`);
  }
  return within(card);
};

/** Opens the Log work dialog, where the add form now lives (16 December 2026). */
const openLogWork = () => fireEvent.click(screen.getByRole("button", { name: "Log work" }));

/** Opens the Create invoice dialog, where the draft form and the entries to bill now live. */
const openCreateInvoice = () =>
  fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));

describe("InvoicingWorkspace characterisation (before engine move)", () => {
  beforeEach(() => {
    downloadCsvMock.mockReset();
  });

  it("pins live entry amount parsing, whole-pounds formatting, and decimal formatting", () => {
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={baseSettings}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={[]}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );

    openLogWork();
    const hoursInput = screen.getByLabelText<HTMLInputElement>("Hours worked");
    const rateInput = screen.getByLabelText<HTMLInputElement>("Hourly rate (£)");
    const liveAmount = screen.getByTestId("live-entry-amount");

    // Defaults: 1 hour x £80 = £80 (whole pounds, 0 decimals)
    expect(hoursInput.value).toBe("1");
    expect(rateInput.value).toBe("80");
    expect(liveAmount.textContent).toBe("Line amount: £80");

    // Incomplete / negative / non-finite values show "Not set"
    for (const bad of ["", "   ", "-1", "abc", "Infinity"]) {
      fireEvent.change(hoursInput, { target: { value: bad } });
      expect(liveAmount.textContent).toBe("Line amount: Not set");
    }

    // Zero is non-negative and gives £0
    fireEvent.change(hoursInput, { target: { value: "0" } });
    fireEvent.change(rateInput, { target: { value: "50" } });
    expect(liveAmount.textContent).toBe("Line amount: £0");

    // Fractional amount: 2.5 x 62.5 = 156.25 (2 decimals)
    fireEvent.change(hoursInput, { target: { value: " 2.5 " } });
    fireEvent.change(rateInput, { target: { value: "62.5" } });
    expect(liveAmount.textContent).toBe("Line amount: £156.25");

    // Whole pounds: 4 x 50 = 200 (0 decimals)
    fireEvent.change(hoursInput, { target: { value: "4" } });
    fireEvent.change(rateInput, { target: { value: "50" } });
    expect(liveAmount.textContent).toBe("Line amount: £200");
  });

  it("pins default hourly rate prefills (null -> '', 0 -> '0', positive -> string)", () => {
    const { unmount } = render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={{ ...baseSettings, defaultHourlyRate: null }}
        settingsEtag={null}
        workLogs={[]}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );
    openLogWork();
    expect(screen.getByLabelText<HTMLInputElement>("Hourly rate (£)").value).toBe("");
    expect(screen.getByTestId("live-entry-amount").textContent).toBe("Line amount: Not set");
    expect(screen.getByText("Default rate: Not set.")).toBeTruthy();
    unmount();

    const { unmount: unmountZero } = render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={{ ...baseSettings, defaultHourlyRate: 0 }}
        settingsEtag={null}
        workLogs={[]}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );
    openLogWork();
    expect(screen.getByLabelText<HTMLInputElement>("Hourly rate (£)").value).toBe("0");
    expect(screen.getByText("Default rate: £0 per hour.")).toBeTruthy();
    unmountZero();

    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={{ ...baseSettings, defaultHourlyRate: 92.5 }}
        settingsEtag={null}
        workLogs={[]}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );
    openLogWork();
    expect(screen.getByLabelText<HTMLInputElement>("Hourly rate (£)").value).toBe("92.5");
    expect(screen.getByText("Default rate: £92.50 per hour.")).toBeTruthy();
  });

  it("pins draft invoice preview totals, VAT bounds 0..100, VAT number row, and next invoice number", () => {
    const entries: Array<WorkLogEntryDto> = [
      makeWorkLog({
        id: "22222222-2222-4222-8222-222222222201",
        description: "Entry one",
        hoursWorked: 10,
        hourlyRate: 62.5,
        amount: 625,
      }),
      makeWorkLog({
        id: "22222222-2222-4222-8222-222222222202",
        description: "Entry two",
        hoursWorked: 10,
        hourlyRate: 62.5,
        amount: 625,
      }),
    ];

    const { unmount } = render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={baseSettings}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={entries}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );

    openCreateInvoice();
    expect(screen.getByRole("dialog", { name: "Create invoice INV-0003" })).toBeTruthy();

    // Both entries are the newest client's, so both start ticked.
    const totalsBox = screen.getByTestId("draft-invoice-totals");
    const vatInput = screen.getByLabelText<HTMLInputElement>("VAT rate (%)");

    // Empty VAT rate: no VAT row, no VAT number row, total = £1,250
    expect(totalsBox.textContent).toContain("Subtotal£1,250");
    expect(totalsBox.textContent).not.toContain("VAT number");
    expect(totalsBox.textContent).toContain("Total£1,250");

    // 0% VAT: valid boundary, VAT number and VAT (0%) row both shown
    fireEvent.change(vatInput, { target: { value: "0" } });
    expect(totalsBox.textContent).toContain("VAT numberGB123456789");
    expect(totalsBox.textContent).toContain("VAT (0%)£0");
    expect(totalsBox.textContent).toContain("Total£1,250");

    // 20% VAT: 20% of £1,250 = £250, total = £1,500
    fireEvent.change(vatInput, { target: { value: "20" } });
    expect(totalsBox.textContent).toContain("VAT (20%)£250");
    expect(totalsBox.textContent).toContain("Total£1,500");

    // 100% VAT: valid upper boundary, VAT = £1,250, total = £2,500
    fireEvent.change(vatInput, { target: { value: "100" } });
    expect(totalsBox.textContent).toContain("VAT (100%)£1,250");
    expect(totalsBox.textContent).toContain("Total£2,500");

    // Above 100, negative, or non-numeric: treated as null VAT
    for (const invalidVat of ["100.01", "-5", "abc"]) {
      fireEvent.change(vatInput, { target: { value: invalidVat } });
      expect(totalsBox.textContent).not.toContain("VAT number");
      expect(totalsBox.textContent).toContain("Total£1,250");
    }
    unmount();

    // When settings.vatNumber is null and a VAT rate is typed, VAT number row displays "Not set"
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={{ ...baseSettings, vatNumber: null }}
        settingsEtag={null}
        workLogs={entries}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );
    openCreateInvoice();
    fireEvent.change(screen.getByLabelText("VAT rate (%)"), { target: { value: "20" } });
    expect(screen.getByTestId("draft-invoice-totals").textContent).toContain("VAT numberNot set");
  });

  it("pins work log billed filter, search, locked billed rows, and the 8 vs 9 entry split", async () => {
    const user = userEvent.setup();
    const eightEntries: Array<WorkLogEntryDto> = Array.from({ length: 8 }, (_, idx) =>
      makeWorkLog({
        id: `22222222-2222-4222-8222-22222222220${idx + 1}`,
        description: `Task ${idx + 1}`,
        clientName: idx === 0 ? null : idx % 2 === 0 ? "Cedar Co" : "Birch Ltd",
        invoiceId: idx === 7 ? "33333333-3333-4333-8333-333333333301" : null,
      }),
    );

    const { rerender } = render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={baseSettings}
        settingsEtag={null}
        workLogs={eightEntries}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );

    // 8 entries: no collapsible drawer
    expect(screen.queryByRole("button", { name: /Show all/i })).toBeNull();
    expect(screen.getAllByTestId(/^work-log-row-/)).toHaveLength(8);

    // Billed row is locked: shows "Billed" and "Locked on invoice", no checkbox or Edit/Delete
    const billedRow = screen.getByTestId("work-log-row-22222222-2222-4222-8222-222222222208");
    expect(billedRow.textContent).toContain("Billed");
    expect(billedRow.textContent).toContain("Locked on invoice");
    expect(within(billedRow).queryByRole("checkbox")).toBeNull();
    expect(within(billedRow).queryByRole("button", { name: /^Edit / })).toBeNull();
    expect(within(billedRow).queryByRole("button", { name: /^Delete / })).toBeNull();

    // 9 entries: first 8 outside drawer, 9th inside "Show all 9 work log entries"
    const nineEntries = [
      ...eightEntries,
      makeWorkLog({
        id: "22222222-2222-4222-8222-222222222209",
        description: "Ninth entry",
        clientName: "Oak Group",
      }),
    ];
    rerender(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={baseSettings}
        settingsEtag={null}
        workLogs={nineEntries}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );
    const drawerButton = screen.getByRole("button", { name: /^Show all 9 work log entries/ });
    expect(drawerButton).toBeTruthy();
    expect(screen.getAllByTestId(/^work-log-row-/)).toHaveLength(8);
    expect(screen.queryByTestId("work-log-row-22222222-2222-4222-8222-222222222209")).toBeNull();
    await user.click(drawerButton);
    expect(screen.getByTestId("work-log-row-22222222-2222-4222-8222-222222222209")).toBeTruthy();

    // Search filters across description and clientName (case-insensitive, trimmed), collapsing back below 9
    // Odd indices 1, 3, 5, 7 have clientName "Birch Ltd" (4 entries).
    const searchInput = screen.getByLabelText("Search description or client");
    await user.type(searchInput, "  birch ");
    expect(screen.queryByRole("button", { name: /Show all/i })).toBeNull();
    expect(screen.getAllByTestId(/^work-log-row-/)).toHaveLength(4);

    // Filter to unbilled while searching "birch": excludes billed idx 7, leaving 3 rows.
    await user.selectOptions(screen.getByLabelText("Filter entries"), "unbilled");
    expect(screen.getAllByTestId(/^work-log-row-/)).toHaveLength(3);

    // Reset filter to all before testing unmatched search
    await user.selectOptions(screen.getByLabelText("Filter entries"), "all");

    // Unmatched search shows empty message
    await user.clear(searchInput);
    await user.type(searchInput, "nonexistent-client-xyz");
    expect(screen.getByText("No work log entries match these filters.")).toBeTruthy();

    // Clear search and filter by billed
    await user.clear(searchInput);
    await user.selectOptions(screen.getByLabelText("Filter entries"), "billed");
    expect(screen.getAllByTestId(/^work-log-row-/)).toHaveLength(1);
    expect(screen.getByTestId("work-log-row-22222222-2222-4222-8222-222222222208")).toBeTruthy();
  });

  it("pins KPI strip figures, invoice status actions, meta lines, and notes fallback", () => {
    const workLogs: Array<WorkLogEntryDto> = [
      makeWorkLog({
        id: "22222222-2222-4222-8222-222222222201",
        hoursWorked: 2.5,
        hourlyRate: 60,
        amount: 150,
        invoiceId: null,
      }),
      makeWorkLog({
        id: "22222222-2222-4222-8222-222222222202",
        hoursWorked: 1.25,
        hourlyRate: 50,
        amount: 62.5,
        invoiceId: null,
      }),
    ];

    const invoices: Array<InvoiceDto> = [
      makeInvoice({
        id: "33333333-3333-4333-8333-333333333301",
        invoiceNumber: "INV-0001",
        status: "draft",
        notes: null,
        vatRatePct: null,
        vatAmount: 0,
        subtotal: 300,
        total: 300,
      }),
      makeInvoice({
        id: "33333333-3333-4333-8333-333333333302",
        invoiceNumber: "INV-0002",
        status: "issued",
        notes: "Bank transfer",
        subtotal: 500,
        vatRatePct: 20,
        vatAmount: 100,
        total: 600,
      }),
      makeInvoice({
        id: "33333333-3333-4333-8333-333333333303",
        invoiceNumber: "INV-0003",
        status: "paid",
        paidDate: "2026-11-20",
        taxRecordId: null,
        subtotal: 400.5,
        vatRatePct: 20,
        vatAmount: 80.1,
        total: 480.6,
      }),
      makeInvoice({
        id: "33333333-3333-4333-8333-333333333304",
        invoiceNumber: "INV-0004",
        status: "paid",
        paidDate: "2026-11-21",
        taxRecordId: "44444444-4444-4444-8444-444444444401",
        subtotal: 100,
        vatRatePct: null,
        vatAmount: 0,
        total: 100,
      }),
      makeInvoice({
        id: "33333333-3333-4333-8333-333333333305",
        invoiceNumber: "INV-0005",
        status: "void",
        notes: "",
        subtotal: 200,
        vatRatePct: null,
        vatAmount: 0,
        total: 200,
      }),
    ];

    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={baseSettings}
        settingsEtag={null}
        workLogs={workLogs}
        invoices={invoices}
        todayIso="2026-11-21"
        initialTab="invoices"
      />,
    );

    // Working for KPIs (todayIso = 2026-11-21 -> 2026/27):
    // Unbilled hours: 2.5 + 1.25 = 3.75 hrs, 2 unbilled entries
    // Unbilled amount: £150 + £62.50 = £212.50
    // Outstanding invoices: INV-0002 (£600), 1 issued
    // Paid in 2026/27: £480.60 + £100 = £580.60 total, £400.50 + £100 = £500.50 before VAT across 2 paid
    expect(kpiValues("Unbilled hours").getByText("3.75 hrs")).toBeTruthy();
    expect(kpiValues("Unbilled hours").getByText("2 unbilled entries")).toBeTruthy();

    expect(kpiValues("Unbilled amount").getByText("£212.50")).toBeTruthy();
    expect(kpiValues("Unbilled amount").getByText("Plus £300 on 1 draft invoice")).toBeTruthy();

    expect(kpiValues("Outstanding invoices").getByText("£600")).toBeTruthy();
    expect(kpiValues("Outstanding invoices").getByText("1 issued")).toBeTruthy();

    expect(kpiValues("Paid in 2026/27").getByText("£580.60")).toBeTruthy();
    expect(kpiValues("Paid in 2026/27").getByText("£500.50 before VAT across 2 paid")).toBeTruthy();

    // Draft card actions & notes fallback
    const draftCard = screen.getByTestId("invoice-card-33333333-3333-4333-8333-333333333301");
    expect(draftCard.textContent).toContain(
      "Issue date 6 Nov 2026 · Due 6 Dec 2026 · Tax year 2026/27",
    );
    expect(draftCard.textContent).not.toContain("· Paid ");
    expect(within(draftCard).getByText("No payment notes added.")).toBeTruthy();
    expect(
      within(draftCard)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Edit draft", "Issue invoice", "Delete draft", "Print / Save as PDF"]);

    // Issued card actions & notes
    const issuedCard = screen.getByTestId("invoice-card-33333333-3333-4333-8333-333333333302");
    expect(within(issuedCard).getByText("Notes: Bank transfer")).toBeTruthy();
    expect(
      within(issuedCard)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["", "Mark as paid", "Void invoice", "Print / Save as PDF"]);
    // The empty one is the icon button beside the status pill, named by its aria-label.
    expect(
      within(issuedCard).getByRole("button", { name: "Restore INV-0002 to draft" }),
    ).toBeTruthy();

    // Paid unsynced card actions & paidDate meta part
    const paidUnsyncedCard = screen.getByTestId(
      "invoice-card-33333333-3333-4333-8333-333333333303",
    );
    expect(paidUnsyncedCard.textContent).toContain(
      "Issued 6 Nov 2026 · Due 6 Dec 2026 · Tax year 2026/27 · Paid 20 Nov 2026",
    );
    expect(
      within(paidUnsyncedCard)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual([
      "Add to Self Assessment",
      "Change paid date",
      "Mark as not paid",
      "Print / Save as PDF",
    ]);

    // Paid synced card actions
    const paidSyncedCard = screen.getByTestId("invoice-card-33333333-3333-4333-8333-333333333304");
    expect(within(paidSyncedCard).getByText("Added to Self Assessment")).toBeTruthy();
    expect(
      within(paidSyncedCard)
        .getByRole("link", { name: "View in Self Assessment" })
        .getAttribute("href"),
    ).toBe("/app/self-assessment");
    expect(
      within(paidSyncedCard)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Change paid date", "Mark as not paid", "Print / Save as PDF"]);

    // Void card actions & empty-string notes fallback
    const voidCard = screen.getByTestId("invoice-card-33333333-3333-4333-8333-333333333305");
    expect(within(voidCard).getByText("No payment notes added.")).toBeTruthy();
    expect(
      within(voidCard)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["", "Print / Save as PDF"]);
    expect(within(voidCard).getByRole("button", { name: /^Restore .+ to draft$/ })).toBeTruthy();
  });

  it("pins all five request body builders, validation guards, and settings fallbacks", () => {
    const onCreateWorkLog = vi.fn();
    const onUpdateWorkLog = vi.fn();
    const onCreateInvoice = vi.fn();
    const onUpdateInvoice = vi.fn();
    const onUpdateSettings = vi.fn();

    const editableWorkLog = makeWorkLog({
      id: "22222222-2222-4222-8222-222222222201",
      description: "Original description",
      hoursWorked: 2,
      hourlyRate: 70,
      amount: 140,
      updatedAt: "2026-11-18T17:00:00.000Z",
    });

    const draftInvoice = makeInvoice({
      id: "33333333-3333-4333-8333-333333333301",
      status: "draft",
      clientName: "Draft Client",
      vatRatePct: 20,
      notes: "Existing note",
      updatedAt: "2026-11-15T09:00:00.000Z",
    });

    const ui = (isSubmitting: boolean) => (
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={baseSettings}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={[editableWorkLog]}
        invoices={[draftInvoice]}
        todayIso="2026-11-21"
        isSubmitting={isSubmitting}
        onCreateWorkLog={onCreateWorkLog}
        onUpdateWorkLog={onUpdateWorkLog}
        onCreateInvoice={onCreateInvoice}
        onUpdateInvoice={onUpdateInvoice}
        onUpdateSettings={onUpdateSettings}
      />
    );
    const { rerender } = render(ui(false));

    // 1. Create work log: whitespace-only description does not submit
    openLogWork();
    fireEvent.change(screen.getByLabelText("Work description"), { target: { value: "   " } });
    fireEvent.submit(screen.getByTestId("add-work-log-form"));
    expect(onCreateWorkLog).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Work description"), {
      target: { value: "  API audit  " },
    });
    fireEvent.change(screen.getByLabelText("Client name (optional)"), {
      target: { value: "  Acme Ltd  " },
    });
    fireEvent.change(screen.getByLabelText("Hours worked"), { target: { value: "2.5" } });
    fireEvent.change(screen.getByLabelText("Hourly rate (£)"), { target: { value: "90" } });
    fireEvent.submit(screen.getByTestId("add-work-log-form"));
    expect(onCreateWorkLog).toHaveBeenCalledWith({
      date: "2026-11-21",
      description: "API audit",
      hoursWorked: 2.5,
      hourlyRate: 90,
      clientName: "Acme Ltd",
      notes: null,
      incomeSource: "self-employed",
    });
    // The save runs and settles with no error, so Log work closes.
    rerender(ui(true));
    rerender(ui(false));

    // 2. Update work log: trims description and sends If-Match
    const row = screen.getByTestId(`work-log-row-${editableWorkLog.id}`);
    fireEvent.click(within(row).getByRole("button", { name: /^Edit / }));
    fireEvent.change(within(row).getByLabelText("Edit work description"), {
      target: { value: "  Updated description  " },
    });
    fireEvent.change(within(row).getByLabelText("Edit hours worked"), { target: { value: "4" } });
    fireEvent.change(within(row).getByLabelText("Edit hourly rate"), { target: { value: "75" } });
    fireEvent.click(within(row).getByRole("button", { name: "Save entry" }));
    expect(onUpdateWorkLog).toHaveBeenCalledWith(
      editableWorkLog.id,
      { description: "Updated description", hoursWorked: 4, hourlyRate: 75, notes: null },
      '"2026-11-18T17:00:00.000Z"',
    );

    // 3. Create invoice: invalid without selected entries or blank clientName; VAT > 100 blocks submit with a field line; valid empty VAT sends null
    openCreateInvoice();
    fireEvent.change(screen.getByLabelText("Client name"), { target: { value: "  Client X  " } });
    // The client's one entry starts ticked, so clear it first.
    fireEvent.click(screen.getByLabelText("Original description"));
    fireEvent.submit(screen.getByTestId("create-draft-invoice-form"));
    expect(onCreateInvoice).not.toHaveBeenCalled();
    expect(screen.getByText("Select at least one work log entry.")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Original description"));
    expect(screen.queryByText("Select at least one work log entry.")).toBeNull();
    fireEvent.change(screen.getByLabelText("Client email (optional)"), {
      target: { value: "  billing@clientx.example  " },
    });
    fireEvent.change(screen.getByLabelText("Client address (optional)"), {
      target: { value: "   " },
    });
    fireEvent.change(screen.getByLabelText("VAT rate (%)"), { target: { value: "105" } });
    fireEvent.change(screen.getByLabelText("Payment notes (optional)"), {
      target: { value: "  BACS only  " },
    });
    fireEvent.submit(screen.getByTestId("create-draft-invoice-form"));
    expect(onCreateInvoice).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Enter a VAT rate between 0 and 100 with up to two decimal places, or leave it empty.",
      ),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("VAT rate (%)"), { target: { value: "" } });
    fireEvent.submit(screen.getByTestId("create-draft-invoice-form"));
    expect(onCreateInvoice).toHaveBeenCalledWith({
      workLogEntryIds: [editableWorkLog.id],
      clientName: "Client X",
      clientEmail: "billing@clientx.example",
      clientAddress: null,
      issueDate: "2026-11-21",
      vatRatePct: null,
      notes: "BACS only",
    });

    // 4. Update draft invoice on Invoices tab
    const card = screen.getByTestId(`invoice-card-${draftInvoice.id}`);
    fireEvent.click(within(card).getByRole("button", { name: "Edit draft" }));
    fireEvent.change(screen.getByTestId(`edit-invoice-client-${draftInvoice.id}`), {
      target: { value: "  Renamed Client  " },
    });
    fireEvent.change(screen.getByTestId(`edit-invoice-vat-${draftInvoice.id}`), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByTestId(`edit-invoice-notes-${draftInvoice.id}`), {
      target: { value: "   " },
    });
    fireEvent.click(within(card).getByRole("button", { name: "Save draft changes" }));
    expect(onUpdateInvoice).toHaveBeenCalledWith(
      draftInvoice.id,
      { clientName: "Renamed Client", vatRatePct: 5, notes: null },
      '"2026-11-15T09:00:00.000Z"',
    );

    // 5. Settings: blank prefix -> "INV-"; seq "0" and terms "-1" show field lines and send nothing
    const settingsTab = screen.getByRole("tab", { name: /Invoicing settings/i });
    fireEvent.pointerDown(settingsTab, { button: 0 });
    fireEvent.keyDown(settingsTab, { key: "Enter", code: "Enter" });

    fireEvent.change(screen.getByLabelText("Default hourly rate (£)"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Business name"), { target: { value: "   " } });
    fireEvent.change(screen.getByLabelText("Business email"), { target: { value: "  a@b.uk " } });
    fireEvent.change(screen.getByLabelText("Business address"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("VAT number (optional)"), { target: { value: "   " } });
    fireEvent.change(screen.getByLabelText("Invoice prefix"), { target: { value: "   " } });
    fireEvent.change(screen.getByLabelText("Next invoice number"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Default payment terms (days)"), {
      target: { value: "-1" },
    });
    fireEvent.submit(screen.getByTestId("invoicing-settings-form"));
    expect(onUpdateSettings).not.toHaveBeenCalled();
    expect(
      screen.getByText("Enter the next invoice number as a whole number from 1 to 999,999,999."),
    ).toBeTruthy();
    expect(
      screen.getByText("Enter payment terms as a whole number of days from 0 to 365."),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Next invoice number"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Default payment terms (days)"), {
      target: { value: "30" },
    });
    fireEvent.submit(screen.getByTestId("invoicing-settings-form"));
    expect(onUpdateSettings).toHaveBeenLastCalledWith(
      {
        defaultHourlyRate: null,
        businessName: null,
        businessAddress: null,
        businessEmail: "a@b.uk",
        vatNumber: null,
        invoicePrefix: "INV-",
        nextInvoiceSequence: 1,
        defaultPaymentTermsDays: 30,
      },
      '"2026-11-15T10:00:00.000Z"',
    );

    // Settings valid zero payment terms stays 0
    fireEvent.change(screen.getByLabelText("Default payment terms (days)"), {
      target: { value: "0" },
    });
    fireEvent.submit(screen.getByTestId("invoicing-settings-form"));
    expect(onUpdateSettings).toHaveBeenLastCalledWith(
      expect.objectContaining({ defaultPaymentTermsDays: 0 }),
      '"2026-11-15T10:00:00.000Z"',
    );
  });

  it("pins CSV file names, filtered row mapping, and print sheet fallback heading", async () => {
    const user = userEvent.setup();
    const printSpy = vi.fn();
    const origPrint = window.print;
    window.print = printSpy;

    const billedEntry = makeWorkLog({
      id: "22222222-2222-4222-8222-222222222201",
      date: "2026-11-05",
      description: "Billed item",
      hoursWorked: 5,
      hourlyRate: 80,
      amount: 400,
      clientName: "Albion Retail",
      invoiceId: "33333333-3333-4333-8333-333333333301",
    });

    const invoices: Array<InvoiceDto> = [
      makeInvoice({
        id: "33333333-3333-4333-8333-333333333301",
        invoiceNumber: "INV-0001",
        status: "paid",
        clientName: "Albion Retail",
        clientEmail: null,
        clientAddress: null,
        issueDate: "2026-11-06",
        dueDate: "2026-12-06",
        paidDate: "2026-11-20",
        taxYear: "2026/27",
        totalHours: 5,
        subtotal: 400,
        vatRatePct: null,
        vatAmount: 0,
        total: 400,
        notes: null,
        entries: [billedEntry],
      }),
    ];

    const workLogs: Array<WorkLogEntryDto> = [
      billedEntry,
      makeWorkLog({
        id: "22222222-2222-4222-8222-222222222202",
        date: "2026-11-18",
        description: "Unbilled item",
        hoursWorked: 2,
        hourlyRate: 75,
        amount: 150,
        clientName: null,
        invoiceId: null,
      }),
    ];

    try {
      render(
        <InvoicingWorkspace
          invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
          settings={{
            ...baseSettings,
            businessName: null,
            businessAddress: null,
            businessEmail: null,
            vatNumber: null,
          }}
          settingsEtag={null}
          workLogs={workLogs}
          invoices={invoices}
          todayIso="2026-11-21"
        />,
      );

      // Filter to billed before exporting work log CSV
      await user.selectOptions(screen.getByLabelText("Filter entries"), "billed");
      fireEvent.click(screen.getByTestId("export-work-logs-csv-btn"));
      expect(downloadCsvMock).toHaveBeenLastCalledWith(
        "work-log-2026-11-21.csv",
        [
          "date,description,hoursWorked,hourlyRate,amount,invoiceNumber,status,clientName",
          "2026-11-05,Billed item,5.00,80.00,400.00,INV-0001,billed,Albion Retail",
        ].join("\r\n"),
      );

      // Export invoices CSV on Invoices tab
      const invoicesTab = screen.getByRole("tab", { name: /Invoices/i });
      fireEvent.pointerDown(invoicesTab, { button: 0 });
      fireEvent.keyDown(invoicesTab, { key: "Enter", code: "Enter" });
      fireEvent.click(screen.getByTestId("export-invoices-csv-btn"));
      expect(downloadCsvMock).toHaveBeenLastCalledWith(
        "invoices-2026-11-21.csv",
        [
          "invoiceNumber,status,clientName,issueDate,dueDate,paidDate,taxYear,totalHours,subtotal,vatRatePct,vatAmount,total",
          "INV-0001,paid,Albion Retail,2026-11-06,2026-12-06,2026-11-20,2026/27,5.00,400.00,,0.00,400.00",
        ].join("\r\n"),
      );

      // Print sheet with null businessName -> "Self-employed invoice", optional fields omitted
      fireEvent.click(screen.getByTestId("print-invoice-33333333-3333-4333-8333-333333333301"));
      expect(printSpy).not.toHaveBeenCalled();
      const sheet = screen.getByTestId("invoice-print-sheet");
      expect(within(sheet).getByText("Self-employed invoice")).toBeTruthy();
      expect(sheet.textContent).not.toContain("VAT number");
      expect(sheet.textContent).not.toContain("Payment details");
      expect(within(sheet).getByText("Paid date").nextElementSibling?.textContent).toBe(
        "20 Nov 2026",
      );
      fireEvent.click(screen.getByTestId("print-invoice-now-btn"));
      expect(printSpy).toHaveBeenCalledTimes(1);
    } finally {
      window.print = origPrint;
    }
  });
});
