import type { LoaderFunctionArgs } from "react-router";
import { serveReceipt } from "~/services/receipts.server";

// Resource route (no default export): one tax record's receipt.
export const loader = (args: LoaderFunctionArgs) =>
  serveReceipt(args, `/tax-records/${encodeURIComponent(args.params.id ?? "")}/receipt`);
