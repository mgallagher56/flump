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

/** Sits Motion 24px above the two-column profile grid, matching the prototype rhythm. */
export const profileStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "6", minWidth: 0 },
});
