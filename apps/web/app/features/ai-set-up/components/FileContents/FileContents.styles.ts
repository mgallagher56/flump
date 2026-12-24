import { sva } from "@repo/ui/styled-system/css";

export const dataTiles = sva({
  slots: ["root", "legend", "grid", "tile", "box"],
  base: {
    root: { margin: 0, padding: 0, minWidth: 0, borderWidth: "0" },
    legend: { padding: 0, marginBottom: "2", textStyle: "label.md", color: "text.primary" },
    grid: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))",
      gap: "3",
    },
    tile: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      padding: "3",
      minWidth: 0,
      borderRadius: "panel",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border",
      backgroundColor: "surface.card",
      backgroundImage: "var(--grain-standard, none)",
      "&:has(input:checked)": { borderColor: "primary", backgroundColor: "primary.subtle" },
      _highContrast: { backgroundImage: "none" },
    },
    box: { flex: "1" },
  },
});
