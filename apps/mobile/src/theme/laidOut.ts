import { createContext } from "react";

/**
 * False inside a section that is closed but still mounted (`CollapsibleSection`), whose content has
 * no size until it opens. `Text` reads it to measure its words on opening, not while they have none.
 */
export const LaidOutContext = createContext(true);
