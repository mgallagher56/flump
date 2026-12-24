import { cva, sva } from "@repo/ui/styled-system/css";

export const messageCard = sva({
  slots: ["root", "file", "message", "part"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "3",
      padding: "4",
      minWidth: 0,
      borderRadius: "panel",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "material.paper.edge",
      backgroundColor: "material.paper.fill",
      boxShadow: "paper",
    },
    file: {
      display: "flex",
      alignItems: "center",
      gap: "2.5",
      padding: "3",
      borderRadius: "lg",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border",
    },
    message: {
      display: "flex",
      flexDirection: "column",
      gap: "2.5",
      textStyle: "body.md",
      color: "text.primary",
    },
    part: { margin: 0 },
  },
});

export const messagePanel = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    padding: "5",
    minWidth: 0,
    borderRadius: "tray",
    backgroundColor: "surface.tint.sage",
    backgroundImage: "var(--grain-standard, none)",
    _highContrast: { backgroundImage: "none", borderWidth: "1px", borderStyle: "solid" },
  },
  variants: { isPreview: { true: { display: { base: "none", lg: "flex" } }, false: {} } },
  defaultVariants: { isPreview: false },
});

export const panelTitle = cva({
  base: { margin: 0, textStyle: "heading.md", color: "text.primary" },
});
