import type { InvoiceDto, InvoicingSettingsDto, WorkLogEntryDto } from "@flump/api-contract";
import {
  INVOICE_REFUSALS,
  INVOICING_FIELD_MESSAGES as LINES,
} from "@flump/finance-engine/invoicing";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { clearDate, offersDate, pickDate } from "~/testUtils/pickDate";
import { InvoicingWorkspace } from "./InvoicingWorkspace";
import type { InvoicingWorkspaceProps } from "./InvoicingWorkspace";
import { filterBar } from "./InvoicingWorkspace.styles";

const NOTHING_IN_SELF_ASSESSMENT = { otherIncomeTaxYears: [], invoiceRecords: [] };

const HOURS_LINE = LINES.hours;
const RATE_LINE = LINES.rate;

const settingsFixture: InvoicingSettingsDto = {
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

const workLogsFixture: Array<WorkLogEntryDto> = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    date: "2026-11-18",
    description: "Frontend accessibility pass",
    hoursWorked: 10,
    hourlyRate: 62.5,
    amount: 625,
    clientName: "Britannia Media Ltd",
    incomeSource: "self-employed",
    invoiceId: null,
    notes: null,
    createdAt: "2026-11-18T17:00:00.000Z",
    updatedAt: "2026-11-18T17:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    date: "2026-11-19",
    description: "Backend contract wiring",
    hoursWorked: 10,
    hourlyRate: 62.5,
    amount: 625,
    clientName: "Britannia Media Ltd",
    incomeSource: "self-employed",
    invoiceId: null,
    notes: null,
    createdAt: "2026-11-19T17:00:00.000Z",
    updatedAt: "2026-11-19T17:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    date: "2026-11-05",
    description: "Locked billed entry",
    hoursWorked: 5,
    hourlyRate: 80,
    amount: 400,
    clientName: "Albion Retail",
    incomeSource: "self-employed",
    invoiceId: "33333333-3333-4333-8333-333333333301",
    notes: null,
    createdAt: "2026-11-05T17:00:00.000Z",
    updatedAt: "2026-11-05T17:00:00.000Z",
  },
];

const invoicesFixture: Array<InvoiceDto> = [
  {
    id: "33333333-3333-4333-8333-333333333301",
    invoiceNumber: "INV-0001",
    status: "issued",
    clientName: "Albion Retail",
    clientEmail: "finance@albion.example",
    clientAddress: null,
    issueDate: "2026-11-06",
    dueDate: "2026-12-06",
    paidDate: null,
    taxYear: "2026/27",
    lineCount: 1,
    totalHours: 20,
    subtotal: 1250,
    vatRatePct: 20,
    vatAmount: 250,
    total: 1500,
    notes: "Payment within 30 days",
    taxRecordId: null,
    voidedLines: null,
    entries: [workLogsFixture[2]],
    createdAt: "2026-11-06T09:00:00.000Z",
    updatedAt: "2026-11-06T09:00:00.000Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    invoiceNumber: "INV-0002",
    status: "draft",
    clientName: "Draft Client Co",
    clientEmail: null,
    clientAddress: null,
    issueDate: "2026-11-15",
    dueDate: "2026-12-15",
    paidDate: null,
    taxYear: "2026/27",
    lineCount: 1,
    totalHours: 3.33,
    subtotal: 333.33,
    vatRatePct: null,
    vatAmount: 0,
    total: 333.33,
    notes: null,
    taxRecordId: null,
    voidedLines: null,
    entries: [],
    createdAt: "2026-11-15T09:00:00.000Z",
    updatedAt: "2026-11-15T09:00:00.000Z",
  },
];

/** Renders the page with no saved default rate and spies on every write a field line guards. */
const renderForValidation = () => {
  const handlers = {
    onCreateWorkLog: vi.fn(),
    onUpdateWorkLog: vi.fn(),
    onCreateInvoice: vi.fn(),
    onUpdateInvoice: vi.fn(),
  };
  render(
    <InvoicingWorkspace
      invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
      settings={{ ...settingsFixture, defaultHourlyRate: null }}
      settingsEtag='"2026-11-15T10:00:00.000Z"'
      workLogs={workLogsFixture}
      invoices={invoicesFixture}
      todayIso="2026-11-21"
      {...handlers}
    />,
  );
  return handlers;
};

/** The control is marked invalid and its aria-describedby names the element carrying `message`. */
function expectFieldLine(control: HTMLElement, message: string) {
  expect(control.getAttribute("aria-invalid")).toBe("true");
  const ids = control.getAttribute("aria-describedby")?.split(" ") ?? [];
  const described = ids.map((id) => document.getElementById(id)?.textContent ?? "");
  expect(described.some((text) => text.includes(message))).toBe(true);
}

/** The numbered entry's description in the 201-entry selection test ("Entry 007"). */
const entryName = (i: number) => `Entry ${String(i).padStart(3, "0")}`;

/** The numbered entry's box in Create invoice's list of work to bill. */
const selectBox = (i: number): HTMLElement => screen.getByLabelText(entryName(i));

/** The last two characters of each work log row's id, in the order drawn. */
const rows = () =>
  [...document.querySelectorAll('[data-testid^="work-log-row-"]')].map((row) =>
    row.getAttribute("data-testid")?.slice(-2),
  );

/** Four unbilled entries: Acme in August and September, Beta and one with no client in August. */
function narrowingEntries(): Array<WorkLogEntryDto> {
  const [a, b] = workLogsFixture;
  if (!a || !b) {
    throw new Error("no work log fixtures");
  }
  return [
    {
      ...a,
      id: "22222222-2222-4222-8222-0000000000a1",
      description: "Aug A",
      date: "2026-08-03",
      clientName: "Acme",
      invoiceId: null,
    },
    {
      ...a,
      id: "22222222-2222-4222-8222-0000000000a2",
      description: "Sep A",
      date: "2026-09-10",
      clientName: "Acme",
      invoiceId: null,
    },
    {
      ...b,
      id: "22222222-2222-4222-8222-0000000000b1",
      description: "Aug B",
      date: "2026-08-20",
      clientName: "Beta",
      invoiceId: null,
    },
    {
      ...b,
      id: "22222222-2222-4222-8222-0000000000c1",
      description: "Aug none",
      date: "2026-08-21",
      clientName: null,
      invoiceId: null,
    },
  ];
}

const ACME_IDS = ["22222222-2222-4222-8222-0000000000a1", "22222222-2222-4222-8222-0000000000a2"];

/** Opens the Log work dialog from the button above the work log. */
const openLogWork = () => fireEvent.click(screen.getByRole("button", { name: "Log work" }));

/** Opens the Create invoice dialog from the button above the work log. */
const openCreateInvoice = () =>
  fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));

const renderForSettings = () => {
  const onUpdateSettings = vi.fn();
  render(
    <InvoicingWorkspace
      invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
      settings={settingsFixture}
      settingsEtag='"2026-11-15T10:00:00.000Z"'
      workLogs={workLogsFixture}
      invoices={invoicesFixture}
      todayIso="2026-11-21"
      initialTab="settings"
      onUpdateSettings={onUpdateSettings}
    />,
  );
  return onUpdateSettings;
};

/** Opens Create invoice, checks it starts empty, then narrows to Acme from September and picks. */
const pickSomeWorkToBill = () => {
  openCreateInvoice();
  const dialog = within(screen.getByRole("dialog", { name: /^Create invoice / }));
  expect(dialog.getByTestId("invoice-pick-count").textContent).toMatch(/^2 selected/);
  expect(dialog.getByLabelText<HTMLSelectElement>("Client").value).toBe("Acme");
  expect(dialog.getByLabelText("From date").textContent).toBe("Select date");
  expect(dialog.getByLabelText<HTMLInputElement>("Client name").value).toBe("Acme");
  // August's entry is still ticked out of sight, but does not count.
  pickDate(dialog.getByLabelText("From date"), "2026-09-01");
  expect(dialog.getByTestId("invoice-pick-count").textContent).toMatch(/^1 selected/);
  // Each entry reads its date, client, hours and amount as one hint, the amount after a spoken " · ".
  const entry = within(dialog.getByRole("list", { name: "Unbilled work log entries" })).getByRole(
    "checkbox",
  );
  const hintId = entry.getAttribute("aria-describedby") ?? "";
  expect(document.getElementById(hintId)?.textContent).toMatch(/ · Acme · [\d.]+ hrs · £[\d,.]+$/);
  return dialog;
};

