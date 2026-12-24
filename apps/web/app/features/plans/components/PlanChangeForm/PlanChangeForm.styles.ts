import { cva } from "@repo/ui/styled-system/css";

export const changeForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const lineChoices = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    border: "none",
    margin: 0,
    padding: 0,
    minWidth: 0,
  },
});

export const choicesLegend = cva({
  base: { textStyle: "label.md", color: "text.primary", padding: 0, marginBottom: "2" },
});

export const totalLine = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    margin: 0,
    textStyle: "label.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const totalHint = cva({ base: { textStyle: "body.sm", color: "text.secondary" } });
