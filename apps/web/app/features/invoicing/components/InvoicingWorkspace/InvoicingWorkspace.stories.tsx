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

/** Log work opens a dialog with the add form (Home's Log work opens it straight away). */
export const LogWorkDialog: Story = {
  args: { ...baseArgs, startLogging: true },
  play: async ({ canvasElement }) => {
    // The dialog renders in a portal, outside the canvas.
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: "Log billable work",
    });
    await expect(within(dialog).getByLabelText("Work description")).toHaveFocus();
    await expect(
      within(dialog).getByText(
        "For your own records. It only shows on an invoice if you choose Show extra detail.",
      ),
    ).toBeInTheDocument();
  },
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
    await userEvent.click(within(dialog).getByLabelText("Design system token audit"));
    await userEvent.type(within(dialog).getByLabelText("VAT rate (%)"), "20");
    await expect(within(dialog).getByText("VAT (20%)")).toBeInTheDocument();
  },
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
      within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Log billable work" }),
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
      within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Log billable work" }),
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
    await expect(within(dialog).getByLabelText("Paid date")).toHaveValue("2026-11-21");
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
