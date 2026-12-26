import { createContext } from "react";

/**
 * Stops the page's scrolling while a finger drags something on it, such as the colour wheel, and
 * lets it go again. `Screen` gives it. Being the touch responder is not enough on iOS, where a scroll
 * view above still follows the finger.
 */
export const HoldScrollContext = createContext<(held: boolean) => void>(() => {});
