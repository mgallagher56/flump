import { cva } from "@repo/ui/styled-system/css";

export const payCard = cva({ base: { display: "flex", flexDirection: "column", gap: "4" } });

export const payWords = cva({
  base: { display: "flex", flexDirection: "column", gap: "1", fontVariantNumeric: "tabular-nums" },
});

export const payTitle = cva({
  base: {
    margin: "0",
    textStyle: "heading.sm",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const payNote = cva({
  base: {
    margin: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const payRows = cva({ base: { listStyle: "none", margin: "0", padding: "0" } });

export const payRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "3",
    paddingBlock: "2",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    fontVariantNumeric: "tabular-nums",
    _last: { borderBottomWidth: "0" },
  },
});

export const payRowMonth = cva({ base: { flex: "1 1 auto", color: "text.primary" } });

export const payRowAmount = cva({
  base: { fontWeight: "semibold", color: "text.primary", textAlign: "end" },
});
