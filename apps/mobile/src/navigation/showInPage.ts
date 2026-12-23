import { createContext, useContext } from "react";
import type { ViewInstance } from "react-native";

/**
 * Brings a line that answers a press into view, given by a scrolling `Screen` (a no-op anywhere
 * else): the page scrolls only when the line is out of view, and only while what was pressed is
 * still on screen, so someone who has since scrolled away is left where they are.
 */
export const ShowInPage = createContext<(view: ViewInstance) => void>(() => {});

export const useShowInPage = () => useContext(ShowInPage);
