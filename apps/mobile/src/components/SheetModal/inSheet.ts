import { createContext } from "react";

/** True inside a sheet (`SheetModal`): a window over the page, which never repeats its title. */
export const InSheetContext = createContext(false);
