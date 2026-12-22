import { cva } from "@repo/ui/styled-system/css";

/** One reading column, as the money guides. */
export const helpRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "8", width: "100%", maxWidth: "46rem" },
});

export const helpGroup = cva({ base: { display: "flex", flexDirection: "column", gap: "3" } });

export const helpText = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: 0 },
});

export const helpList = cva({
  base: { display: "flex", flexDirection: "column", listStyle: "none", margin: 0, padding: 0 },
});

export const helpEntry = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "2",
    py: "4",
    _first: { pt: "0" },
    _last: { pb: "0" },
    "& + &": {
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border",
    },
  },
});

export const helpLink = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
    minHeight: "6",
    "@media (pointer: coarse)": { minHeight: "touch" },
    textStyle: "body.md",
    fontWeight: "semibold",
    color: "primary",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    _hover: { color: "primary.emphasis" },
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});

/** Up to four nations: wraps on a narrow screen or at large text, where a badge would not. */
export const helpNations = cva({ base: { whiteSpace: "normal" } });

export const helpNotice = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});
