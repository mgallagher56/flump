import { cva } from "@repo/ui/styled-system/css";

export const sendFeedbackForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

/** A multi-line field drawn like the shared TextInput (no textarea primitive exists yet). */
export const sendFeedbackMessage = cva({
  base: {
    display: "block",
    width: "100%",
    minHeight: "32",
    resize: "vertical",
    px: "density.controlPadX",
    py: "density.controlPadY",
    backgroundColor: "surface.subtle",
    borderWidth: "1.5px",
    borderStyle: "solid",
    borderColor: "border.input",
    borderRadius: "lg",
    color: "text.primary",
    textStyle: "body.md",
    _motionSafe: {
      transitionProperty: "border-color, background-color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
    _hover: { borderColor: "border.strong" },
    _placeholder: { color: "text.muted" },
    _focusVisible: {
      backgroundColor: "surface.card",
      borderColor: "border.focusRing",
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "border.focusRing",
      outlineOffset: "1px",
    },
    _disabled: { backgroundColor: "surface.sunken", color: "text.muted", cursor: "not-allowed" },
  },
});

/** What is sent besides the message: small print under the field. */
export const sendFeedbackSmallPrint = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: "0" },
});

export const sendFeedbackSent = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const sendFeedbackSentText = cva({
  base: { textStyle: "body.md", color: "text.primary", margin: "0" },
});