/** The workspace on these work entries and no invoices. */
const workspaceWith = (workLogs: Array<WorkLogEntryDto>) => (
  <InvoicingWorkspace
    invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
    settings={settingsFixture}
    settingsEtag='"2026-11-15T10:00:00.000Z"'
    workLogs={workLogs}
    invoices={[]}
    todayIso="2026-11-21"
  />
);

describe("InvoicingWorkspace (E37 S2)", () => {
  // The "Mark as paid" dialog reads today in London as it opens: midday on the fixtures' today.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-21T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opened from Home's Log work, opens Log work with the description focused", () => {
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        initialTab="settings"
        startLogging
      />,
    );
    expect(screen.getByRole("dialog", { name: "Log work" })).toBeTruthy();
    // The dialog's own first focus lands there: no wait for a later frame.
    expect(document.activeElement).toBe(screen.getByTestId("work-log-description"));
  });

  it("renders the 4 KPI strip figures from @repo/finance-engine and the VAT helper line", () => {
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
      />,
    );

    // Working:
    // Unbilled hours: 10 + 10 = 20.00 hrs across 2 unbilled entries
    // Unbilled amount: £625 + £625 = £1,250
    // Outstanding issued invoices: INV-0001 total = £1,500 (1 issued)
    expect(screen.getAllByText("20.00 hrs").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId(`work-log-row-${workLogsFixture[0].id}`).textContent).toContain(
      "18 Nov 2026",
    );
    expect(screen.getByTestId(`work-log-row-${workLogsFixture[0].id}`).textContent).not.toContain(
      "2026-11-18",
    );
    openLogWork();
    expect(screen.getByLabelText("Date worked").textContent).toBe("21 Nov 2026");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    // Matching any count, so a wrong count fails on its value, not on a missing element.
    expect(screen.getAllByText(/^\d+ unbilled entries$/).map((el) => el.textContent)).toEqual([
      "2 unbilled entries",
    ]);
    expect(screen.getAllByText("£1,250").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("£1,500").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/^\d+ issued$/).map((el) => el.textContent)).toEqual(["1 issued"]);

    // Owner-approved helper line beside VAT rate input (never defaulted or suggested)
    openCreateInvoice();
    expect(screen.getAllByText("Leave empty for no VAT.").length).toBeGreaterThanOrEqual(1);
    const vatInput = screen.getByLabelText("VAT rate (%)") as HTMLInputElement;
    expect(vatInput.value).toBe("");
  });

  it("shows the notice slot below the work, and no strip or filters until there is some", () => {
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag={null}
        workLogs={[]}
        invoices={[]}
        todayIso="2026-11-21"
        notice={<p>Slot content</p>}
      />,
    );
    const slot = screen.getByText("Slot content");
    const tabs = screen.getByRole("tablist", { name: "Invoicing sections" });
    // The slot comes after the tabs and their panel in document order.
    expect(slot.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(screen.queryByText("Unbilled hours")).toBeNull();
    expect(screen.queryByLabelText("Client")).toBeNull();
  });

  it("submits a new work log entry with pre-filled default hourly rate and live line amount", () => {
    const onCreateWorkLog = vi.fn();
    const ui = (extra: Partial<InvoicingWorkspaceProps> = {}) => (
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        onCreateWorkLog={onCreateWorkLog}
        {...extra}
      />
    );
    const { rerender } = render(ui());

    openLogWork();
    expect(document.activeElement).toBe(screen.getByTestId("work-log-description"));
    fireEvent.change(screen.getByLabelText("Work description"), {
      target: { value: "Schema migration review" },
    });
    fireEvent.change(screen.getByLabelText("Hours worked"), {
      target: { value: "3.5" },
    });
    // Working: 3.5 hours x £80 default rate = £280
    expect(screen.getByTestId("live-entry-amount").textContent).toContain("Line amount: £280");

    fireEvent.click(screen.getByRole("button", { name: "Add work entry" }));
    expect(onCreateWorkLog).toHaveBeenCalledWith({
      date: "2026-11-21",
      description: "Schema migration review",
      hoursWorked: 3.5,
      hourlyRate: 80,
      clientName: null,
      notes: null,
      incomeSource: "self-employed",
    });
    // The dialog waits for the save, and closes once it has run with no error.
    expect(screen.getByRole("dialog", { name: "Log work" })).toBeTruthy();
    rerender(ui({ isSubmitting: true }));
    expect(screen.getByRole("dialog", { name: "Log work" })).toBeTruthy();
    rerender(ui({ isSubmitting: false }));
    expect(screen.queryByRole("dialog", { name: "Log work" })).toBeNull();
  });

  it("keeps Log work open with the typed words and shows the error when the save is refused", () => {
    const onCreateWorkLog = vi.fn();
    const refusal =
      "That change could not be saved. The page has been refreshed with the latest details.";
    const ui = (extra: Partial<InvoicingWorkspaceProps> = {}) => (
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        onCreateWorkLog={onCreateWorkLog}
        {...extra}
      />
    );
    const { rerender } = render(ui());
    openLogWork();
    fireEvent.change(screen.getByLabelText("Work description"), { target: { value: "Audit" } });
    fireEvent.click(screen.getByRole("button", { name: "Add work entry" }));
    expect(onCreateWorkLog).toHaveBeenCalledTimes(1);
    rerender(ui({ isSubmitting: true }));
    rerender(ui({ isSubmitting: false, actionError: refusal }));
    const dialog = screen.getByRole("dialog", { name: "Log work" });
    expect(within(dialog).getByTestId("log-work-error").textContent).toBe(`Error: ${refusal}`);
    expect(within(dialog).getByLabelText("Work description")).toHaveProperty("value", "Audit");
    // Closing drops the line; the next opening starts without it.
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    openLogWork();
    expect(screen.queryByTestId("log-work-error")).toBeNull();
  });

  it("stops waiting on a save once Log work is closed, so a later action leaves a reopened form alone", () => {
    const onCreateWorkLog = vi.fn();
    const ui = (extra: Partial<InvoicingWorkspaceProps> = {}) => (
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        onCreateWorkLog={onCreateWorkLog}
        {...extra}
      />
    );
    const { rerender } = render(ui());
    openLogWork();
    fireEvent.change(screen.getByLabelText("Work description"), { target: { value: "Audit" } });
    fireEvent.click(screen.getByRole("button", { name: "Add work entry" }));
    rerender(ui({ isSubmitting: true }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Log work" })).getByRole("button", {
        name: "Cancel",
      }),
    );
    // Log work cannot be reopened while the save runs.
    expect(screen.getByTestId("log-work-btn")).toHaveProperty("disabled", true);
    rerender(ui({ isSubmitting: false }));
    openLogWork();
    fireEvent.change(screen.getByLabelText("Work description"), { target: { value: "Review" } });
    // Another action runs and settles: the reopened form keeps its words and stays open.
    rerender(ui({ isSubmitting: true }));
    rerender(ui({ isSubmitting: false }));
    const dialog = screen.getByRole("dialog", { name: "Log work" });
    expect(within(dialog).getByLabelText("Work description")).toHaveProperty("value", "Review");
  });

  it("adds, shows and edits the optional extra detail on a work entry", () => {
    const onCreateWorkLog = vi.fn();
    const onUpdateWorkLog = vi.fn();
    const [first, ...rest] = workLogsFixture;
    if (!first) {
      throw new Error("fixture has no entries");
    }
    const ui = (extra: Partial<InvoicingWorkspaceProps> = {}) => (
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={[{ ...first, notes: "Checked every form\nFixed two labels" }, ...rest]}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        onCreateWorkLog={onCreateWorkLog}
        onUpdateWorkLog={onUpdateWorkLog}
        {...extra}
      />
    );
    const { rerender } = render(ui());

    // The saved detail shows under the description, line breaks kept.
    const shown = document.querySelector(`[data-testid="work-log-notes-${first.id}"]`);
    expect(shown?.textContent).toBe("Checked every form\nFixed two labels");

    openLogWork();
    fireEvent.change(screen.getByLabelText("Work description"), { target: { value: "Review" } });
    fireEvent.change(screen.getByLabelText("Extra detail (optional)"), {
      target: { value: "  Went through the checkout  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add work entry" }));
    expect(onCreateWorkLog).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Review", notes: "Went through the checkout" }),
    );
    rerender(ui({ isSubmitting: true }));
    rerender(ui({ isSubmitting: false }));
    // The add form empties the detail with the description, ready for the next entry.
    openLogWork();
    expect(screen.getByLabelText("Extra detail (optional)")).toHaveProperty("value", "");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    const row = screen.getByTestId(`work-log-row-${first.id}`);
    fireEvent.click(within(row).getByRole("button", { name: /^Edit / }));
    const detail = within(row).getByLabelText("Extra detail (optional)");
    expect(detail).toHaveProperty("value", "Checked every form\nFixed two labels");
    fireEvent.change(detail, { target: { value: "" } });
    fireEvent.click(within(row).getByRole("button", { name: "Save entry" }));
    expect(onUpdateWorkLog).toHaveBeenCalledWith(
      first.id,
      expect.objectContaining({ notes: null }),
      '"2026-11-18T17:00:00.000Z"',
    );
  });

  it("refuses extra detail over 2,000 characters with a field line", () => {
    const onCreateWorkLog = vi.fn();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        onCreateWorkLog={onCreateWorkLog}
      />,
    );
    openLogWork();
    fireEvent.change(screen.getByLabelText("Work description"), { target: { value: "Review" } });
    const detail = screen.getByLabelText("Extra detail (optional)");
    fireEvent.change(detail, { target: { value: "x".repeat(2001) } });
    fireEvent.click(screen.getByRole("button", { name: "Add work entry" }));
    expect(onCreateWorkLog).not.toHaveBeenCalled();
    expectFieldLine(detail, "Keep the extra detail to 2,000 characters or fewer.");
  });

  it("builds a draft invoice from selected unbilled entries with optional user-entered VAT rate", () => {
    const onCreateInvoice = vi.fn();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        onCreateInvoice={onCreateInvoice}
      />,
    );

    openCreateInvoice();
    // The client of the newest work, with that client's work ticked.
    expect(screen.getByLabelText<HTMLInputElement>("Client name").value).toBe(
      "Britannia Media Ltd",
    );
    expect(screen.getByLabelText("Frontend accessibility pass").matches(":checked")).toBe(true);
    expect(screen.getByLabelText("Backend contract wiring").matches(":checked")).toBe(true);

    fireEvent.change(screen.getByLabelText("Client name"), {
      target: { value: "Britannia Media Ltd" },
    });
    fireEvent.change(screen.getByLabelText("VAT rate (%)"), {
      target: { value: "20" },
    });

    // Section 10 worked example 1: subtotal £1,250, VAT at 20% = £250, total = £1,500, plus VAT number GB123456789
    const totalsBox = screen.getByTestId("draft-invoice-totals");
    expect(totalsBox.textContent).toContain("GB123456789");
    expect(totalsBox.textContent).toContain("VAT (20%)");
    expect(totalsBox.textContent).toContain("£250");
    expect(totalsBox.textContent).toContain("£1,500");

    fireEvent.click(screen.getByRole("button", { name: "Create draft invoice" }));
    expect(onCreateInvoice).toHaveBeenCalledWith({
      workLogEntryIds: [
        "22222222-2222-4222-8222-222222222201",
        "22222222-2222-4222-8222-222222222202",
      ],
      clientName: "Britannia Media Ltd",
      clientEmail: null,
      clientAddress: null,
      issueDate: "2026-11-21",
      vatRatePct: 20,
      notes: null,
    });
  });

  it("Select all shown stops at the engine's 200 entries, with a line, and a ticked entry still clears", () => {
    const base = workLogsFixture[0];
    if (!base) {
      throw new Error("no work log fixture");
    }
    const entries: Array<WorkLogEntryDto> = Array.from({ length: 201 }, (_, i) => ({
      ...base,
      id: `22222222-2222-4222-8222-${String(i).padStart(12, "0")}`,
      description: entryName(i),
    }));
    const onCreateInvoice = vi.fn();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={entries}
        invoices={[]}
        todayIso="2026-11-21"
        onCreateInvoice={onCreateInvoice}
      />,
    );
    openCreateInvoice();
    const all = screen.getByRole("checkbox", { name: "Select all shown (201)" });
    // One client's work starts ticked: the first 200 shown, the most one invoice takes.
    expect(screen.getByTestId("work-log-selection-full").textContent).toBe(
      "A draft invoice takes up to 200 entries. Clear one to select another.",
    );
    expect(screen.getByTestId("invoice-pick-count").textContent).toContain("200 selected");
    expect(selectBox(200).hasAttribute("disabled")).toBe(true);
    expect(selectBox(0).hasAttribute("disabled")).toBe(false);
    // Every shown entry that fits is picked: the box reads ticked, and a click clears them all.
    expect(all).toHaveProperty("indeterminate", false);
    expect(all.matches(":checked")).toBe(true);
    fireEvent.click(all);
    expect(screen.getByTestId("invoice-pick-count").textContent).toContain("0 selected");
    fireEvent.click(all);
    expect(screen.getByTestId("invoice-pick-count").textContent).toContain("200 selected");
    fireEvent.click(selectBox(200));
    expect(selectBox(200).matches(":checked")).toBe(false);

    // Clearing one makes room for another.
    fireEvent.click(selectBox(0));
    expect(screen.queryByTestId("work-log-selection-full")).toBeNull();
    fireEvent.click(selectBox(200));
    expect(selectBox(200).matches(":checked")).toBe(true);

    fireEvent.change(screen.getByLabelText("Client name"), { target: { value: "Albion Retail" } });
    fireEvent.click(screen.getByRole("button", { name: "Create draft invoice" }));
    expect(onCreateInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ workLogEntryIds: entries.slice(1).map((entry) => entry.id) }),
    );
  }, 30_000);

  it("narrows the list and the work to bill by client and dates, and Create invoice starts from the list's", () => {
    const entries = narrowingEntries();
    const onCreateInvoice = vi.fn();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={entries}
        invoices={[]}
        todayIso="2026-11-21"
        onCreateInvoice={onCreateInvoice}
      />,
    );
    const client = screen.getByLabelText("Client");
    expect([...client.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      "All clients",
      "Acme",
      "Beta",
      "No client set",
    ]);
    fireEvent.change(client, { target: { value: "Acme" } });
    expect(rows()).toEqual(["a1", "a2"]);
    pickDate(screen.getByLabelText("To date"), "2026-08-31");
    expect(rows()).toEqual(["a1"]);

    openCreateInvoice();
    const dialog = within(screen.getByRole("dialog", { name: /^Create invoice / }));
    // Started from the list's client and dates, with the client name filled in.
    expect(dialog.getByLabelText<HTMLInputElement>("Client name").value).toBe("Acme");
    expect(dialog.getAllByRole("checkbox").map((box) => box.getAttribute("id"))).toEqual([
      "select-all-shown",
      "select-work-log-22222222-2222-4222-8222-0000000000a1",
    ]);
    // Widened in the dialog only: the list keeps its own filters.
    clearDate(dialog.getByLabelText("To date"));
    fireEvent.click(dialog.getByRole("checkbox", { name: "Select all shown (2)" }));
    fireEvent.click(dialog.getByRole("button", { name: "Create draft invoice" }));
    expect(onCreateInvoice).toHaveBeenCalledWith(
      expect.objectContaining({
        clientName: "Acme",
        workLogEntryIds: [
          "22222222-2222-4222-8222-0000000000a1",
          "22222222-2222-4222-8222-0000000000a2",
        ],
      }),
    );
  });

  it("bills only the work it shows, and the client name follows the dialog's client until typed", () => {
    const onCreateInvoice = vi.fn();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={narrowingEntries()}
        invoices={[]}
        todayIso="2026-11-21"
        onCreateInvoice={onCreateInvoice}
      />,
    );
    openCreateInvoice();
    const dialog = within(screen.getByRole("dialog", { name: /^Create invoice / }));
    const name = dialog.getByLabelText<HTMLInputElement>("Client name");
    // It starts on Acme, whose September entry is the newest, with both of Acme's ticked.
    expect(name.value).toBe("Acme");
    expect(dialog.getByTestId("invoice-pick-count").textContent).toMatch(/^2 selected/);
    fireEvent.change(dialog.getByLabelText("Client"), { target: { value: "" } });
    fireEvent.click(dialog.getByRole("checkbox", { name: "Select all shown (4)" }));
    // Four entries of 10 hours each: 4 x 10 = 40 hours.
    expect(dialog.getByTestId("invoice-pick-count").textContent).toBe("4 selected (40.00 hrs)");
    // Narrowed to Acme: only Acme's are ticked.
    fireEvent.change(dialog.getByLabelText("Client"), { target: { value: "Acme" } });
    expect(dialog.getByTestId("invoice-pick-count").textContent).toMatch(/^2 selected/);
    expect(name.value).toBe("Acme");
    fireEvent.change(dialog.getByLabelText("Client"), { target: { value: "Beta" } });
    expect(name.value).toBe("Beta");
    // Typed words are never overwritten.
    fireEvent.change(name, { target: { value: "Beta Holdings" } });
    fireEvent.change(dialog.getByLabelText("Client"), { target: { value: "Acme" } });
    expect(name.value).toBe("Beta Holdings");
    fireEvent.click(dialog.getByRole("button", { name: "Create draft invoice" }));
    expect(onCreateInvoice).toHaveBeenCalledTimes(1);
    expect(onCreateInvoice.mock.calls[0]?.[0]).toMatchObject({
      clientName: "Beta Holdings",
      workLogEntryIds: ACME_IDS,
    });
  });

  it("starts Create invoice afresh after Cancel or Escape", () => {
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={narrowingEntries()}
        invoices={[]}
        todayIso="2026-11-21"
        onCreateInvoice={vi.fn()}
      />,
    );
    fireEvent.click(pickSomeWorkToBill().getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: /^Create invoice / })).toBeNull();
    const reopened = pickSomeWorkToBill();
    // What was typed goes too: the next opening may start on another client's work.
    const typed = ["Client name", "Client email (optional)", "Client address (optional)"];
    for (const label of [...typed, "VAT rate (%)", "Payment notes (optional)"]) {
      fireEvent.change(reopened.getByLabelText(label), { target: { value: "20" } });
    }
    pickDate(reopened.getByLabelText("Issue date"), "2026-11-05");
    expect(reopened.getByLabelText("Issue date").textContent).toContain("5 Nov 2026");
    fireEvent.keyDown(reopened.getByLabelText("Client name"), { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /^Create invoice / })).toBeNull();
    const again = pickSomeWorkToBill();
    for (const label of [...typed.slice(1), "VAT rate (%)", "Payment notes (optional)"]) {
      expect(again.getByLabelText<HTMLInputElement>(label).value).toBe("");
    }
    expect(again.getByLabelText("Issue date").textContent).toContain("21 Nov 2026");
  });

  it("starts Create invoice on the newest unbilled client when the list's has nothing left to bill", () => {
    const entries = narrowingEntries().map((entry) =>
      entry.clientName === "Beta"
        ? { ...entry, invoiceId: "33333333-3333-4333-8333-333333333333" }
        : entry,
    );
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={entries}
        invoices={[]}
        todayIso="2026-11-21"
        onCreateInvoice={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Client"), { target: { value: "Beta" } });
    openCreateInvoice();
    const dialog = within(screen.getByRole("dialog", { name: /^Create invoice / }));
    expect(dialog.getByLabelText<HTMLSelectElement>("Client").value).toBe("Acme");
    expect(dialog.getByLabelText<HTMLInputElement>("Client name").value).toBe("Acme");
  });

  it("falls back to all clients when the filtered client's entries have gone", () => {
    const entries = narrowingEntries();
    const { rerender } = render(workspaceWith(entries));
    fireEvent.change(screen.getByLabelText("Client"), { target: { value: "Beta" } });
    expect(rows()).toEqual(["b1"]);
    // Beta's one entry is deleted elsewhere: the filter reads All clients and shows every entry.
    rerender(workspaceWith(entries.filter((entry) => entry.clientName !== "Beta")));
    expect(screen.getByLabelText<HTMLSelectElement>("Client").value).toBe("");
    expect(rows()).toEqual(["a1", "a2", "c1"]);
  });

  it("says when the date range runs backwards, under To date, in a group named Date worked", () => {
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={narrowingEntries()}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );
    const group = screen.getByRole("group", { name: "Date worked" });
    const to = within(group).getByLabelText("To date");
    pickDate(within(group).getByLabelText("From date"), "2026-09-10");
    pickDate(to, "2026-09-10");
    // The same day is a range of one day.
    expect(to.getAttribute("aria-invalid")).toBeNull();
    expect(rows()).toEqual(["a2"]);
    pickDate(to, "2026-09-09");
    expect(to.getAttribute("aria-invalid")).toBe("true");
    const line = screen.getByTestId("work-log-filter-to-error");
    expect(line.textContent).toBe("The to date must be on or after the from date.");
    expect(to.getAttribute("aria-describedby")).toContain(line.id);
  });

  it("puts the client under the description, and leaves it out when there is none", () => {
    const [first, second] = narrowingEntries();
    if (!first || !second) {
      throw new Error("expected two entries");
    }
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={[
          { ...first, clientName: "Acme Ltd" },
          { ...second, clientName: null },
        ]}
        invoices={[]}
        todayIso="2026-11-21"
      />,
    );
    expect(screen.getByRole("row", { name: /Aug A/ }).textContent).toContain("Client: Acme Ltd");
    expect(screen.getByRole("row", { name: /Sep A/ }).textContent).not.toContain("Client:");
  });

  it("edits from the pencil, and deletes from the bin only once the confirm is accepted", () => {
    const onDeleteWorkLog = vi.fn();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={narrowingEntries()}
        invoices={[]}
        todayIso="2026-11-21"
        onDeleteWorkLog={onDeleteWorkLog}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit Aug A" }));
    expect(screen.getByLabelText<HTMLInputElement>("Edit work description").value).toBe("Aug A");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(screen.getByRole("button", { name: "Delete Sep A" }));
    const confirm = screen.getByRole("alertdialog", { name: "Delete Sep A?" });
    expect(onDeleteWorkLog).not.toHaveBeenCalled();
    const accept = within(confirm).getByRole("button", { name: "Delete work entry" });
    expect(document.activeElement).toBe(accept);
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(onDeleteWorkLog).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete Sep A" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete work entry" }));
    expect(onDeleteWorkLog).toHaveBeenCalledTimes(1);
    expect(onDeleteWorkLog).toHaveBeenCalledWith(ACME_IDS[1]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("keeps Create invoice shut while a save runs", () => {
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={narrowingEntries()}
        invoices={[]}
        todayIso="2026-11-21"
        isSubmitting
      />,
    );
    expect(screen.getByRole("button", { name: "Create invoice" })).toHaveProperty("disabled", true);
  });

  it("checks the paid date in the confirm dialog and sends the date picked", () => {
    const onMarkInvoicePaid = vi.fn();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        initialTab="invoices"
        onMarkInvoicePaid={onMarkInvoicePaid}
      />,
    );

    fireEvent.click(screen.getByTestId("mark-paid-33333333-3333-4333-8333-333333333301"));
    const dialog = screen.getByRole("dialog", { name: "Mark INV-0001 as paid?" });
    const field = within(dialog).getByLabelText("Paid date");
    const confirm = within(dialog).getByRole("button", { name: "Mark as paid" });

    // Neither the day before the issue date (6 Nov 2026) nor tomorrow can be picked.
    expect(offersDate(field, "2026-11-05")).toBe(false);
    expect(offersDate(field, "2026-11-22")).toBe(false);
    expect(onMarkInvoicePaid).not.toHaveBeenCalled();

    // The issue date itself is fine, and its tax year shows.
    pickDate(field, "2026-11-06");
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toBe(
      "It will count as paid in the 2026/27 tax year.",
    );
    fireEvent.click(confirm);
    expect(onMarkInvoicePaid).toHaveBeenCalledWith(
      "33333333-3333-4333-8333-333333333301",
      { paidDate: "2026-11-06", addToSelfAssessment: true },
      '"2026-11-06T09:00:00.000Z"',
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("reads today in London as the dialog opens, so a page left open past midnight allows it", () => {
    // The page loaded on 21 November; the dialog opens at 00:30 on the 22nd, London time.
    vi.setSystemTime(new Date("2026-11-22T00:30:00Z"));
    const onMarkInvoicePaid = vi.fn();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        initialTab="invoices"
        onMarkInvoicePaid={onMarkInvoicePaid}
      />,
    );
    fireEvent.click(screen.getByTestId("mark-paid-33333333-3333-4333-8333-333333333301"));
    const dialog = screen.getByRole("dialog", { name: "Mark INV-0001 as paid?" });
    const field = within(dialog).getByLabelText("Paid date");
    expect(field.textContent).toBe("22 Nov 2026");
    expect(offersDate(field, "2026-11-23")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(onMarkInvoicePaid).toHaveBeenCalledWith(
      "33333333-3333-4333-8333-333333333301",
      { paidDate: "2026-11-22", addToSelfAssessment: true },
      '"2026-11-06T09:00:00.000Z"',
    );
  });

  it("keeps Mark as paid shut while another write is in flight", () => {
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        initialTab="invoices"
        isSubmitting
      />,
    );
    const open = screen.getByTestId("mark-paid-33333333-3333-4333-8333-333333333301");
    expect(open).toHaveProperty("disabled", true);
    fireEvent.click(open);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("cancels the paid date dialog without sending anything", () => {
    const onMarkInvoicePaid = vi.fn();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        initialTab="invoices"
        onMarkInvoicePaid={onMarkInvoicePaid}
      />,
    );
    fireEvent.click(screen.getByTestId("mark-paid-33333333-3333-4333-8333-333333333301"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onMarkInvoicePaid).not.toHaveBeenCalled();
  });

  it("issues, marks paid, and voids invoices and updates invoicing settings with If-Match", () => {
    const onIssueInvoice = vi.fn();
    const onMarkInvoicePaid = vi.fn();
    const onVoidInvoice = vi.fn();
    const onUpdateSettings = vi.fn();

    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        onIssueInvoice={onIssueInvoice}
        onMarkInvoicePaid={onMarkInvoicePaid}
        onVoidInvoice={onVoidInvoice}
        onUpdateSettings={onUpdateSettings}
      />,
    );

    // Switch to Invoices tab
    const invoicesTab = screen.getByRole("tab", { name: /Invoices/i });
    fireEvent.pointerDown(invoicesTab, { button: 0 });
    fireEvent.keyDown(invoicesTab, { key: "Enter", code: "Enter" });

    expect(
      screen.getByText("Edit and issue your invoices here. Record a payment when a client pays."),
    ).toBeTruthy();
    expect(screen.queryByText(/finalized/i)).toBeNull();

    // Issue draft invoice INV-0002
    fireEvent.click(screen.getByTestId("issue-invoice-33333333-3333-4333-8333-333333333302"));
    expect(onIssueInvoice).toHaveBeenCalledWith(
      "33333333-3333-4333-8333-333333333302",
      '"2026-11-15T09:00:00.000Z"',
    );

    // Mark issued invoice INV-0001 paid and void it
    fireEvent.click(screen.getByTestId("mark-paid-33333333-3333-4333-8333-333333333301"));
    // The confirm dialog asks for the paid date first (S23 follow-ups ruling 2).
    expect(onMarkInvoicePaid).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Mark INV-0001 as paid?" });
    expect(
      within(dialog).getByText(
        "You can change the paid date later, or mark the invoice as not paid.",
      ),
    ).toBeTruthy();
    expect(within(dialog).getByLabelText("Paid date").textContent).toBe("21 Nov 2026");
    expect(within(dialog).getByText("The date the money reached you.")).toBeTruthy();
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toBe(
      "It will count as paid in the 2026/27 tax year.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    expect(onMarkInvoicePaid).toHaveBeenCalledWith(
      "33333333-3333-4333-8333-333333333301",
      { paidDate: "2026-11-21", addToSelfAssessment: true },
      '"2026-11-06T09:00:00.000Z"',
    );

    fireEvent.click(screen.getByTestId("void-invoice-33333333-3333-4333-8333-333333333301"));
    expect(onVoidInvoice).toHaveBeenCalledWith(
      "33333333-3333-4333-8333-333333333301",
      '"2026-11-06T09:00:00.000Z"',
    );

    // Switch to Invoicing settings tab and save
    const settingsTab = screen.getByRole("tab", { name: /Invoicing settings/i });
    fireEvent.pointerDown(settingsTab, { button: 0 });
    fireEvent.keyDown(settingsTab, { key: "Enter", code: "Enter" });

    // An unreadable default rate shows a field line and sends nothing (it never clears the rate).
    fireEvent.change(screen.getByLabelText("Default hourly rate (£)"), {
      target: { value: "ninety" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save invoicing settings" }));
    expect(onUpdateSettings).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Enter a default hourly rate of 0 or more and below £10 billion. It can have up to two decimal places. You can also leave it empty.",
      ),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Default hourly rate (£)"), {
      target: { value: "95" },
    });
    expect(
      screen.queryByText(
        "Enter a default hourly rate of 0 or more and below £10 billion. It can have up to two decimal places. You can also leave it empty.",
      ),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save invoicing settings" }));
    expect(onUpdateSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultHourlyRate: 95,
        vatNumber: "GB123456789",
      }),
      '"2026-11-15T10:00:00.000Z"',
    );
  });

  it("charts what was paid each month, over the list of invoices", async () => {
    const [base] = invoicesFixture;
    if (!base) {
      throw new Error("Missing base invoice fixture");
    }
    const paid = (last: string, paidDate: string, total: number) => ({
      ...base,
      id: `33333333-3333-4333-8333-3333333333${last}`,
      status: "paid" as const,
      paidDate,
      total,
    });
    await import("~/components/charts/HistoryBars/HistoryBars");
    render(
      <InvoicingWorkspace
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={[
          ...invoicesFixture,
          paid("05", "2026-10-31", 300.5),
          paid("06", "2026-11-20", 1200),
        ]}
        todayIso="2026-11-21"
        initialTab="invoices"
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
      />,
    );
    // The issued and draft invoices are left out: 300.50 + 1,200 = 1,500.50.
    const chart = await screen.findByRole("figure", { name: "Paid each month" });
    expect(chart.textContent).toContain(
      "£1,500.50 paid from September 2026 to November 2026. The largest month was November 2026, at £1,200.00.",
    );
  });

  it("supports Self Assessment sync on paid invoices, print view, and CSV export (E37 S3)", async () => {
    const onSyncInvoiceToTax = vi.fn();
    const printSpy = vi.fn();
    const origPrint = window.print;
    window.print = printSpy;

    const createObjectUrlSpy = vi.fn(() => "blob:mock-csv");
    const revokeObjectUrlSpy = vi.fn();
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = createObjectUrlSpy;
    URL.revokeObjectURL = revokeObjectUrlSpy;

    const baseInvoice = invoicesFixture[0];
    if (!baseInvoice) {
      throw new Error("Missing base invoice fixture");
    }

    const paidUnsynced = {
      ...baseInvoice,
      id: "33333333-3333-4333-8333-333333333303",
      invoiceNumber: "INV-0003",
      status: "paid" as const,
      paidDate: "2026-11-20",
      taxRecordId: null,
    };
    const paidSynced = {
      ...baseInvoice,
      id: "33333333-3333-4333-8333-333333333304",
      invoiceNumber: "INV-0004",
      status: "paid" as const,
      paidDate: "2026-11-21",
      taxRecordId: "44444444-4444-4444-8444-444444444401",
    };

    try {
      render(
        <InvoicingWorkspace
          invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
          settings={settingsFixture}
          settingsEtag='"2026-11-15T10:00:00.000Z"'
          workLogs={workLogsFixture}
          invoices={[paidUnsynced, paidSynced]}
          todayIso="2026-11-21"
          initialTab="invoices"
          onSyncInvoiceToTax={onSyncInvoiceToTax}
        />,
      );

      // Paid unsynced invoice shows Add to Self Assessment button + subtotal factual note
      fireEvent.click(screen.getByTestId(`sync-to-tax-${paidUnsynced.id}`));
      expect(onSyncInvoiceToTax).toHaveBeenCalledWith(
        paidUnsynced.id,
        `"${paidUnsynced.updatedAt}"`,
      );
      expect(
        screen.getByText(
          "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
        ),
      ).toBeTruthy();

      // Paid synced invoice shows badge + link to /app/self-assessment, and no sync button
      expect(screen.getByTestId(`synced-badge-${paidSynced.id}`).textContent).toContain(
        "Added to Self Assessment",
      );
      expect(screen.getByTestId(`view-self-assessment-${paidSynced.id}`).getAttribute("href")).toBe(
        "/app/self-assessment",
      );
      expect(screen.queryByTestId(`sync-to-tax-${paidSynced.id}`)).toBeNull();

      // Print / Save as PDF opens the preview first: nothing prints until its own button is used.
      fireEvent.click(screen.getByTestId(`print-invoice-${paidUnsynced.id}`));
      expect(printSpy).not.toHaveBeenCalled();
      const printDialog = await screen.findByRole("dialog", { name: "Print invoice INV-0003" });
      const printSheetEl = within(printDialog).getByTestId("invoice-print-sheet");
      expect(printSheetEl.getAttribute("data-print-root")).toBe("");
      expect(within(printSheetEl).getByText("Studio North Ltd")).toBeTruthy();
      expect(within(printSheetEl).getByText("VAT number GB123456789")).toBeTruthy();
      expect(within(printSheetEl).getByText("INV-0003")).toBeTruthy();
      const fact = (term: string) =>
        within(printSheetEl).getByText(term).nextElementSibling?.textContent;
      expect(fact("Issue date")).toBe("6 Nov 2026");
      expect(fact("Due date")).toBe("6 Dec 2026");
      expect(fact("Paid date")).toBe("20 Nov 2026");
      expect(printSheetEl.textContent).toContain("5 Nov 2026");
      expect(printSheetEl.textContent).toContain("VAT (20%)");
      fireEvent.click(within(printDialog).getByTestId("print-invoice-now-btn"));
      expect(printSpy).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByTestId("close-print-sheet-btn"));
      expect(screen.queryByTestId("invoice-print-sheet")).toBeNull();

      // Export invoices CSV
      fireEvent.click(screen.getByTestId("export-invoices-csv-btn"));
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      // The shared download helper revokes the URL on the next task.
      await vi.waitFor(() => expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-csv"));

      // Switch to Work log tab and export work log CSV
      const workLogTab = screen.getByRole("tab", { name: "Work log" });
      fireEvent.pointerDown(workLogTab, { button: 0 });
      fireEvent.keyDown(workLogTab, { key: "Enter", code: "Enter" });
      fireEvent.click(screen.getByTestId("export-work-logs-csv-btn"));
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(2);
    } finally {
      window.print = origPrint;
      URL.createObjectURL = origCreateObjectUrl;
      URL.revokeObjectURL = origRevokeObjectUrl;
    }
  });

  it("offers restore to draft beside the status of issued and void invoices only", () => {
    const onRestoreInvoice = vi.fn();
    const [issued, draft] = invoicesFixture;
    if (!issued || !draft) {
      throw new Error("Missing invoice fixtures");
    }
    const voided = {
      ...issued,
      id: "33333333-3333-4333-8333-333333333305",
      invoiceNumber: "INV-0005",
      status: "void" as const,
    };
    const paid = {
      ...issued,
      id: "33333333-3333-4333-8333-333333333306",
      invoiceNumber: "INV-0006",
      status: "paid" as const,
      paidDate: "2026-11-20",
    };
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={[issued, draft, voided, paid]}
        todayIso="2026-11-21"
        initialTab="invoices"
        onRestoreInvoice={onRestoreInvoice}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Restore INV-0001 to draft" }));
    expect(onRestoreInvoice).toHaveBeenCalledWith(issued.id, `"${issued.updatedAt}"`);
    fireEvent.click(screen.getByRole("button", { name: "Restore INV-0005 to draft" }));
    expect(onRestoreInvoice).toHaveBeenLastCalledWith(voided.id, `"${voided.updatedAt}"`);
    expect(screen.queryByRole("button", { name: "Restore INV-0002 to draft" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Restore INV-0006 to draft" })).toBeNull();
  });

  it("applies every work-log filter option the select renders", async () => {
    const user = userEvent.setup();
    render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
      />,
    );
    const filter = screen.getByLabelText<HTMLSelectElement>("Filter entries");
    const options = Array.from(filter.querySelectorAll("option"), (o) => o.value);
    // Rows each filter leaves: the fixture has two unbilled entries and one billed one.
    const expectedRows = new Map([
      [
        "all",
        [
          "work-log-row-22222222-2222-4222-8222-222222222201",
          "work-log-row-22222222-2222-4222-8222-222222222202",
          "work-log-row-22222222-2222-4222-8222-222222222203",
        ],
      ],
      [
        "unbilled",
        [
          "work-log-row-22222222-2222-4222-8222-222222222201",
          "work-log-row-22222222-2222-4222-8222-222222222202",
        ],
      ],
      ["billed", ["work-log-row-22222222-2222-4222-8222-222222222203"]],
    ]);
    expect(options).toHaveLength(expectedRows.size);
    // Starts on the first option, so each pick below is a change the handler sees.
    expect(filter.value).toBe(options[0]);
    for (const value of [...options.slice(1), ...options.slice(0, 1)]) {
      await user.selectOptions(filter, value);
      expect(filter.value).toBe(value);
      const rows = screen
        .queryAllByTestId(/^work-log-row-/)
        .map((row) => row.getAttribute("data-testid"))
        .toSorted();
      expect(rows).toEqual(expectedRows.get(value));
    }
  });

  it("renders actionError in a danger InlineAlert above the tabs and hides it when absent", () => {
    const { rerender } = render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
      />,
    );
    expect(screen.queryByTestId("invoicing-action-error")).toBeNull();

    const msg =
      "That change could not be saved. The page has been refreshed with the latest details.";
    rerender(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        actionError={msg}
      />,
    );
    const alert = screen.getByTestId("invoicing-action-error");
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toContain(msg);
  });

  it("shows the Plus note, not an error, when the month's free invoices are used up", () => {
    const { rerender } = render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
      />,
    );
    expect(screen.queryByTestId("plus-prompt")).toBeNull();
    rerender(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        workLogs={workLogsFixture}
        invoices={invoicesFixture}
        todayIso="2026-11-21"
        plusPrompt="invoices"
      />,
    );
    const note = screen.getByTestId("plus-prompt");
    expect(note.getAttribute("role")).toBe("status");
    expect(note.textContent).toContain(
      "You have issued 3 invoices this month, the most on the free plan. Flump Plus has no limit.",
    );
    expect(screen.queryByTestId("invoicing-action-error")).toBeNull();
    // What is already saved stays on the page.
    expect(screen.getByTestId(`work-log-row-${workLogsFixture[0].id}`)).toBeDefined();
  });

  describe("field lines: an empty or unreadable value shows a line and sends nothing", () => {
    it("adding work: empty description, unreadable hours and the empty rate", () => {
      const { onCreateWorkLog } = renderForValidation();
      openLogWork();
      fireEvent.change(screen.getByLabelText("Hours worked"), { target: { value: "abc" } });
      fireEvent.click(screen.getByRole("button", { name: "Add work entry" }));
      expect(onCreateWorkLog).not.toHaveBeenCalled();
      expectFieldLine(screen.getByLabelText("Work description"), "Enter a work description.");
      expectFieldLine(screen.getByLabelText("Hours worked"), HOURS_LINE);
      expectFieldLine(screen.getByLabelText("Hourly rate (£)"), RATE_LINE);
    });

    it("editing work: blank description, negative hours and a rate that is not a number", () => {
      const { onUpdateWorkLog } = renderForValidation();
      const row = screen.getByTestId(`work-log-row-${workLogsFixture[0].id}`);
      fireEvent.click(within(row).getByRole("button", { name: /^Edit / }));
      fireEvent.change(screen.getByLabelText("Edit work description"), {
        target: { value: "   " },
      });
      fireEvent.change(screen.getByLabelText("Edit hours worked"), { target: { value: "-2" } });
      fireEvent.change(screen.getByLabelText("Edit hourly rate"), { target: { value: "nope" } });
      fireEvent.click(screen.getByRole("button", { name: "Save entry" }));
      expect(onUpdateWorkLog).not.toHaveBeenCalled();
      const editingRow = screen.getByTestId(`work-log-row-${workLogsFixture[0].id}`);
      expect(within(editingRow).getByText("Enter a work description.")).toBeTruthy();
      expectFieldLine(screen.getByLabelText("Edit work description"), "Enter a work description.");
      expectFieldLine(screen.getByLabelText("Edit hours worked"), HOURS_LINE);
      expectFieldLine(screen.getByLabelText("Edit hourly rate"), RATE_LINE);
    });

    it("creating a draft: empty client name and a VAT rate over 100, negative or not a number", () => {
      const { onCreateInvoice } = renderForValidation();
      openCreateInvoice();
      fireEvent.click(screen.getByLabelText("Frontend accessibility pass"));
      for (const badVat of ["105", "-5", "abc"]) {
        fireEvent.change(screen.getByLabelText("Client name"), { target: { value: "   " } });
        fireEvent.change(screen.getByLabelText("VAT rate (%)"), { target: { value: badVat } });
        fireEvent.click(screen.getByRole("button", { name: "Create draft invoice" }));
        expect(onCreateInvoice).not.toHaveBeenCalled();
        expectFieldLine(screen.getByLabelText("Client name"), LINES.clientNameMissing);
        expectFieldLine(screen.getByLabelText("VAT rate (%)"), LINES.vatRate);
      }
    });

    it("editing a draft: blank client name and a VAT rate over 100", () => {
      const { onUpdateInvoice } = renderForValidation();
      const invoicesTab = screen.getByRole("tab", { name: /Invoices/i });
      fireEvent.pointerDown(invoicesTab, { button: 0 });
      fireEvent.keyDown(invoicesTab, { key: "Enter", code: "Enter" });
      const draftCard = screen.getByTestId(`invoice-card-${invoicesFixture[1].id}`);
      expect(within(draftCard).getByRole("button", { name: "Issue invoice" })).toBeDefined();
      fireEvent.click(within(draftCard).getByRole("button", { name: "Edit draft" }));
      // Save is the one main action while editing.
      expect(within(draftCard).queryByRole("button", { name: "Issue invoice" })).toBeNull();
      fireEvent.change(screen.getByTestId(`edit-invoice-client-${invoicesFixture[1].id}`), {
        target: { value: "  " },
      });
      fireEvent.change(screen.getByTestId(`edit-invoice-vat-${invoicesFixture[1].id}`), {
        target: { value: "101" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save draft changes" }));
      expect(onUpdateInvoice).not.toHaveBeenCalled();
      const editedCard = screen.getByTestId(`invoice-card-${invoicesFixture[1].id}`);
      expect(within(editedCard).getByText("Enter a client name.")).toBeTruthy();
      expectFieldLine(
        screen.getByTestId(`edit-invoice-client-${invoicesFixture[1].id}`),
        LINES.clientNameMissing,
      );
      expectFieldLine(
        screen.getByTestId(`edit-invoice-vat-${invoicesFixture[1].id}`),
        LINES.vatRate,
      );
    });
  });

  describe("contract limits: a value the server would refuse shows a line and sends nothing", () => {
    it("adding work: hours over 10,000, a rate with three decimals, a long description and client", () => {
      const { onCreateWorkLog } = renderForValidation();
      openLogWork();
      fireEvent.change(screen.getByLabelText("Work description"), {
        target: { value: "d".repeat(501) },
      });
      fireEvent.change(screen.getByLabelText("Client name (optional)"), {
        target: { value: "c".repeat(201) },
      });
      fireEvent.change(screen.getByLabelText("Hours worked"), { target: { value: "10000.01" } });
      fireEvent.change(screen.getByLabelText("Hourly rate (£)"), { target: { value: "50.125" } });
      fireEvent.click(screen.getByRole("button", { name: "Add work entry" }));
      expect(onCreateWorkLog).not.toHaveBeenCalled();
      expectFieldLine(screen.getByLabelText("Work description"), LINES.descriptionTooLong);
      expectFieldLine(screen.getByLabelText("Client name (optional)"), LINES.clientNameTooLong);
      expectFieldLine(screen.getByLabelText("Hours worked"), HOURS_LINE);
      expectFieldLine(screen.getByLabelText("Hourly rate (£)"), RATE_LINE);
    });

    it("editing work: hours with three decimals and a description over 500 characters", () => {
      const { onUpdateWorkLog } = renderForValidation();
      const row = screen.getByTestId(`work-log-row-${workLogsFixture[0].id}`);
      fireEvent.click(within(row).getByRole("button", { name: /^Edit / }));
      fireEvent.change(screen.getByLabelText("Edit work description"), {
        target: { value: "d".repeat(501) },
      });
      fireEvent.change(screen.getByLabelText("Edit hours worked"), { target: { value: "1.255" } });
      fireEvent.change(screen.getByLabelText("Edit hourly rate"), {
        target: { value: "10000000000" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save entry" }));
      expect(onUpdateWorkLog).not.toHaveBeenCalled();
      expectFieldLine(screen.getByLabelText("Edit work description"), LINES.descriptionTooLong);
      expectFieldLine(screen.getByLabelText("Edit hours worked"), HOURS_LINE);
      expectFieldLine(screen.getByLabelText("Edit hourly rate"), RATE_LINE);
    });

    it("creating a draft: a bad email, long name, address and notes, and VAT with three decimals", () => {
      const { onCreateInvoice } = renderForValidation();
      openCreateInvoice();
      fireEvent.click(screen.getByLabelText("Frontend accessibility pass"));
      fireEvent.change(screen.getByLabelText("Client name"), {
        target: { value: "c".repeat(201) },
      });
      fireEvent.change(screen.getByLabelText("Client email (optional)"), {
        target: { value: "accounts@client" },
      });
      fireEvent.change(screen.getByLabelText("Client address (optional)"), {
        target: { value: "a".repeat(501) },
      });
      fireEvent.change(screen.getByLabelText("VAT rate (%)"), { target: { value: "17.505" } });
      fireEvent.change(screen.getByLabelText("Payment notes (optional)"), {
        target: { value: "n".repeat(2001) },
      });
      fireEvent.click(screen.getByRole("button", { name: "Create draft invoice" }));
      expect(onCreateInvoice).not.toHaveBeenCalled();
      expectFieldLine(screen.getByLabelText("Client name"), LINES.clientNameTooLong);
      expectFieldLine(screen.getByLabelText("Client email (optional)"), LINES.clientEmail);
      expectFieldLine(
        screen.getByLabelText("Client address (optional)"),
        LINES.clientAddressTooLong,
      );
      expectFieldLine(screen.getByLabelText("VAT rate (%)"), LINES.vatRate);
      expectFieldLine(screen.getByLabelText("Payment notes (optional)"), LINES.notesTooLong);
    });

    it("editing a draft: notes over 2,000 characters", () => {
      const { onUpdateInvoice } = renderForValidation();
      const invoicesTab = screen.getByRole("tab", { name: /Invoices/i });
      fireEvent.pointerDown(invoicesTab, { button: 0 });
      fireEvent.keyDown(invoicesTab, { key: "Enter", code: "Enter" });
      const draftCard = screen.getByTestId(`invoice-card-${invoicesFixture[1].id}`);
      fireEvent.click(within(draftCard).getByRole("button", { name: "Edit draft" }));
      const notes = screen.getByTestId(`edit-invoice-notes-${invoicesFixture[1].id}`);
      fireEvent.change(notes, { target: { value: "n".repeat(2001) } });
      fireEvent.click(screen.getByRole("button", { name: "Save draft changes" }));
      expect(onUpdateInvoice).not.toHaveBeenCalled();
      expectFieldLine(notes, LINES.notesTooLong);
    });

    it.each([
      ["Default hourly rate (£)", "95.555", LINES.defaultHourlyRate],
      ["Business name", "b".repeat(201), LINES.businessNameTooLong],
      ["Business email", "billing@", LINES.businessEmail],
      ["Business address", "a".repeat(501), LINES.businessAddressTooLong],
      ["VAT number (optional)", "G".repeat(33), LINES.vatNumberTooLong],
      ["Invoice prefix", "P".repeat(21), LINES.invoicePrefixTooLong],
      ["Next invoice number", "abc", LINES.nextInvoiceSequence],
      ["Next invoice number", "0", LINES.nextInvoiceSequence],
      ["Default payment terms (days)", "", LINES.defaultPaymentTermsDays],
      ["Default payment terms (days)", "366", LINES.defaultPaymentTermsDays],
      ["Default payment terms (days)", "14.5", LINES.defaultPaymentTermsDays],
    ])("settings: %s set to %j shows its line and sends nothing", (label, value, line) => {
      const onUpdateSettings = renderForSettings();
      const control = screen.getByLabelText(label);
      fireEvent.change(control, { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: "Save invoicing settings" }));
      expect(onUpdateSettings).not.toHaveBeenCalled();
      expectFieldLine(control, line);
      // Editing the field clears its line.
      fireEvent.change(control, { target: { value: `${value}1` } });
      expect(control.getAttribute("aria-invalid")).toBeNull();
    });
  });
});

describe("filterBar", () => {
  it("lines the filters up on their bottom edge, so a two-line label does not push its field down", () => {
    // A15: "Search description or client" wraps on a phone; the fields must stay in one line.
    expect(filterBar()).toContain("ai_flex-end");
    expect(filterBar()).not.toContain("ai_flex-start");
  });
});

describe("InvoicingWorkspace outside the UK", () => {
  it("keeps the hours and invoices, and names no tax year or Self Assessment", () => {
    const { container } = render(
      <InvoicingWorkspace
        invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
        invoices={invoicesFixture}
        settings={settingsFixture}
        settingsEtag='"2026-11-15T10:00:00.000Z"'
        todayIso="2026-11-21"
        ukRules={false}
        selfAssessmentOn={false}
        workLogs={workLogsFixture}
      />,
    );
    expect(screen.getByText("Unbilled hours")).toBeDefined();
    expect(screen.getByText("Outstanding invoices")).toBeDefined();
    expect(container.textContent).not.toMatch(/2026\/27|Paid in|Self Assessment/);
  });
});

describe("InvoicingWorkspace while Self Assessment is closed", () => {
  it.each([
    { selfAssessmentOn: true, offered: 1 },
    { selfAssessmentOn: false, offered: 0 },
  ])(
    "on: $selfAssessmentOn, offers to add or open a paid invoice there $offered times",
    ({ selfAssessmentOn, offered }) => {
      const invoice = invoicesFixture[0];
      if (!invoice) {
        throw new Error("The fixture has no invoice");
      }
      const paid = { ...invoice, status: "paid" as const, paidDate: "2026-11-20" };
      const added = { ...paid, id: "added", taxRecordId: "44444444-4444-4444-8444-444444444401" };
      render(
        <InvoicingWorkspace
          invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
          initialTab="invoices"
          invoices={[paid, added]}
          selfAssessmentOn={selfAssessmentOn}
          settings={settingsFixture}
          settingsEtag='"2026-11-15T10:00:00.000Z"'
          todayIso="2026-11-21"
          workLogs={workLogsFixture}
        />,
      );
      expect(screen.queryAllByText("Add to Self Assessment")).toHaveLength(offered);
      expect(screen.queryAllByText("View in Self Assessment")).toHaveLength(offered);
    },
  );
});

const show = (props: Partial<InvoicingWorkspaceProps>) =>
  render(
    <InvoicingWorkspace
      settings={settingsFixture}
      settingsEtag='"2026-11-15T10:00:00.000Z"'
      workLogs={workLogsFixture}
      invoices={invoicesFixture}
      todayIso="2026-11-21"
      now={() => new Date("2026-11-21T12:00:00Z")}
      initialTab="invoices"
      invoicesInSelfAssessment={NOTHING_IN_SELF_ASSESSMENT}
      {...props}
    />,
  );

const editDraft = () => fireEvent.click(screen.getByRole("button", { name: "Edit draft" }));
const saveDraft = () => fireEvent.click(screen.getByRole("button", { name: "Save draft changes" }));

describe("InvoicingWorkspace: payments, own numbers and void lines", () => {
  const paid: InvoiceDto = {
    ...invoicesFixture[0],
    status: "paid",
    paidDate: "2026-11-20",
    taxRecordId: "44444444-4444-4444-8444-444444444401",
  };
  const paidRecord = { id: paid.taxRecordId ?? "", amount: 1250, date: "2026-11-20" };

  it("moves a paid date, saying which tax year the income leaves and enters", () => {
    const onChangeInvoicePaidDate = vi.fn();
    const march = {
      ...paid,
      issueDate: "2026-03-20",
      paidDate: "2026-04-06",
      dueDate: "2026-04-19",
    };
    show({
      invoices: [march],
      invoicesInSelfAssessment: {
        otherIncomeTaxYears: ["2025/26"],
        invoiceRecords: [{ ...paidRecord, date: "2026-04-06" }],
      },
      onChangeInvoicePaidDate,
    });
    fireEvent.click(screen.getByTestId(`change-paid-date-${paid.id}`));
    const dialog = screen.getByRole("dialog", { name: "Change the paid date of INV-0001" });
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
    pickDate(within(dialog).getByLabelText("Paid date"), "2026-04-05");
    expect(screen.getByTestId("mark-paid-tax-year").textContent).toContain(
      "Its income in Self Assessment moves from 2026/27 to 2025/26.",
    );
    expect(screen.getByTestId("mark-paid-other-income").textContent).toContain(
      "already has other self-employed income in 2025/26",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Change paid date" }));
    expect(onChangeInvoicePaidDate).toHaveBeenCalledWith(
      paid.id,
      { paidDate: "2026-04-05" },
      `"${paid.updatedAt}"`,
    );
  });

  it("marks an invoice as not paid only once confirmed, naming the income it takes out", () => {
    const onMarkInvoiceUnpaid = vi.fn();
    show({
      invoices: [paid],
      invoicesInSelfAssessment: { otherIncomeTaxYears: [], invoiceRecords: [paidRecord] },
      onMarkInvoiceUnpaid,
    });
    fireEvent.click(screen.getByTestId(`mark-unpaid-${paid.id}`));
    const dialog = screen.getByRole("alertdialog", { name: "Mark INV-0001 as not paid?" });
    expect(dialog.textContent).toContain(
      "The £1,250 it added to Self Assessment, dated 20 Nov 2026, is removed too.",
    );
    expect(onMarkInvoiceUnpaid).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as not paid" }));
    expect(onMarkInvoiceUnpaid).toHaveBeenCalledWith(paid.id, `"${paid.updatedAt}"`);
  });

  it("still says the income goes when Self Assessment could not be read, and nothing when none was added", () => {
    const { unmount } = show({ invoices: [paid], invoicesInSelfAssessment: null });
    fireEvent.click(screen.getByTestId(`mark-unpaid-${paid.id}`));
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "The income it added to Self Assessment is removed too.",
    );
    unmount();
    show({ invoices: [{ ...paid, taxRecordId: null }] });
    fireEvent.click(screen.getByTestId(`mark-unpaid-${paid.id}`));
    expect(screen.getByRole("alertdialog").textContent).not.toContain("Self Assessment");
  });

  it("warns beside Add to Self Assessment only when that tax year has other income", () => {
    const unsynced = { ...paid, taxRecordId: null };
    const { unmount } = show({
      invoices: [unsynced],
      invoicesInSelfAssessment: { otherIncomeTaxYears: ["2026/27"], invoiceRecords: [] },
    });
    expect(screen.getByTestId(`sync-warning-${paid.id}`).textContent).toContain(
      "the same money would count twice",
    );
    unmount();
    show({
      invoices: [unsynced],
      invoicesInSelfAssessment: { otherIncomeTaxYears: ["2025/26"], invoiceRecords: [] },
    });
    expect(screen.queryByTestId(`sync-warning-${paid.id}`)).toBeNull();
  });

  it("shows no payment notes on a void invoice, and no line saying there are none", () => {
    const voided: InvoiceDto = { ...invoicesFixture[0], status: "void", entries: [] };
    const card = () => screen.getByTestId(`invoice-card-${voided.id}`).textContent;
    const first = show({ invoices: [{ ...voided, notes: "Please pay by BACS" }] });
    expect(card()).not.toContain("Please pay by BACS");
    first.unmount();
    const second = show({ invoices: [{ ...voided, notes: null }] });
    expect(card()).not.toContain("No payment notes added.");
    second.unmount();
    show({ invoices: [{ ...voided, status: "issued", notes: "Please pay by BACS" }] });
    expect(card()).toContain("Notes: Please pay by BACS");
  });

  it("shows the hours a void invoice kept, or says they were not kept", () => {
    const voided: InvoiceDto = { ...invoicesFixture[0], status: "void", entries: [] };
    const line = {
      date: "2026-11-05",
      description: "Locked billed entry",
      hoursWorked: 20,
      hourlyRate: 62.5,
      amount: 1250,
      notes: null,
    };
    const { unmount } = show({ invoices: [{ ...voided, voidedLines: [line] }] });
    const card = () => screen.getByTestId(`invoice-card-${voided.id}`);
    expect(card().textContent).toContain("Hours (1 item)20.00 hrs");
    unmount();
    show({ invoices: [{ ...voided, lineCount: 0, totalHours: 0 }] });
    expect(card().textContent).toContain("Not kept for this void invoice");
    expect(card().textContent).not.toContain("0 items");
  });

  it("creates a past invoice under its own number, and refuses one already used", () => {
    const onCreateInvoice = vi.fn();
    show({ initialTab: "work-log", onCreateInvoice });
    fireEvent.click(screen.getByRole("button", { name: "Create invoice" }));
    const number = screen.getByLabelText("Invoice number (optional)");
    fireEvent.change(number, { target: { value: "inv-0001" } });
    fireEvent.submit(screen.getByTestId("create-draft-invoice-form"));
    expect(screen.getByText(INVOICE_REFUSALS.numberTaken)).toBeTruthy();
    expect(onCreateInvoice).not.toHaveBeenCalled();
    fireEvent.change(number, { target: { value: " 2025-17 " } });
    expect(screen.getByRole("dialog", { name: "Create invoice 2025-17" })).toBeTruthy();
    fireEvent.submit(screen.getByTestId("create-draft-invoice-form"));
    expect(onCreateInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ invoiceNumber: "2025-17" }),
    );
  });

  it("changes a draft's number, and sends none when it is left as it was", () => {
    const onUpdateInvoice = vi.fn();
    show({ onUpdateInvoice });
    const draftId = invoicesFixture[1].id;
    editDraft();
    saveDraft();
    expect(onUpdateInvoice.mock.calls[0]?.[1]).not.toHaveProperty("invoiceNumber");
    editDraft();
    fireEvent.change(screen.getByTestId(`edit-invoice-number-${draftId}`), {
      target: { value: "2025-18" },
    });
    saveDraft();
    expect(onUpdateInvoice.mock.calls[1]?.[1]).toMatchObject({ invoiceNumber: "2025-18" });
  });
});
