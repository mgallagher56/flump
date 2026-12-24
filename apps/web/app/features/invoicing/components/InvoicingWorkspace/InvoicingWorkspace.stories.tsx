import type { InvoiceDto, InvoicingSettingsDto, WorkLogEntryDto } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { InvoicingWorkspace } from "./InvoicingWorkspace";

const meta: Meta<typeof InvoicingWorkspace> = {
  title: "3. Patterns/Invoicing/InvoicingWorkspace",
  component: InvoicingWorkspace,
  parameters: {
    layout: "fullscreen",
  },
};

export default meta;
type Story = StoryObj<typeof InvoicingWorkspace>;

const settingsFixture: InvoicingSettingsDto = {
  id: "11111111-1111-4111-8111-111111111111",
  defaultHourlyRate: 75,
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
    description: "Design system token audit",
    hoursWorked: 6.5,
    hourlyRate: 75,
    amount: 487.5,
    clientName: "Britannia Media Ltd",
    incomeSource: "self-employed",
    invoiceId: null,
    notes: "Checked every token against the theme.\nFlagged three for review.",
    createdAt: "2026-11-18T17:00:00.000Z",
    updatedAt: "2026-11-18T17:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    date: "2026-11-19",
    description: "API contract validation",
    hoursWorked: 4,
    hourlyRate: 75,
    amount: 300,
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
    description: "Platform architecture review",
    hoursWorked: 20,
    hourlyRate: 62.5,
    amount: 1250,
    clientName: "Albion Retail Group",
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
    clientName: "Albion Retail Group",
    clientEmail: "finance@albion.example",
    clientAddress: "100 Deansgate, Manchester",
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
    notes: "BACS reference INV-0001",
    taxRecordId: null,
    voidedLines: null,
    entries: [workLogsFixture[2]],
    createdAt: "2026-11-06T09:00:00.000Z",
    updatedAt: "2026-11-06T09:00:00.000Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    invoiceNumber: "INV-0002",
    status: "paid",
    clientName: "Northumbrian Water Digital",
    clientEmail: null,
    clientAddress: null,
    issueDate: "2026-10-10",
    dueDate: "2026-11-09",
    paidDate: "2026-10-25",
    taxYear: "2026/27",
    lineCount: 1,
    totalHours: 3.33,
    subtotal: 333.33,
    vatRatePct: 20,
    vatAmount: 66.67,
    total: 400,
    notes: null,
    taxRecordId: null,
    voidedLines: null,
    entries: [],
    createdAt: "2026-10-10T09:00:00.000Z",
    updatedAt: "2026-10-25T14:00:00.000Z",
  },
];

const baseArgs = {
  settings: settingsFixture,
  settingsEtag: '"2026-11-15T10:00:00.000Z"',
  workLogs: workLogsFixture,
  invoices: invoicesFixture,
  todayIso: "2026-11-21",
  invoicesInSelfAssessment: { otherIncomeTaxYears: [], invoiceRecords: [] },
  onCreateWorkLog: fn(),
  onUpdateWorkLog: fn(),
  onDeleteWorkLog: fn(),
  onCreateInvoice: fn(),
  onUpdateInvoice: fn(),
  onDeleteInvoice: fn(),
  onIssueInvoice: fn(),
  onMarkInvoicePaid: fn(),
  onVoidInvoice: fn(),
  onUpdateSettings: fn(),
};

export const Light: Story = {
  args: baseArgs,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Work log and invoicing")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Log work" })).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Create invoice" })).toBeInTheDocument();
  },
};

/** The table keeps each date, hours figure and amount on one line and a row's buttons side by side. */
export const WorkLogTable: Story = {
  args: baseArgs,
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const row = within(canvasElement).getByTestId(
      "work-log-row-22222222-2222-4222-8222-222222222201",
    );
    const cells = within(row);
    for (const words of ["18 Nov 2026", "6.50 hrs", "£75 per hour", "£487.50"]) {
      const range = document.createRange();
      range.selectNodeContents(cells.getByText(words));
      const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
      await expect(lines.size).toBe(1);
    }
    const edit = cells.getByRole("button", { name: /^Edit/ }).getBoundingClientRect();
    const remove = cells.getByRole("button", { name: /^Delete/ }).getBoundingClientRect();
    await expect(remove.top).toBe(edit.top);
    await expect(remove.left).toBeGreaterThanOrEqual(edit.right);
  },
};

/** Editing an entry turns its row into one form, with a line under a field that needs fixing. */
export const EditWorkEntry: Story = {
  args: baseArgs,
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Edit Design system token audit" }));
    const hours = canvas.getByLabelText("Edit hours worked");
    await userEvent.clear(hours);
    await userEvent.click(canvas.getByRole("button", { name: "Save entry" }));
    await expect(hours).toHaveAttribute("aria-invalid", "true");
  },
};

