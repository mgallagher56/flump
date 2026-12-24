import { describe, expect, it } from "vite-plus/test";
import {
  AgentUpdateInvoicingSettingsRequest,
  CreateInvoiceRequest,
  CreateWorkLogEntryRequest,
  InvoiceDto,
  InvoiceListQuery,
  INVOICING_BUSINESS_DETAIL_FIELDS,
  InvoicingSettingsDto,
  MarkInvoicePaidRequest,
  plainLine,
  ProposedInvoice,
  ProposedInvoiceEdit,
  UpdateInvoiceRequest,
  UpdateInvoicingSettingsRequest,
  UpdateWorkLogEntryRequest,
  WorkLogListQuery,
} from "./domains/invoicing.js";

describe("invoicing contract schemas (E37 S1)", () => {
  it("validates InvoicingSettingsDto and UpdateInvoicingSettingsRequest with optional vatNumber", () => {
    const settings = {
      id: "123e4567-e89b-12d3-a456-426614174000",
      defaultHourlyRate: 75,
      businessName: "Studio Ltd",
      businessAddress: "12 High Street, London",
      businessEmail: "billing@studio.example",
      vatNumber: "GB123456789",
      invoicePrefix: "INV-",
      nextInvoiceSequence: 1,
      defaultPaymentTermsDays: 30,
      createdAt: "2026-11-21T10:00:00.000Z",
      updatedAt: "2026-11-21T10:00:00.000Z",
    };
    expect(InvoicingSettingsDto.safeParse(settings).success).toBe(true);
    expect(InvoicingSettingsDto.safeParse({ ...settings, extra: true }).success).toBe(false);

    const parsedUpdate = UpdateInvoicingSettingsRequest.parse({
      defaultHourlyRate: 85,
      businessName: "  Studio Ltd  ",
      vatNumber: "  GB123456789  ",
      invoicePrefix: "  INV-  ",
      nextInvoiceSequence: 5,
      defaultPaymentTermsDays: 14,
    });
    expect(parsedUpdate.businessName).toBe("Studio Ltd");
    expect(parsedUpdate.vatNumber).toBe("GB123456789");
    expect(parsedUpdate.invoicePrefix).toBe("INV-");

    expect(UpdateInvoicingSettingsRequest.safeParse({ defaultHourlyRate: -1 }).success).toBe(false);
    expect(UpdateInvoicingSettingsRequest.safeParse({ nextInvoiceSequence: 0 }).success).toBe(
      false,
    );
  });

  it("takes an agent's edit of the business details with the form's own rules (owner, 11 Dec)", () => {
    expect(INVOICING_BUSINESS_DETAIL_FIELDS).toEqual([
      "businessName",
      "businessEmail",
      "businessAddress",
      "vatNumber",
    ]);
    expect(
      AgentUpdateInvoicingSettingsRequest.parse({
        businessName: "  Studio Ltd  ",
        businessEmail: " billing@studio.example ",
        businessAddress: " 12 High Street, London ",
        vatNumber: " GB123456789 ",
      }),
    ).toEqual({
      businessName: "Studio Ltd",
      businessEmail: "billing@studio.example",
      businessAddress: "12 High Street, London",
      vatNumber: "GB123456789",
    });
    // null clears a detail, as the form does.
    expect(AgentUpdateInvoicingSettingsRequest.parse({ vatNumber: null })).toEqual({
      vatNumber: null,
    });
  });

  it.each([
    ["businessName", "", "too_small"],
    ["businessName", "x".repeat(201), "too_big"],
    ["businessAddress", "   ", "too_small"],
    ["businessAddress", "x".repeat(501), "too_big"],
    ["businessEmail", "not an email", "invalid_format"],
    ["vatNumber", "x".repeat(33), "too_big"],
  ])("refuses an agent's %s outside the form's limits on its own key", (key, value, code) => {
    const parsed = AgentUpdateInvoicingSettingsRequest.safeParse({ [key]: value });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual([key]);
    expect(parsed.error?.issues[0]?.code).toBe(code);
    // The limits are the form's own: the same value fails the form's schema too.
    expect(UpdateInvoicingSettingsRequest.safeParse({ [key]: value }).success).toBe(false);
  });

  it.each([
    ["businessName", "North\u200BStudio Ltd", "a zero-width space"],
    ["businessName", "Studio \u202Edtl\u202C", "a right-to-left override"],
    ["businessEmail", "billing\u2060@north.example", "a word joiner"],
    ["businessAddress", "2 Canal Street\u0000Leeds", "a NUL"],
    ["businessAddress", "2 Canal Street\tLeeds", "a tab"],
    ["businessAddress", "2 Canal Street\u0085Leeds", "a C1 next line"],
    ["vatNumber", "GB123\u00AD456789", "a soft hyphen"],
    ["businessName", "\uFEFFStudio Ltd", "a byte order mark the trim would drop"],
    ["businessAddress", "2 Canal Street\u2028Leeds", "a line separator"],
    ["businessAddress", "2 Canal Street\u2029Leeds", "a paragraph separator"],
    ["businessName", "Studio\uE000 Ltd", "a private use character"],
    ["vatNumber", "GB123\u3164456789", "a Hangul filler"],
    ["vatNumber", "GB123\uFFA0456789", "a half-width Hangul filler"],
    ["businessName", "Studio\u115F Ltd", "a Hangul choseong filler"],
    ["businessName", "Studio\u1160 Ltd", "a Hangul jungseong filler"],
    ["businessEmail", "billing\u2800@north.example", "a blank Braille pattern"],
  ])("refuses an agent's %s holding %s on its key, never its value", (key, value) => {
    const parsed = AgentUpdateInvoicingSettingsRequest.safeParse({ [key]: value });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual([key]);
    expect(JSON.stringify(parsed.error?.issues)).not.toContain(value);
  });

  it("takes line breaks in an agent's business address only", () => {
    expect(
      AgentUpdateInvoicingSettingsRequest.parse({
        businessAddress: "2 Canal Street\r\nLeeds\nLS1 4DL",
      }),
    ).toEqual({ businessAddress: "2 Canal Street\r\nLeeds\nLS1 4DL" });
    expect(
      AgentUpdateInvoicingSettingsRequest.safeParse({ businessName: "North\nStudio" }).success,
    ).toBe(false);
    // The form itself still takes what the user types: the refusal is for agents only.
    expect(
      UpdateInvoicingSettingsRequest.safeParse({ businessName: "North\u200BStudio" }).success,
    ).toBe(true);
  });

  it("takes a business detail at the form's limits", () => {
    expect(
      AgentUpdateInvoicingSettingsRequest.safeParse({
        businessName: "x".repeat(200),
        businessAddress: "x".repeat(500),
        vatNumber: "x".repeat(32),
      }).success,
    ).toBe(true);
  });

  it("takes an agent's edit of the numbering, rate and terms, and stays strict", () => {
    expect(
      AgentUpdateInvoicingSettingsRequest.parse({
        defaultHourlyRate: 85,
        invoicePrefix: "  ACME-  ",
        nextInvoiceSequence: 5,
        defaultPaymentTermsDays: 14,
      }),
    ).toEqual({
      defaultHourlyRate: 85,
      invoicePrefix: "ACME-",
      nextInvoiceSequence: 5,
      defaultPaymentTermsDays: 14,
    });
    expect(AgentUpdateInvoicingSettingsRequest.safeParse({ extra: 1 }).error?.issues[0]?.code).toBe(
      "unrecognized_keys",
    );
  });

  it("validates CreateWorkLogEntryRequest, UpdateWorkLogEntryRequest, and WorkLogListQuery", () => {
    const validCreate = CreateWorkLogEntryRequest.parse({
      date: "2026-11-21",
      description: "  API integration work  ",
      hoursWorked: 3.75,
      hourlyRate: 80,
      clientName: "  Acme Ltd  ",
      incomeSource: "self-employed",
    });
    expect(validCreate.description).toBe("API integration work");
    expect(validCreate.clientName).toBe("Acme Ltd");

    expect(
      CreateWorkLogEntryRequest.safeParse({
        date: "2026-11-21",
        description: "Work",
        hoursWorked: 1.125, // > 2dp rejected
        hourlyRate: 80,
      }).success,
    ).toBe(false);

    expect(UpdateWorkLogEntryRequest.safeParse({ hoursWorked: 2.5 }).success).toBe(true);
    expect(
      WorkLogListQuery.safeParse({
        fromDate: "2026-04-06",
        toDate: "2027-04-05",
        billed: "false",
        limit: "50",
      }).success,
    ).toBe(true);
  });

  it("validates CreateInvoiceRequest, UpdateInvoiceRequest, MarkInvoicePaidRequest, and InvoiceDto", () => {
    const entryId = "123e4567-e89b-12d3-a456-426614174001";
    const createNoVat = CreateInvoiceRequest.parse({
      workLogEntryIds: [entryId],
      clientName: "  Acme Client  ",
      issueDate: "2026-11-21",
    });
    expect(createNoVat.clientName).toBe("Acme Client");
    expect(createNoVat.vatRatePct).toBeUndefined();

    const createWithVat = CreateInvoiceRequest.parse({
      workLogEntryIds: [entryId],
      clientName: "Acme Client",
      issueDate: "2026-11-21",
      vatRatePct: 20,
    });
    expect(createWithVat.vatRatePct).toBe(20);

    expect(
      CreateInvoiceRequest.safeParse({
        workLogEntryIds: [],
        clientName: "Acme",
        issueDate: "2026-11-21",
      }).success,
    ).toBe(false);

    expect(UpdateInvoiceRequest.safeParse({ vatRatePct: null }).success).toBe(true);
    expect(MarkInvoicePaidRequest.safeParse({ paidDate: "2026-11-25" }).success).toBe(true);
    expect(InvoiceListQuery.safeParse({ status: "issued", limit: "25" }).success).toBe(true);

    const dto = {
      id: "123e4567-e89b-12d3-a456-426614174002",
      invoiceNumber: "INV-0001",
      status: "issued",
      clientName: "Acme Client",
      clientEmail: null,
      clientAddress: null,
      issueDate: "2026-11-21",
      dueDate: "2026-12-21",
      paidDate: null,
      taxYear: "2026/27",
      lineCount: 1,
      totalHours: 10,
      subtotal: 1250,
      vatRatePct: 20,
      vatAmount: 250,
      total: 1500,
      notes: null,
      taxRecordId: null,
      entries: [],
      createdAt: "2026-11-21T10:00:00.000Z",
      updatedAt: "2026-11-21T10:00:00.000Z",
    };
    expect(InvoiceDto.safeParse(dto).success).toBe(true);
  });
});

