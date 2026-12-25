import { createContext } from "react";

/** What something dragged inside a sheet needs of the sheet's own scrolling. */
export interface SheetScroll {
  /** Keeps the list still under the finger while something in it is dragged. */
  hold: (held: boolean) => void;
  /** How far down the list is scrolled. */
  at: () => number;
  /** Scrolls by this much, as far as the list goes. */
  by: (delta: number) => void;
  /** Where the list's top and bottom are in the window. */
  edges: (tell: (edges: { top: number; bottom: number }) => void) => void;
}

/** Null outside a `BottomSheet`. */
export const SheetScrollContext = createContext<SheetScroll | null>(null);
