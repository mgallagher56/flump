import { cva } from "@repo/ui/styled-system/css";

/** The sheet body: the rule, any save error, then the list. */
export const panelBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

export const panelDescription = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const panelList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
});

/** A row: the label (checkbox, icon, words) then, when the order can change, the move buttons. */
export const panelItem = cva({
  base: { display: "flex", alignItems: "center", gap: "4px", minWidth: 0 },
});

/** The whole row is the checkbox's label, so the row is the hover and touch target. */
export const panelRow = cva({
  base: {
    flex: "1 1 auto",
    minWidth: 0,
    pr: "12px",
    py: "4px",
    borderRadius: "md",
    _hover: { backgroundColor: "surface.subtle" },
  },
});

/** The section's icon beside its name, status and description, inside the checkbox label. */
export const panelRowContent = cva({
  base: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 },
});

export const panelRowText = cva({
  base: { display: "flex", flexDirection: "column", minWidth: 0 },
});

/** The section's name with its showing status beside it, wrapping under it when narrow. */
export const panelRowTitle = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: "8px" },
});

/** Move up and move down, side by side, 44px touch targets on a coarse pointer. */
export const panelMoveGroup = cva({
  base: { display: "flex", flexShrink: 0, gap: "2px" },
});

/** A move or reset button that has nothing to do: still focusable, visibly inert. */
export const panelInert = cva({
  base: {
    "&[aria-disabled=true]": {
      opacity: 0.4,
      cursor: "not-allowed",
      _hover: { backgroundColor: "transparent" },
    },
  },
});

/** The reset button, at the end of the list. */
export const panelOrderFooter = cva({
  base: { display: "flex", justifyContent: "flex-end" },
});

export const panelRowLabel = cva({
  base: { textStyle: "label.md", color: "text.primary" },
});

export const panelRowHint = cva({
  base: { textStyle: "body.sm", color: "text.muted" },
});

/** Whether a ticked section shows now; quiet text beside the section's name. */
export const panelRowStatus = cva({
  base: {
    flexShrink: 0,
    textStyle: "label.sm",
    whiteSpace: "nowrap",
  },
  variants: {
    shown: {
      true: { color: "text.primary" },
      false: { color: "text.muted" },
    },
  },
});
