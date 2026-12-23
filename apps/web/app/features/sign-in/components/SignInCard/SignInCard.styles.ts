import { cva } from "@repo/ui/styled-system/css";

/** The whole window: the logo, one card and the legal links, in the middle. */
export const signInScreen = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "6",
    minHeight: "100svh",
    paddingX: "4",
    paddingY: "10",
  },
});

export const signInCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6",
    width: "100%",
    maxWidth: "26rem",
    padding: { base: "6", sm: "8" },
    // The human check takes no room until Cloudflare draws its box, then keeps clear of the button.
    "& iframe": { marginBottom: "4" },
  },
});

export const signInIntro = cva({
  base: { display: "flex", flexDirection: "column", gap: "2", textAlign: "center" },
});

export const signInHeading = cva({
  base: { textStyle: "heading.xl", color: "text.primary", margin: 0 },
});

export const signInText = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: 0, overflowWrap: "anywhere" },
});

export const signInForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

/** Every main control is the width of the card. */
export const signInButton = cva({ base: { width: "100%" } });

export const signInStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

/** The word between two lines. */
export const signInDivider = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "3",
    margin: 0,
    textStyle: "body.sm",
    color: "text.muted",
    "&::before, &::after": {
      content: '""',
      flex: "1",
      height: "1px",
      backgroundColor: "border",
      _highContrast: { backgroundColor: "CanvasText" },
    },
  },
});

/** Six digits, large and spaced so they are easy to check against the email. */
export const signInCode = cva({
  base: {
    "& input": {
      textAlign: "center",
      fontSize: "2xl",
      fontWeight: "600",
      letterSpacing: "0.35em",
      // The space after the last digit would push the code off centre.
      textIndent: "0.35em",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

export const signInQuiet = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "center", gap: "3" },
});

export const signInLegal = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: "5",
    rowGap: "2",
    textStyle: "body.sm",
    "& a": {
      display: "inline-flex",
      alignItems: "center",
      "@media (pointer: coarse)": { minHeight: "touch" },
      color: "text.secondary",
      textDecoration: "underline",
      textUnderlineOffset: "4px",
      _hover: { color: "text.primary" },
      _focusVisible: {
        outline: "2px solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
    },
  },
});
