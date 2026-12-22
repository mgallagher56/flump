import type { ChildcareEntryDialog } from "./ChildcareEntryDialog";

export type ChildcareEntryDialogComponent = typeof ChildcareEntryDialog;

/**
 * Fetches the form's own file. Only the childcare calculator opens it, so it stays out of Budget's
 * first load. Not `React.lazy`: that takes the whole page down when the fetch fails.
 */
export const fetchChildcareEntryDialog = async (): Promise<ChildcareEntryDialogComponent> =>
  (await import("./ChildcareEntryDialog")).ChildcareEntryDialog;
