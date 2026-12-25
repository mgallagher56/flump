import { cva, sva } from "../../../styled-system/css";

export const colourPicker = cva({
  base: { display: "grid", gap: "4", justifyItems: "start", width: "100%" },
});

/** The wheel beside its sliders, or above them where they would be cramped. */
export const colourPickerControls = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4", width: "100%" },
});

/**
 * The round field of colours. A finger on it moves the mark, never the page. A contrast theme leaves
 * it and the samples alone, because the colours are what they show.
 */
export const colourWheel = cva({
  base: {
    position: "relative",
    flexShrink: 0,
    width: "176px",
    height: "176px",
    borderRadius: "full",
    cursor: "pointer",
    touchAction: "none",
    forcedColorAdjust: "none",
  },
});

/** Where the colour sits on the wheel. Two rings, so it shows on every colour. */
export const colourWheelMark = cva({
  base: {
    position: "absolute",
    width: "28px",
    height: "28px",
    borderRadius: "full",
    borderWidth: "2px",
    borderStyle: "solid",
    borderColor: "surface.card",
    outline: "2px solid",
    outlineColor: "text.primary",
    transform: "translate(-50%, -50%)",
    pointerEvents: "none",
  },
});

export const colourPickerSliders = cva({
  base: { display: "grid", gap: "3", flex: "1", minWidth: "200px" },
});

export const colourPickerSamples = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "3", margin: 0, width: "100%" },
});

/** A small page in the colour. Its tokens are set on it, so it never waits for a stylesheet. */
export const colourPickerSample = sva({
  slots: ["root", "card", "button"],
  base: {
    root: {
      display: "grid",
      gap: "2",
      justifyItems: "start",
      flex: "1 1 8rem",
      maxWidth: "160px",
      forcedColorAdjust: "none",
      p: "3",
      borderRadius: "card",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.strong",
      backgroundColor: "surface.canvas",
    },
    card: {
      width: "100%",
      p: "3",
      borderRadius: "card",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.hero",
      backgroundColor: "surface.hero",
      color: "text.onHero",
      textStyle: "label.md",
    },
    button: {
      px: "3",
      py: "1",
      borderRadius: "full",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "primary",
      color: "primary",
      textStyle: "label.md",
    },
  },
});
