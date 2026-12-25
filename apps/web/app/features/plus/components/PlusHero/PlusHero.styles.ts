import { cva, sva } from "@repo/ui/styled-system/css";

/** The page's two main blocks, the opening and the order form, in the colours of Home's main card. */
export const mintPanel = cva({
  base: {
    position: "relative",
    overflow: "hidden",
    isolation: "isolate",
    p: { base: "4", md: "8" },
    borderRadius: "tray",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.hero",
    backgroundColor: "surface.hero",
    backgroundImage: "token(gradients.hero)",
    color: "text.onHero",
    fontVariantNumeric: "tabular-nums",
  },
});

/** The orbs behind a mint panel. A phone has the small corner one alone, clear of the words. */
export const mintOrb = cva({
  base: { position: "absolute", zIndex: "-1", top: "0", mt: "-4" },
  variants: {
    at: {
      phone: { right: "-4", display: { base: "block", md: "none" } },
      corner: { right: "-4", display: { base: "none", md: "block" } },
      middle: { left: "50%", display: { base: "none", lg: "block" } },
    },
  },
});

export const plusHero = sva({
  slots: ["top", "words", "title", "lead", "prices", "price", "note", "pictures", "plans"],
  base: {
    top: {
      display: "grid",
      gap: "8",
      alignItems: "center",
      gridTemplateColumns: { lg: "repeat(2, minmax(0, 1fr))" },
    },
    words: {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "4",
      minWidth: 0,
      "--colors-border-focus-ring": "token(colors.text.onHero)",
    },
    title: { textStyle: "display", color: "inherit", margin: 0 },
    lead: { textStyle: "body.lg", margin: 0 },
    prices: { textStyle: "body.lg", margin: 0 },
    price: { textStyle: "numeric.lg", color: "inherit" },
    note: { textStyle: "body.sm", margin: 0 },
    pictures: { display: "flex", flexDirection: "column", minWidth: 0, gap: "4" },
    plans: { width: { md: "55%" } },
  },
});