/** Log work opens a dialog with the add form (Home's Log work opens it straight away). */
export const LogWorkDialog: Story = {
  args: { ...baseArgs, startLogging: true },
  play: async ({ canvasElement }) => {
    // The dialog renders in a portal, outside the canvas.
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: "Log work",
    });
    await expect(within(dialog).getByLabelText("Work description")).toHaveFocus();
    await expect(
      within(dialog).getByText(
        "For your own records. It only shows on an invoice if you choose Show extra detail.",
      ),
    ).toBeInTheDocument();
  },
};

/** The same, dark. */
export const LogWorkDialogDark: Story = {
  ...LogWorkDialog,
  parameters: { themes: { themeOverride: "dark" } },
};

/** Create invoice: pick the work to bill (narrowed by client and dates), then the client details. */
export const CreateInvoiceDialog: Story = {
  args: baseArgs,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Create invoice" }));
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: /^Create invoice /,
    });
    await expect(within(dialog).getByText("Leave empty for no VAT.")).toBeInTheDocument();
    // It starts on the client of the newest work, with the name filled in and that work ticked.
    await expect(within(dialog).getByLabelText("Design system token audit")).toBeChecked();
    await expect(within(dialog).getByLabelText("Client name")).not.toHaveValue("");
    await userEvent.type(within(dialog).getByLabelText("VAT rate (%)"), "20");
    await expect(within(dialog).getByText("VAT (20%)")).toBeInTheDocument();
  },
};

/**
 * Ten unbilled entries, one with a description long enough to wrap, so the work list scrolls:
 * its edge, row spacing and the meta line under each description show.
 */
const longListWorkLogs: Array<WorkLogEntryDto> = [
  ...workLogsFixture,
  ...[
    "Quarterly reporting dashboard: rebuilt the revenue and retention charts, moved the filters into the side panel and wrote the hand-over notes for the in-house team",
    "Accessibility review of checkout",
    "Content model workshop",
    "Search results page fixes",
    "Release support",
    "Analytics event tidy-up",
    "Onboarding flow prototype",
    "Performance budget check",
  ].map((description, index): WorkLogEntryDto => ({
    id: `22222222-2222-4222-8222-2222222222${String(10 + index)}`,
    date: `2026-11-${String(10 + index).padStart(2, "0")}`,
    description,
    hoursWorked: 2 + index * 0.75,
    hourlyRate: 75,
    amount: (2 + index * 0.75) * 75,
    clientName: index % 2 === 0 ? "Albion Retail Group" : "Britannia Media Ltd",
    incomeSource: "self-employed",
    invoiceId: null,
    notes: null,
    createdAt: `2026-11-${String(10 + index).padStart(2, "0")}T17:00:00.000Z`,
    updatedAt: `2026-11-${String(10 + index).padStart(2, "0")}T17:00:00.000Z`,
  })),
];

/** Create invoice with ten entries to pick from: the list scrolls inside its edge. */
export const CreateInvoiceLongList: Story = {
  args: { ...baseArgs, workLogs: longListWorkLogs },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Create invoice" }));
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: /^Create invoice /,
    });
    await userEvent.selectOptions(within(dialog).getByLabelText("Client"), "All clients");
    const list = within(dialog).getByRole("list", { name: "Unbilled work log entries" });
    await expect(within(list).getAllByRole("checkbox")).toHaveLength(10);
    // The newest client's six start ticked; this makes seven.
    await userEvent.click(within(dialog).getByLabelText("Release support"));
    await expect(within(dialog).getByTestId("invoice-pick-count")).toHaveTextContent("7 selected");
  },
};

/** The same, dark. */
export const CreateInvoiceLongListDark: Story = {
  ...CreateInvoiceLongList,
  parameters: { themes: { themeOverride: "dark" } },
};

/** Delete asks first (UX D1): nothing is sent until the confirm is accepted. */
export const DeleteWorkEntry: Story = {
  args: { ...baseArgs, onDeleteWorkLog: fn() },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Delete Design system token audit" }));
    const confirm = within(canvasElement.ownerDocument.body).getByRole("alertdialog", {
      name: "Delete Design system token audit?",
    });
    await expect(args.onDeleteWorkLog).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete work entry" }));
    await expect(args.onDeleteWorkLog).toHaveBeenCalledTimes(1);
  },
};

/** Someone new: no figures or filters until there is an entry or an invoice. */
export const NothingYet: Story = {
  args: { ...baseArgs, workLogs: [], invoices: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Log work" })).toBeInTheDocument();
    await expect(canvas.queryByText("Unbilled hours")).toBeNull();
    await expect(canvas.queryByLabelText("Client")).toBeNull();
  },
};

export const Dark: Story = {
  args: baseArgs,
  parameters: {
    themes: { themeOverride: "dark" },
  },
};

