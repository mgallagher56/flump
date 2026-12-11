import { z } from "zod";
import { PageCursor } from "../pagination.js";
import { AccountListResponse } from "./accounts.js";
import { BudgetEntryListResponse } from "./budget.js";
import { UserProfileResponse } from "./profile.js";
import { TaxRecordListResponse } from "./tax.js";

/**
 * One list inside the workspace: the first page of that table's own list route (same rows, same
 * order, same page size), and the cursor of the next page when there is one. A client reads the
 * rest from the list route with `cursor=<nextCursor>`, so a user over a page size never loses rows.
 */
const workspaceList = <T extends z.ZodType>(items: T) =>
  z.strictObject({
    items,
    /** The list route's `X-Next-Cursor` for the next page; null when this is every row. */
    nextCursor: PageCursor.nullable(),
  });

/**
 * GET /workspace: the signed-in user's rows the financial picture is built from, read in one
 * read-only transaction so they agree with each other. `accounts` carry their monthly values
 * (`details`), as `GET /accounts` does. The per-table list routes stay for every other reader.
 */
export const WorkspaceResponse = z.strictObject({
  profile: UserProfileResponse,
  accounts: workspaceList(AccountListResponse),
  budgetEntries: workspaceList(BudgetEntryListResponse),
  taxRecords: workspaceList(TaxRecordListResponse),
});
export type WorkspaceResponse = z.infer<typeof WorkspaceResponse>;
