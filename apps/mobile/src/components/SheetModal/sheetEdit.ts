import { createContext, useContext } from "react";

/** Tells the sheet around a control that the person has typed or chosen something in it. */
export const SheetEditContext = createContext<() => void>(() => {});

/**
 * For a control that can sit in a sheet: call it when the person changes something, so the sheet
 * stops closing on a swipe and nothing typed is lost. Does nothing outside a sheet.
 */
export const useMarkSheetEdited = () => useContext(SheetEditContext);
