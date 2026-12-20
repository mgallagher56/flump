import { cva } from "@repo/ui/styled-system/css";

export const noticeCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

/** The version, its date and its change line, as the email words them. */
export const noticeDetails = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    padding: "4",
    borderRadius: "md",
    bg: "surface.sunken",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
  },
});

/** Counts and dates, so the figures line up. */
export const noticeText = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const noticeCount = cva({
  base: {
    textStyle: "label.md",
    color: "text.primary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const noticeActions = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "3", alignItems: "center" },
});
