import { cva } from "@repo/ui/styled-system/css";

export const accountForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "16px" },
});

/** A text box with suggestions: the browser's own small arrow gives way to Flump's. */
export const providerField = cva({
  base: { "& input::-webkit-calendar-picker-indicator": { display: "none !important" } },
});
