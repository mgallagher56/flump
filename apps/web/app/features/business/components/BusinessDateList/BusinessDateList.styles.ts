import { cva } from "@repo/ui/styled-system/css";

/** Above the row's own stretched button, so a press here is not a press on the row. */
export const doneButton = cva({ base: { position: "relative", zIndex: "1" } });
