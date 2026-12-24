import { buildInvoicePrintModel } from "@flump/finance-engine/invoicing";
import type { InvoicePrintModel, InvoicingPageInvoice } from "@flump/finance-engine/invoicing";
import { buildInvoicePdfHtml, documentColour, escapeHtml } from "./invoicePdfHtml";

const INVOICE: InvoicingPageInvoice = {
  id: "i1",
  invoiceNumber: "INV-0003",
  status: "paid",
  clientName: "Northumbrian Co",
  clientEmail: "accounts@northumbrian.test",
  clientAddress: "2 Quayside\nNewcastle",
  issueDate: "2026-10-10",
  dueDate: "2026-11-09",
  paidDate: "2026-11-20",
  taxYear: "2026/27",
  lineCount: 2,
  totalHours: 12.5,
  subtotal: 1000.5,
  vatRatePct: 20,
  vatAmount: 200.1,
  total: 1200.6,
  notes: "BACS within 30 days",
  taxRecordId: null,
  entries: [
    {
      id: "w1",
      date: "2026-10-01",
      description: "Discovery workshop",
      hoursWorked: 10,
      hourlyRate: 80,
      amount: 800,
    },
    {
      id: "w2",
      date: "2026-10-02",
      description: "Follow-up",
      hoursWorked: 2.5,
      hourlyRate: 80.2,
      amount: 200.5,
    },
  ],
};

const SETTINGS = {
  businessName: "Studio North Ltd",
  businessAddress: "1 High Street\nYork",
  businessEmail: "hello@studionorth.test",
  vatNumber: "GB123456789",
};

