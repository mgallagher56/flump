import { css, cva } from "@repo/ui/styled-system/css";

export const pageRoot = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    minWidth: 0,
  },
});

export const savedSection = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    minWidth: 0,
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
