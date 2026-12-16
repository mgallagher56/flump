/**
 * Whether the page is the one in front: false while another page covers it (an edit form pushed
 * on top, or another tab). Outside a navigator (the screens' own tests) a page counts as in front.
 */
import { useIsFocused } from "expo-router";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";

const ScreenFocusContext = createContext(true);

/** Tells the page inside whether it is in front, for a route to wrap its screen in. */
export function FocusedScreen({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  return <ScreenFocusContext.Provider value={focused}>{children}</ScreenFocusContext.Provider>;
}

/** Whether the page is the one in front (`FocusedScreen`); true outside a route that says. */
export function useScreenFocused(): boolean {
  return useContext(ScreenFocusContext);
}
