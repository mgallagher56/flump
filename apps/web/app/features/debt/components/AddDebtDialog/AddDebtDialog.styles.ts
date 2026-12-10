import { css, cva } from "@repo/ui/styled-system/css";

export const debtForm = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    fontVariantNumeric: "tabular-nums",
  },
});

/** Footer buttons keep their label on one line; the footer stacks them below `sm` instead. */
export const footerButton = css({ whiteSpace: "nowrap", flexShrink: 0 });
