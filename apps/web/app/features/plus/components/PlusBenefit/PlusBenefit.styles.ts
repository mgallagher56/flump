import { sva } from "@repo/ui/styled-system/css";

export const plusBenefit = sva({
  slots: ["root", "top", "words", "text", "buy", "price"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "6",
      minWidth: 0,
      fontVariantNumeric: "tabular-nums",
    },
    top: { display: "grid", gap: "6", alignItems: "center" },
    words: {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "3",
      minWidth: 0,
    },
    text: { textStyle: "body.lg", color: "text.secondary", margin: 0 },
    // On a phone the bar that stays in view holds the button.
    buy: { display: { base: "none", md: "flex" }, alignItems: "center", gap: "4", mt: "2" },
    price: { textStyle: "body.sm", color: "text.secondary" },
  },
  variants: {
    tinted: {
      true: {
        root: {
          p: { base: "4", md: "8" },
          borderRadius: "tray",
          backgroundColor: "surface.tint.teal",
        },
        text: { color: "text.primary" },
        price: { color: "text.primary" },
      },
      false: {},
    },
    /** The words beside a picture from lg, on either side of it. On a phone they come first. */
    beside: {
      start: { top: { gridTemplateColumns: { lg: "repeat(2, minmax(0, 1fr))" }, gap: "8" } },
      end: {
        top: { gridTemplateColumns: { lg: "repeat(2, minmax(0, 1fr))" }, gap: "8" },
        words: { order: { lg: "1" } },
      },
    },
  },
  defaultVariants: { tinted: false },
});
