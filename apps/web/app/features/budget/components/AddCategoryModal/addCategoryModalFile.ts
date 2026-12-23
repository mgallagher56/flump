import type { AddCategoryModal } from "./AddCategoryModal";

export type AddCategoryModalComponent = typeof AddCategoryModal;

let fetched: AddCategoryModalComponent | null = null;

/** The form, if its file has arrived since the app opened. */
export const fetchedAddCategoryModal = (): AddCategoryModalComponent | null => fetched;

/** Fetches the form's own file. After a failure the next call asks for it again. */
export const fetchAddCategoryModal = async (): Promise<AddCategoryModalComponent> => {
  const module = await import("./AddCategoryModal");
  fetched = module.AddCategoryModal;
  return fetched;
};
