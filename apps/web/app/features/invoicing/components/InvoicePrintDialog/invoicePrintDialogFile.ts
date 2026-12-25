import type { InvoicePrintDialog } from "./InvoicePrintDialog";

export type InvoicePrintDialogComponent = typeof InvoicePrintDialog;

let fetched: InvoicePrintDialogComponent | null = null;

export const fetchedInvoicePrintDialog = (): InvoicePrintDialogComponent | null => fetched;

export const fetchInvoicePrintDialog = async (): Promise<InvoicePrintDialogComponent> => {
  const module = await import("./InvoicePrintDialog");
  fetched = module.InvoicePrintDialog;
  return fetched;
};