/** The page's text, tags dropped and spaces folded, to read as the sheet does. */
const text = (html: string) =>
  html
    .replace(/<style>[\s\S]*?<\/style>/, "")
    .replace(/<title>[\s\S]*?<\/title>/, "")
    .replaceAll(/<[^>]+>/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();

describe("buildInvoicePdfHtml (S23 follow-ups ruling 3)", () => {
  it("is a well-formed document that starts with the doctype, as expo-print asks", () => {
    const html = buildInvoicePdfHtml(buildInvoicePrintModel(INVOICE, SETTINGS));
    expect(html.startsWith('<!DOCTYPE html>\n<html lang="en-GB">')).toBe(true);
    expect(html.trimEnd().endsWith("</html>")).toBe(true);
  });

  it("holds exactly web's print sheet, in its order, with pence on every figure and dates as the app shows them", () => {
    const html = buildInvoicePdfHtml(buildInvoicePrintModel(INVOICE, SETTINGS));
    expect(text(html)).toBe(
      [
        "Studio North Ltd",
        "1 High Street York",
        "hello@studionorth.test",
        "VAT number GB123456789",
        "Invoice INV-0003",
        "Bill to",
        "Northumbrian Co",
        "accounts@northumbrian.test",
        "2 Quayside Newcastle",
        "Issue date 10 Oct 2026",
        "Due date 9 Nov 2026",
        "Paid date 20 Nov 2026",
        "Amount paid £1,200.60",
        // £80 and £80.20: mixed rates, so a Rate column and no single rate.
        "Date Description Hours Rate Amount",
        // Whole pounds print with pence on an invoice, as on web's sheet.
        "1 Oct 2026 Discovery workshop 10.00 £80.00 £800.00",
        "2 Oct 2026 Follow-up 2.50 £80.20 £200.50",
        // 10.00 + 2.50 = 12.50 hours.
        "Subtotal (12.50 hours) £1,000.50",
        "VAT (20%) £200.10",
        "Total paid £1,200.60",
        "Payment details BACS within 30 days",
      ].join(" "),
    );
    expect(html).not.toContain("Print preview");
    expect(html).toContain('<html lang="en-GB">');
    // Figures line up in columns.
    expect(html).toContain("font-variant-numeric: tabular-nums");
  });

  it("leaves out what web leaves out: the business name falls back, and no VAT, paid date, contact lines or notes", () => {
    const html = buildInvoicePdfHtml(
      buildInvoicePrintModel(
        {
          ...INVOICE,
          status: "issued",
          paidDate: null,
          clientEmail: null,
          clientAddress: null,
          vatRatePct: null,
          vatAmount: 0,
          total: 1000.5,
          notes: null,
        },
        { businessName: null, businessAddress: null, businessEmail: "", vatNumber: null },
      ),
    );
    const page = text(html);
    expect(page.startsWith("Self-employed invoice Invoice INV-0003 Bill to Northumbrian Co")).toBe(
      true,
    );
    for (const absent of ["VAT", "Paid date", "Payment details", "Status", "@", "Quayside"]) {
      expect(page).not.toContain(absent);
    }
    expect(page).toContain("Due date 9 Nov 2026 Amount due £1,000.50 Date Description");
    expect(page.endsWith("Subtotal (12.50 hours) £1,000.50 Total due £1,000.50")).toBe(true);
  });

  it("a void invoice asks for no payment: neither due nor paid, and no payment details", () => {
    const page = text(
      buildInvoicePdfHtml(
        buildInvoicePrintModel({ ...INVOICE, status: "void", paidDate: null }, SETTINGS),
      ),
    );
    expect(page).toContain("Due date 9 Nov 2026 Status Void Amount £1,200.60 Date");
    expect(page).toContain("VAT (20%) £200.10 Total £1,200.60");
    expect(page).not.toMatch(/(Amount|Total) due|Payment details|BACS/);
  });

  it("shows one shared rate once, with no Rate column", () => {
    const oneRate = {
      ...INVOICE,
      entries: INVOICE.entries.map((entry) => ({ ...entry, hourlyRate: 80 })),
    };
    const page = text(buildInvoicePdfHtml(buildInvoicePrintModel(oneRate, SETTINGS)));
    expect(page).toContain("Paid date 20 Nov 2026 Rate £80.00 per hour Amount paid");
    expect(page).toContain(
      "Date Description Hours Amount 1 Oct 2026 Discovery workshop 10.00 £800.00",
    );
  });

  it("prints a line's extra detail under its description only when asked", () => {
    const withNotes = {
      ...INVOICE,
      entries: INVOICE.entries.map((entry, i) =>
        i === 0 ? { ...entry, notes: "Agenda and notes sent." } : entry,
      ),
    };
    const plain = buildInvoicePdfHtml(buildInvoicePrintModel(withNotes, SETTINGS));
    expect(plain).not.toContain("Agenda and notes sent.");
    const detailed = buildInvoicePdfHtml(
      buildInvoicePrintModel(withNotes, SETTINGS, { showExtraDetail: true }),
    );
    expect(detailed).toContain(
      '<div class="description">Discovery workshop</div><div class="detail">Agenda and notes sent.</div>',
    );
  });

  it("prints black on white from the printed document's tokens, whatever the theme", () => {
    const html = buildInvoicePdfHtml(buildInvoicePrintModel(INVOICE, SETTINGS));
    expect(html).toContain("color: #0f172a; background: #ffffff;");
  });

  it("pairs each total's label with its amount in a description list", () => {
    const html = buildInvoicePdfHtml(buildInvoicePrintModel(INVOICE, SETTINGS));
    expect(html).toContain(
      [
        '<dl class="totals">',
        '<div class="total-row"><dt>Subtotal (12.50 hours)</dt><dd class="num">£1,000.50</dd></div>',
        '<div class="total-row"><dt>VAT (20%)</dt><dd class="num">£200.10</dd></div>',
        '<div class="total-row grand"><dt>Total paid</dt><dd class="num">£1,200.60</dd></div>',
        "</dl>",
      ].join("\n"),
    );
  });

  it("reads each printed document colour, and fails loudly when one is missing", () => {
    expect(documentColour("material.document.inkMuted")).toBe("#475569");
    expect(() => documentColour("material.document.rule", {})).toThrow(
      "Missing printed document colour token: material.document.rule",
    );
    expect(() => documentColour("material.document.ink", { "material.document.ink": "" })).toThrow(
      /material\.document\.ink/,
    );
  });

  it("writes no undefined colour into its stylesheet", () => {
    const html = buildInvoicePdfHtml(buildInvoicePrintModel(INVOICE, SETTINGS));
    expect(html).not.toContain("undefined");
  });

  it("escapes every typed value, so nothing typed becomes markup", () => {
    const hostile = `<script>alert("x")</script><img src=x onerror='y'>&`;
    const model: InvoicePrintModel = {
      ...buildInvoicePrintModel(INVOICE, SETTINGS),
      invoiceNumber: hostile,
      businessName: hostile,
      businessAddress: hostile,
      businessEmail: hostile,
      vatNumber: hostile,
      clientName: hostile,
      clientEmail: hostile,
      clientAddress: hostile,
      notes: hostile,
      lines: [
        {
          id: "w1",
          date: hostile,
          description: hostile,
          detail: hostile,
          hoursWorked: 1,
          hoursFormatted: hostile,
          hourlyRate: 1,
          hourlyRateFormatted: "£1.00",
          amount: 1,
          amountFormatted: "£1.00",
        },
      ],
    };
    const html = buildInvoicePdfHtml(model);
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    const escaped = escapeHtml(hostile);
    // Every typed value, escaped: the invoice number twice (the page title and the heading), the
    // date shown as typed when it is not a date, and the line's extra detail.
    expect(html.split(escaped).length - 1).toBe(14);
    // Nothing of it is left anywhere unescaped.
    expect(html.replaceAll(escaped, "")).not.toMatch(/alert|onerror/);
  });

  it("loads nothing from anywhere: no scripts, no links, no remote URLs, and a policy that allows inline styles only", () => {
    const html = buildInvoicePdfHtml(buildInvoicePrintModel(INVOICE, SETTINGS));
    expect(html).not.toMatch(/<script|<link|<img|<iframe|@import|url\(/i);
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).toContain(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    );
  });

  it("escapes the five HTML characters", () => {
    expect(escapeHtml(`a & b < c > d " e ' f`)).toBe("a &amp; b &lt; c &gt; d &quot; e &#39; f");
  });
});
