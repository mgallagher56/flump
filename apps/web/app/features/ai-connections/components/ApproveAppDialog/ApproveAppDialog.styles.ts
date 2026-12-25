import { cva } from "@repo/ui/styled-system/css";

/** An app's name can be one long host, so it breaks inside the dialog. */
export const appTitle = cva({ base: { overflowWrap: "anywhere" } });
