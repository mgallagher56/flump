import type { LoaderFunctionArgs } from "react-router";
import { serveReceipt } from "~/services/receipts.server";

// Resource route (no default export): one business payment's receipt.
export const loader = (args: LoaderFunctionArgs) =>
  serveReceipt(args, `/business/payments/${encodeURIComponent(args.params.id ?? "")}/receipt`);
