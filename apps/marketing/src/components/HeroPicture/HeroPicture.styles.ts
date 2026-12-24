import { css, cva } from "@repo/ui/styled-system/css";

/*
 * The new feature pages' hero pictures: drawn once on a 26rem by 19rem box and scaled as a whole to
 * the room beside the copy (or under it on phones), as the close's `CloseStack` is. The band's orbs
 * stay behind them.
 */
export const stage = css({
  position: "relative",
  width: "calc(26rem * var(--picture-scale))",
  height: "calc(19rem * var(--picture-scale))",
  "--picture-scale": "0.66",
  "@media (min-width: 24rem)": { "--picture-scale": "0.82" },
  "@media (min-width: 48rem)": { "--picture-scale": "0.62" },
  "@media (min-width: 64rem)": { "--picture-scale": "1" },
});

export const layer = css({
  position: "absolute",
  left: "0",
  top: "0",
  width: "26rem",
  height: "19rem",
  transformOrigin: "0 0",
  transform: "scale(var(--picture-scale))",
  lineHeight: "1.3",
  color: "text.primary",
  fontVariantNumeric: "tabular-nums",
});

/** A piece's place on the box. */
export const place = cva({
  base: { position: "absolute" },
  variants: {
    at: {
      bill: { left: "0", top: "1.5rem", transform: "rotate(-4deg)" },
      threads: { left: "11.5rem", top: "0", width: "5rem", height: "19rem" },
      shareOne: { left: "15.5rem", top: "1rem" },
      shareTwo: { left: "16rem", top: "7.25rem" },
      shareThree: { left: "15.5rem", top: "13.5rem" },
      invoice: { left: "9.5rem", top: "0.5rem", transform: "rotate(3deg)" },
      paid: { left: "17rem", top: "13.5rem", transform: "rotate(-8deg)" },
      timer: { left: "0", top: "8rem" },
      costsBack: { left: "0", top: "0.5rem", transform: "rotate(-5deg)" },
      costsFront: { left: "14.5rem", top: "0.5rem", transform: "rotate(5deg)" },
      together: { left: "7rem", top: "7rem" },
    },
  },
});

const sheet = {
  backgroundColor: "surface.card",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  boxShadow: "card",
  _dark: { backgroundColor: "surface.overlay" },
  _systemDark: { backgroundColor: "surface.overlay" },
} as const;

/** One person's share: their mark, then the amount. */
export const share = css({
  ...sheet,
  display: "flex",
  alignItems: "center",
  gap: "3",
  borderRadius: "full",
  py: "2",
  pl: "2",
  pr: "5",
  whiteSpace: "nowrap",
});

export const shareAmount = css({ fontSize: "xl", fontWeight: "bold" });

export const thread = css({
  fill: "none",
  stroke: "currentColor",
  strokeWidth: "3",
  strokeLinecap: "round",
});

/** The invoice's paper is the pieces' own (`MoneyPieces.styles`), a little wider. */
export const invoiceSize = css({ width: "16.5rem", minHeight: "16rem", gap: "14px" });

export const paid = css({
  borderWidth: "3px",
  borderStyle: "solid",
  borderColor: "primary",
  borderRadius: "lg",
  color: "primary",
  backgroundColor: "surface.card",
  px: "4",
  py: "1",
  fontSize: "2xl",
  fontWeight: "bold",
  _dark: { backgroundColor: "surface.overlay" },
  _systemDark: { backgroundColor: "surface.overlay" },
});

export const timer = css({
  ...sheet,
  width: "10rem",
  height: "10rem",
  borderRadius: "full",
  display: "grid",
  placeItems: "center",
  textAlign: "center",
});

export const dial = css({ position: "absolute", inset: "0", width: "full", height: "full" });

export const dialTrack = css({ fill: "none", stroke: "border.subtle", strokeWidth: "7" });

export const dialRun = css({
  fill: "none",
  stroke: "primary",
  strokeWidth: "7",
  strokeLinecap: "round",
});

export const clock = css({ fontSize: "2xl", fontWeight: "bold" });

export const small = css({ fontSize: "sm", color: "text.secondary" });

/** One person's costs, before they are shared: each card's words keep clear of the total's ring. */
export const costs = cva({
  base: {
    ...sheet,
    width: "11.5rem",
    minHeight: "11rem",
    borderRadius: "2xl",
    p: "4",
    display: "flex",
    flexDirection: "column",
    gap: "2",
    fontSize: "sm",
    fontWeight: "semibold",
  },
  variants: { at: { costsBack: {}, costsFront: { alignItems: "flex-end" } } },
});

/** The shared total, in front of both. */
export const together = css({
  ...sheet,
  width: "12rem",
  height: "12rem",
  borderRadius: "full",
  display: "grid",
  placeContent: "center",
  justifyItems: "center",
  textAlign: "center",
});

export const ringPart = css({ fill: "none", stroke: "currentColor", strokeWidth: "11" });

export const totalText = css({ fontSize: "2xl", fontWeight: "bold" });
