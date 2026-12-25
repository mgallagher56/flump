import { cva } from "@repo/ui/styled-system/css";

export const pickGrid = cva({
  base: {
    listStyle: "none",
    padding: 0,
    margin: 0,
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 17rem), 1fr))",
    gap: "6",
  },
});

export const pickCard = cva({
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    height: "100%",
  },
});

export const pickName = cva({ base: { display: "flex", alignItems: "center", gap: "3" } });

export const pickHeading = cva({ base: { flex: "1" } });

export const pickAbout = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

/** The name is the button, and its press area is the whole card. */
export const pickButton = cva({
  base: {
    padding: "0",
    borderWidth: "0",
    backgroundColor: "transparent",
    color: "inherit",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    outline: "none",
    "&::after": {
      content: '""',
      position: "absolute",
      inset: "0",
      zIndex: "0",
      borderRadius: "xl",
    },
    // The ring goes round the card, the size of what is pressed.
    _focusVisible: {
      "&::after": {
        outlineWidth: "2px",
        outlineStyle: "solid",
        outlineColor: "border.focusRing",
        outlineOffset: "-4px",
      },
    },
  },
});

export const pickSee = cva({ base: { fontWeight: "medium" } });
