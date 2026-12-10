import { cva } from "@repo/ui/styled-system/css";

/**
 * One quiet row: icon, one line, one button, in the check-in row's shape (`CheckInRow.styles`)
 * but without its pointer light or focus glow, which stay on the check-in row and the section
 * cards (G14). Wraps the button under the line at 320px.
 */
export const row = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "3",
    paddingX: "4",
    paddingY: "2.5",
    minWidth: 0,
    backgroundColor: "surface.card",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    _highContrast: { "&[data-card]": { backgroundImage: "none", boxShadow: "none" } },
    "@media print": { "&[data-card]": { backgroundImage: "none", boxShadow: "none" } },
  },
});

export const rowIcon = cva({
  base: { display: "inline-flex", color: "text.secondary", flexShrink: 0 },
});

export const rowText = cva({
  base: { flex: "1 1 200px", minWidth: 0, margin: 0, textStyle: "body.sm", color: "text.primary" },
});
