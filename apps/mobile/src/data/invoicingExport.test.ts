import { buildInvoicesCsvExport } from "@flump/finance-engine/invoicing";
import type { InvoicingPageInvoice } from "@flump/finance-engine/invoicing";
import { MEMORY_CACHE, memoryCsvShare } from "../testing/memoryCsvShare";
import { memoryPdfShare } from "../testing/memoryPdfShare";
import { EXPORT_FOLDER } from "./exportData";
import { buildInvoicePdfArtifact, shareCsvExport, shareInvoicePdf } from "./invoicingExport";

const FOLDER = `${MEMORY_CACHE}${EXPORT_FOLDER}/`;
const ARTIFACT = buildInvoicesCsvExport([], "2026-11-21");

describe("shareCsvExport (E12 S23 PR D)", () => {
  it("writes the engine's CSV to the exports folder, shares it, and deletes it when the sheet closes", async () => {
    const { deps, files, shared } = memoryCsvShare();
    expect(await shareCsvExport(deps, ARTIFACT)).toBe("shared");
    expect(deps.files.makeDirectory).toHaveBeenCalledWith(FOLDER);
    expect(shared).toEqual([
      {
        uri: `${FOLDER}invoices-2026-11-21.csv`,
        // A byte order mark first, as web's download, so spreadsheet apps read accents.
        text: `\uFEFF${ARTIFACT.content}`,
        options: { mimeType: "text/csv", UTI: "public.comma-separated-values-text" },
      },
    ]);
    expect(files.size).toBe(0);
  });

  it("deletes the file when the share sheet fails, and says it failed", async () => {
    const { deps, files } = memoryCsvShare();
    deps.share.share = jest.fn(async () => {
      throw new Error("sheet refused");
    });
    expect(await shareCsvExport(deps, ARTIFACT)).toBe("failed");
    expect(files.size).toBe(0);
  });

  it("deletes the file when no share sheet is available", async () => {
    const { deps, files, shared } = memoryCsvShare({ available: false });
    expect(await shareCsvExport(deps, ARTIFACT)).toBe("failed");
    expect(shared).toEqual([]);
    expect(files.size).toBe(0);
  });

  it("fails without sharing when the file cannot be written", async () => {
    const { deps, shared } = memoryCsvShare({ writeFails: true });
    expect(await shareCsvExport(deps, ARTIFACT)).toBe("failed");
    expect(shared).toEqual([]);
    expect(deps.files.remove).toHaveBeenCalledWith(`${FOLDER}invoices-2026-11-21.csv`);
  });

  it("writes nothing off a phone, or for a name the engine would not make", async () => {
    const offPhone = memoryCsvShare();
    expect(
      await shareCsvExport(
        { ...offPhone.deps, files: { ...offPhone.deps.files, cacheDirectory: null } },
        ARTIFACT,
      ),
    ).toBe("failed");
    expect(offPhone.deps.files.writeText).not.toHaveBeenCalled();

    const badName = memoryCsvShare();
    expect(await shareCsvExport(badName.deps, { fileName: "../escape.csv", content: "a" })).toBe(
      "failed",
    );
    expect(badName.deps.files.writeText).not.toHaveBeenCalled();
  });
});

const INVOICE: InvoicingPageInvoice = {
  id: "33333333-3333-4333-8333-333333333302",
  invoiceNumber: "INV-0002",
  status: "issued",
  clientName: "Albion Retail",
  clientEmail: "accounts@albion.test",
  clientAddress: "1 High Street\nYork",
  issueDate: "2026-11-06",
  dueDate: "2026-12-06",
  paidDate: null,
  taxYear: "2026/27",
  lineCount: 1,
  totalHours: 5,
  subtotal: 400,
  vatRatePct: 20,
  vatAmount: 80,
  total: 480,
  notes: "BACS within 30 days",
  taxRecordId: null,
  entries: [
    {
      id: "w1",
      date: "2026-11-05",
      description: "Discovery workshop",
      hoursWorked: 5,
      hourlyRate: 80,
      amount: 400,
    },
  ],
  updatedAt: "2026-11-06T09:00:00.000Z",
};

const SETTINGS = {
  businessName: "Studio North Ltd",
  businessAddress: null,
  businessEmail: null,
  vatNumber: "GB123456789",
};

