import { cva } from "@repo/ui/styled-system/css";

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

/**
 * The pay details are the tall card. From lg it takes the right side of the first two rows, so the
 * short cards sit one under the other beside it with no gap (design review, 22 Dec 2026).
 */
export const profileGrid = cva({
  base: { lg: { alignItems: "start", "& > :nth-child(2)": { gridRow: "span 2" } } },
});
