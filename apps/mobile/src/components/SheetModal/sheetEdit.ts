import { createContext, useContext } from "react";

/**
 * Tells the sheet around a control that the person has typed or chosen something in it. In a step of
 * the form it counts for the step alone, and goes when the step is left; `stepKept` says the form
 * took what the step held.
 */
export type MarkSheetEdited = (what?: { stepKept: true }) => void;

export const SheetEditContext = createContext<MarkSheetEdited>(() => {});

/**
 * For a control that can sit in a sheet: call it when the person changes something, so the sheet
 * stops closing on a swipe and nothing typed is lost. Does nothing outside a sheet.
 */
export const useMarkSheetEdited = () => useContext(SheetEditContext);
