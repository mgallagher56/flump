import { UpdateInvoiceRequest } from "@flump/api-contract";
import { validateInvoiceFields } from "@flump/finance-engine/invoicing";
import { describe, expect, it } from "vite-plus/test";

describe("the invoice number rules", () => {
  it.each([
    "INV-0001",
    " 2025/17 ",
    "x".repeat(50),
    "x".repeat(51),
    "",
    "   ",
    "2025\u200b17",
    "2025\u202e17",
    "2025\t17",
    "2025\ufe0f17",
    "2025\u034f17",
    "2025\ud83017",
    "2025\u280017",
    "2025\u316417",
    "Ref \u00e917",
  ])("are the same on the forms and on the server for %j", (invoiceNumber) => {
    const formTakes =
      validateInvoiceFields({ clientName: "Client", vatRateText: "", notes: "", invoiceNumber })
        .invoiceNumber === undefined;
    expect(UpdateInvoiceRequest.safeParse({ invoiceNumber }).success).toBe(formTakes);
  });
});
