import { ACCOUNT_EXPORT_SECTIONS } from "@flump/api-contract";
import type { AccountExportKey } from "@flump/api-contract";

/** Type guard for an export section key from query parameters. */
export function isAccountExportKey(value: string): value is AccountExportKey {
  return Object.hasOwn(ACCOUNT_EXPORT_SECTIONS, value);
}
