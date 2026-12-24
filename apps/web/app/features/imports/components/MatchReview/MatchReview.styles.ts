import { cva } from "@repo/ui/styled-system/css";

export const root = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const band = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: "24px",
    rowGap: "8px",
    margin: 0,
    padding: "16px 20px",
    borderRadius: "card",
    backgroundColor: "surface.hero",
    color: "text.onHero",
    boxShadow: "card",
  },
});

export const figure = cva({
  base: { display: "flex", flexDirection: "column", textStyle: "body.sm" },
});

export const amount = cva({
  base: { margin: 0, textStyle: "heading.lg", color: "text.heroFigure" },
});

export const group = cva({
  base: { display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 },
});

export const heading = cva({
  base: { margin: 0, textStyle: "heading.md", color: "text.primary" },
});

export const cell = cva({ base: { verticalAlign: "top", whiteSpace: "normal" } });

export const side = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
    textAlign: { base: "end", md: "start" },
  },
  variants: {
    kept: {
      true: { color: "text.primary", fontWeight: "medium" },
      false: { color: "text.secondary", fontWeight: "normal" },
    },
  },
});

export const record = cva({ base: { display: "flex", flexDirection: "column" } });
