import { cva } from "@repo/ui/styled-system/css";

export const rowList = cva({
  base: { listStyle: "none", margin: 0, padding: 0 },
});

/** Name and type on the left; balance and actions on the right, on one line from 375. */
/** Name on the left (wraps), balance and Edit on the right, never closer than a 16px gap. */
export const row = cva({
  base: {
    display: "flex",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "4",
    paddingX: "4",
    paddingY: "3",
    minWidth: 0,
    "&:not(:last-child)": {
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderColor: "border.subtle",
    },
  },
});

export const rowEnd = cva({
  base: { display: "flex", alignItems: "center", gap: "2", marginLeft: "auto", flexShrink: 0 },
});

export const balance = cva({
  base: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
});

export const accountMeta = cva({
  base: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0, flex: "1 1 auto" },
});

export const accountType = cva({
  base: { textStyle: "label.sm", color: "text.muted" },
});

export const actionsCell = cva({
  base: { display: "flex", justifyContent: "flex-end", gap: "4px" },
});

/** The group's total, under its rows (the children's group). */
export const totalRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "4",
    margin: 0,
    paddingX: "4",
    paddingY: "3",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderColor: "border.subtle",
    "& dd": { margin: 0 },
  },
});

export const totalLabel = cva({
  base: { textStyle: "label.md", color: "text.primary" },
});

/** The "Edit" word shows from sm up; below it the button is the pencil alone. */
export const editLabel = cva({
  base: { display: { base: "none", sm: "inline" } },
});

export const drawerWrap = cva({
  base: { marginTop: "4px" },
});
