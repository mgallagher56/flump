import { cva } from "@repo/ui/styled-system/css";

/**
 * One column, or two from lg: Your age and pay is as tall as the other cards together, so it takes
 * the second column and they stack beside it with no hole (fix 13.4). The rows are the heading and
 * card of each section on the left (`sharedHeadingRows`); the last takes what is left, so the
 * cards keep their own heights.
 */
export const profileGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" },
    gridTemplateRows: { lg: "repeat(4, auto) 1fr" },
    alignItems: "start",
    gap: "page.section",
    minWidth: 0,
    "& > #settings-age-and-pay": { gridColumn: { lg: "2" }, gridRow: { lg: "1 / span 5" } },
  },
});

export const avatarRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: { base: "wrap", sm: "nowrap" },
    gap: "5",
  },
});

export const avatarText = cva({
  base: { display: "flex", flexDirection: "column", gap: "1", flex: 1, minWidth: 0 },
});

export const avatarTitle = cva({
  base: { textStyle: "label.md", color: "text.primary", margin: 0 },
});

export const avatarHelp = cva({
  base: { textStyle: "body.sm", color: "text.muted", margin: 0 },
});

export const avatarActions = cva({
  base: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2", paddingTop: "2" },
});

export const linkRow = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "3" },
});

/** Under the sign-in email. */
export const changeEmail = cva({ base: { marginTop: "2" } });
