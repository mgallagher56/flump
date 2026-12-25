import { PRODUCT } from "@flump/product";
import { downloadFile } from "~/utils/downloadFile";
import { ACCOUNT_EXPORT_PATH } from "./account";

/** The whole export as one JSON document, or as a CSV spreadsheet. */
export type ExportFormat = "json" | "csv";

const FILENAME = new RegExp(
  `filename="(${PRODUCT.fileSlug}-export-\\d{4}-\\d{2}-\\d{2}\\.(?:json|csv))"`,
  "i",
);

/** Fetches the export through the web server and hands it to the browser as a file download. */
export const downloadAccountExport = (format: ExportFormat = "json"): Promise<void> =>
  downloadFile(format === "csv" ? `${ACCOUNT_EXPORT_PATH}?format=csv` : ACCOUNT_EXPORT_PATH, {
    filename: FILENAME,
    fallback: `${PRODUCT.fileSlug}-export.${format}`,
  });
