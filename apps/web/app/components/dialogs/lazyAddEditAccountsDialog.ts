import { lazy } from "react";
import type { ComponentProps, FC, LazyExoticComponent } from "react";
import type AddEditAccountsDialogBtn from "./addEditAccountsDialog/AddEditAccountsDialog";

type AddEditAccountsDialogProps = ComponentProps<typeof AddEditAccountsDialogBtn>;

/**
 * The account form, loaded on first open, for a page that adds an account in place (Mortgage):
 * the form and its field sets stay out of that page's first load (`scripts/check-web-weight.ts`).
 * Render it inside `<Suspense>`, only once asked for.
 */
export const LazyAddEditAccountsDialog: LazyExoticComponent<FC<AddEditAccountsDialogProps>> = lazy(
  async () => await import("./addEditAccountsDialog/AddEditAccountsDialog"),
);