/** A write the server refused: the plain refusal line above the tabs. */
export const RefusalLine: Story = {
  args: {
    ...baseArgs,
    actionError:
      "That change could not be saved. The page has been refreshed with the latest details.",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = canvas.getByTestId("invoicing-action-error");
    await expect(alert).toHaveAttribute("role", "alert");
    await expect(alert).toHaveTextContent("That change could not be saved.");
  },
};

/** Values the server would refuse show a line on each field, and nothing is sent. */
export const FieldErrors: Story = {
  args: { ...baseArgs, startLogging: true, onCreateWorkLog: fn() },
  play: async ({ args, canvasElement }) => {
    const canvas = within(
      within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Log work" }),
    );
    const hours = canvas.getByLabelText("Hours worked");
    const rate = canvas.getByLabelText("Hourly rate (£)");
    await userEvent.clear(hours);
    await userEvent.type(hours, "10000.01");
    await userEvent.clear(rate);
    await userEvent.type(rate, "75.125");
    await userEvent.click(canvas.getByRole("button", { name: "Add work entry" }));

    await expect(args.onCreateWorkLog).not.toHaveBeenCalled();
    await expect(canvas.getByText("Enter a work description.")).toBeInTheDocument();
    await expect(
      canvas.getByText(
        "Enter hours worked as a number from 0 to 10,000, with up to two decimal places.",
      ),
    ).toBeInTheDocument();
    await expect(hours).toHaveAttribute("aria-invalid", "true");
    await expect(rate).toHaveAttribute("aria-invalid", "true");
  },
};

/** No default hourly rate saved: the rate starts empty and the line amount says Not set. */
export const NoDefaultRate: Story = {
  args: {
    ...baseArgs,
    startLogging: true,
    settings: { ...settingsFixture, defaultHourlyRate: null },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(
      within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Log work" }),
    );
    await expect(canvas.getByTestId("live-entry-amount")).toHaveTextContent("Line amount: Not set");
    await expect(canvas.getByText("Default rate: Not set.")).toBeInTheDocument();
  },
};

/** "Mark as paid" asks for the paid date first, then sends the date picked (S23 follow-ups). */
export const MarkAsPaid: Story = {
  args: {
    ...baseArgs,
    initialTab: "invoices",
    // Midday on the fixtures' today, so the dialog opens on 21 November whatever the real date.
    now: () => new Date("2026-11-21T12:00:00Z"),
    onMarkInvoicePaid: fn(),
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId("mark-paid-33333333-3333-4333-8333-333333333301"));
    await expect(args.onMarkInvoicePaid).not.toHaveBeenCalled();
    // The dialog renders in a portal, outside the canvas.
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: "Mark INV-0001 as paid?",
    });
    await expect(within(dialog).getByLabelText("Paid date")).toHaveTextContent("21 Nov 2026");
    await expect(
      within(dialog).getByText("It will count as paid in the 2026/27 tax year."),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));
    await expect(args.onMarkInvoicePaid).toHaveBeenCalledWith(
      "33333333-3333-4333-8333-333333333301",
      { paidDate: "2026-11-21", addToSelfAssessment: true },
      '"2026-11-06T09:00:00.000Z"',
    );
  },
};

const paidInto: InvoiceDto = {
  ...invoicesFixture[1],
  id: "33333333-3333-4333-8333-333333333303",
  invoiceNumber: "INV-0003",
  taxRecordId: "44444444-4444-4444-8444-444444444401",
};

/** Paid invoices can change their date or go back to not paid, and a void one keeps its hours. */
export const PaymentsAndVoids: Story = {
  args: {
    ...baseArgs,
    initialTab: "invoices",
    onChangeInvoicePaidDate: fn(),
    onMarkInvoiceUnpaid: fn(),
    invoicesInSelfAssessment: {
      otherIncomeTaxYears: ["2026/27"],
      invoiceRecords: [{ id: paidInto.taxRecordId ?? "", amount: 333.33, date: "2026-10-25" }],
    },
    invoices: [
      invoicesFixture[1],
      paidInto,
      {
        ...invoicesFixture[0],
        id: "33333333-3333-4333-8333-333333333304",
        invoiceNumber: "2025-17",
        status: "void",
        entries: [],
        voidedLines: [
          {
            date: "2026-11-05",
            description: "Brand guidelines",
            hoursWorked: 20,
            hourlyRate: 62.5,
            amount: 1250,
            notes: null,
          },
        ],
      },
      {
        ...invoicesFixture[0],
        id: "33333333-3333-4333-8333-333333333305",
        invoiceNumber: "INV-0004",
        status: "void",
        lineCount: 0,
        totalHours: 0,
        entries: [],
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId(`mark-unpaid-${paidInto.id}`));
    await expect(
      within(canvasElement.ownerDocument.body).getByRole("alertdialog", {
        name: "Mark INV-0003 as not paid?",
      }),
    ).toHaveTextContent("£333");
  },
};
