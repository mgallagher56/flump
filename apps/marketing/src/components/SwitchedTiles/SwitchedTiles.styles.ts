import { css, cva } from "@repo/ui/styled-system/css";

/** The row, by how many tiles are open: it is always full, so no tile sits alone beside a gap. */
export const tiles = cva({
  base: {
    listStyle: "none",
    margin: 0,
    mt: "6",
    padding: 0,
    display: "grid",
    gap: "clamp(20px, 1.6vw, 32px)",
    gridTemplateColumns: "minmax(0, 1fr)",
  },
  variants: {
    count: {
      1: {},
      2: { md: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } },
      3: { lg: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" } },
    },
  },
});

/** A tile alone takes the whole row: its picture beside its words from `md`. */
export const tile = cva({
  base: {
    height: "full",
    p: "6",
    display: "grid",
    gap: "4",
    alignContent: "start",
    color: "text.primary",
  },
  variants: {
    wide: {
      true: {
        md: {
          gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 1fr)",
          alignItems: "center",
          columnGap: "clamp(24px, 4vw, 64px)",
          p: "8",
        },
      },
      false: {},
    },
  },
});

export const tag = css({ display: "flex", justifyContent: "flex-end", mb: "2" });

/** One height for every picture, so the names under a row of tiles start on one line. */
export const tilePicture = css({ minHeight: "13.5rem", display: "grid", alignContent: "center" });

export const words = css({ display: "grid", gap: "2.5", alignContent: "start" });

/** A picture's figure, and the line over it that says what it is. */
export const figureLabel = css({ textStyle: "body.sm", color: "text.secondary", margin: 0 });

export const figure = css({
  textStyle: "heading.lg",
  fontVariantNumeric: "tabular-nums",
  margin: 0,
  mt: "1",
  mb: "2.5",
});
