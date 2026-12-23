import { css } from "@repo/ui/styled-system/css";

/** Short numbered steps down a line, a smaller, still cousin of the home page's "Start in minutes". */
export const rail = css({ listStyle: "none", margin: 0, padding: 0, display: "grid" });

export const railStep = css({
  position: "relative",
  display: "grid",
  gridTemplateColumns: "32px minmax(0, 1fr)",
  columnGap: "3",
  alignItems: "start",
  textStyle: "body.md",
  color: "text.primary",
  "&:not(:last-child)": { pb: "4" },
  // The line to the next step, from under this number to the top of the next.
  "&:not(:last-child)::before": {
    content: '""',
    position: "absolute",
    left: "15px",
    top: "32px",
    bottom: "0",
    width: "2px",
    backgroundColor: "chart.primary",
  },
});

/** The words sit on the number's own middle line while they fit on one line. */
export const railText = css({ minWidth: 0, pt: "1" });

/** The number on a filled circle, as the home page's steps rest (words on `primary.solid`). */
export const stepNumber = css({
  display: "grid",
  placeItems: "center",
  flex: "none",
  width: "32px",
  height: "32px",
  borderRadius: "full",
  backgroundColor: "primary.solid",
  color: "primary.foreground",
  fontSize: "sm",
  fontWeight: "bold",
  fontVariantNumeric: "tabular-nums",
});