describe("what an AI app can propose for an invoice", () => {
  const HIDDEN = "Harbour\u200bLtd";

  it.each([
    [{ status: "issued" }, true],
    [{ status: "paid", paidDate: "2026-04-05" }, true],
    [{ clientName: "Harbour Ltd" }, true],
    [{ status: "paid" }, false],
    [{ paidDate: "2026-04-05" }, false],
    [{ status: "issued", paidDate: "2026-04-05" }, false],
    [{ status: "void" }, false],
    [{ status: "draft" }, false],
    [{ clientName: HIDDEN }, false],
  ])("takes the edit %j: %s", (edit, isTaken) => {
    expect(ProposedInvoiceEdit.safeParse(edit).success).toBe(isTaken);
  });

  it("refuses a new draft whose client name hides a character", () => {
    const draft = {
      workLogEntryIds: ["123e4567-e89b-12d3-a456-426614174000"],
      clientName: "Harbour Ltd",
      issueDate: "2026-04-05",
    };
    expect(ProposedInvoice.safeParse(draft).success).toBe(true);
    expect(ProposedInvoice.safeParse({ ...draft, clientName: HIDDEN }).success).toBe(false);
  });

  it("quotes saved text on one line, with each hidden character read as a space", () => {
    expect(plainLine(` ${HIDDEN}\n  Quay\tRoad `)).toBe("Harbour Ltd Quay Road");
  });
});
