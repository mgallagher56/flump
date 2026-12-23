import type AddEditAccountsDialogBtn from "./AddEditAccountsDialog";

export type AddEditAccountsDialogComponent = typeof AddEditAccountsDialogBtn;

let fetched: AddEditAccountsDialogComponent | null = null;

/** The account form, if its file has arrived since the app opened. */
export const fetchedAddEditAccountsDialog = (): AddEditAccountsDialogComponent | null => fetched;

/** Fetches the account form's own file. After a failure the next call asks for it again. */
export const fetchAddEditAccountsDialog = async (): Promise<AddEditAccountsDialogComponent> => {
  const module = await import("./AddEditAccountsDialog");
  fetched = module.default;
  return fetched;
};