describe("shareInvoicePdf (S23 follow-ups ruling 3)", () => {
  const artifact = buildInvoicePdfArtifact(INVOICE, SETTINGS);

  it("prints the invoice, moves it into the exports folder under the engine's name, shares it as a PDF, and deletes both files", async () => {
    const { deps, files, shared } = memoryPdfShare();
    expect(artifact.fileName).toBe("invoice-INV-0002.pdf");
    expect(await shareInvoicePdf(deps, artifact)).toBe("shared");
    expect(deps.print.printToFile).toHaveBeenCalledWith(artifact.html);
    expect(deps.files.move).toHaveBeenCalledWith(
      `${MEMORY_CACHE}Print/1.pdf`,
      `${FOLDER}invoice-INV-0002.pdf`,
    );
    expect(shared).toEqual([
      {
        uri: `${FOLDER}invoice-INV-0002.pdf`,
        html: artifact.html,
        options: { mimeType: "application/pdf", UTI: "com.adobe.pdf" },
      },
    ]);
    expect(deps.files.remove).toHaveBeenCalledWith(`${MEMORY_CACHE}Print/1.pdf`);
    expect(deps.files.remove).toHaveBeenCalledWith(`${FOLDER}invoice-INV-0002.pdf`);
    expect(files.size).toBe(0);
  });

  it("deletes the copy when the share sheet fails, and says it failed", async () => {
    const { deps, files } = memoryPdfShare();
    deps.share.share = jest.fn(async () => {
      throw new Error("sheet refused");
    });
    expect(await shareInvoicePdf(deps, artifact)).toBe("failed");
    expect(files.size).toBe(0);
  });

  it("deletes expo-print's file when it cannot be moved", async () => {
    const { deps, files, shared } = memoryPdfShare({ moveFails: true });
    expect(await shareInvoicePdf(deps, artifact)).toBe("failed");
    expect(shared).toEqual([]);
    expect(deps.files.remove).toHaveBeenCalledWith(`${MEMORY_CACHE}Print/1.pdf`);
    expect(files.size).toBe(0);
  });

  it("fails without sharing when the PDF cannot be made", async () => {
    const { deps, files, shared } = memoryPdfShare({ printFails: true });
    expect(await shareInvoicePdf(deps, artifact)).toBe("failed");
    expect(shared).toEqual([]);
    expect(files.size).toBe(0);
  });

  it("makes no PDF when no share sheet is available", async () => {
    const { deps, files } = memoryPdfShare({ available: false });
    expect(await shareInvoicePdf(deps, artifact)).toBe("failed");
    expect(deps.print.printToFile).not.toHaveBeenCalled();
    expect(files.size).toBe(0);
  });

  it("a removal that fails is left to the sweep and still answers", async () => {
    const { deps } = memoryPdfShare();
    deps.files.remove = jest.fn(async () => {
      throw new Error("busy");
    });
    expect(await shareInvoicePdf(deps, artifact)).toBe("shared");
  });

  it("never removes a file outside the app's cache folder", async () => {
    const { deps } = memoryPdfShare({ moveFails: true });
    deps.print.printToFile = jest.fn(async () => ({ uri: "file:///elsewhere/out.pdf" }));
    expect(await shareInvoicePdf(deps, artifact)).toBe("failed");
    expect(deps.files.remove).not.toHaveBeenCalledWith("file:///elsewhere/out.pdf");
  });

  it("makes nothing off a phone, or for a name the engine would not make", async () => {
    const offPhone = memoryPdfShare();
    expect(
      await shareInvoicePdf(
        { ...offPhone.deps, files: { ...offPhone.deps.files, cacheDirectory: null } },
        artifact,
      ),
    ).toBe("failed");
    expect(offPhone.deps.print.printToFile).not.toHaveBeenCalled();

    for (const fileName of ["../escape.pdf", "invoice-INV/0002.pdf", "invoice-.pdf", "a.pdf"]) {
      const badName = memoryPdfShare();
      expect(await shareInvoicePdf(badName.deps, { ...artifact, fileName })).toBe("failed");
      expect(badName.deps.print.printToFile).not.toHaveBeenCalled();
    }
  });
});
