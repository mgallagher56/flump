import { cva } from "@repo/ui/styled-system/css";

export const compareCard = cva({ base: { overflow: "hidden" } });

/** The Plus column. */
export const plusColumn = cva({
  base: { backgroundColor: "surface.tint.teal", color: "text.primary", fontWeight: "semibold" },
});

/** A row's name wraps, so all three columns fit a phone. */
export const compareName = cva({
  base: {
    px: "var(--table-cell-px)",
    py: "var(--table-cell-py)",
    fontWeight: "medium",
    textAlign: "start",
  },
});

export const compareGroup = cva({
  base: {
    px: "var(--table-cell-px)",
    pt: "5",
    pb: "2",
    fontWeight: "semibold",
    textAlign: "start",
  },
});

export const comparePrice = cva({ base: { display: "block", textStyle: "body.sm" } });

export const compareBuy = cva({
  base: { display: "flex", justifyContent: "center" },
});

export const compareTick = cva({ base: { color: "primary" } });
