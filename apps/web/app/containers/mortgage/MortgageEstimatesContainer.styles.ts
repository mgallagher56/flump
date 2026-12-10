import { css, cva } from "@repo/ui/styled-system/css";

/** PageBody's short-viewport query (a phone in landscape), kept literal so Panda extracts it. */
const SHORT_VIEWPORT =
  "@media screen and (max-height: 479.98px) and (orientation: landscape) and (pointer: coarse)";

/** Added to `PageBody`, which owns the layout and the gap between sections. */
export const pageRoot = cva({
  base: { minWidth: 0 },
});

/** Hero and strip, the page section gap apart as on every page. */
export const savedSection = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "page.section",
    minWidth: 0,
    // Closes up with PageBody's sections on a short landscape screen.
    [SHORT_VIEWPORT]: { gap: "4" },
  },
});

export const tabPanel = cva({
  base: {
    paddingTop: "16px",
    minWidth: 0,
  },
});

export const standingNotice = css({
  textStyle: "body.sm",
  color: "text.secondary",
  margin: "0 0 8px",
});

/** The one line pointing a mortgage holder to the rate change on Mortgage. */
export const rateChangeLine = cva({
  base: {
    margin: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    "& a": {
      color: "primary",
      fontWeight: "semibold",
      textDecoration: "underline",
      textUnderlineOffset: "3px",
    },
  },
});
