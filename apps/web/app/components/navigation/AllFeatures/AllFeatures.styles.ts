import { cva } from "@repo/ui/styled-system/css";

/**
 * The groups, in as many columns as the window gives room for, so on a laptop they all show at
 * once. Centred on a full screen, which is wider than the tiles can use.
 */
export const featureGroupList = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 26rem), 1fr))",
    columnGap: "10",
    rowGap: "7",
    alignItems: "start",
    width: "100%",
    maxWidth: "1056px",
    marginInline: "auto",
  },
});

export const featureGroupHeading = cva({
  base: { margin: "0", marginBottom: "2.5", textStyle: "label.md", color: "text.secondary" },
});

export const featureTiles = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(6.5rem, 1fr))",
    gap: "2",
    margin: "0",
    padding: "0",
    listStyle: "none",
  },
});

/** One page: its stamp over its name, like an app on a phone's home screen. */
export const featureTile = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "2",
    height: "100%",
    minHeight: "24",
    px: "1.5",
    py: "3",
    borderRadius: "lg",
    textAlign: "center",
    textStyle: "body.sm",
    textDecoration: "none",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});
