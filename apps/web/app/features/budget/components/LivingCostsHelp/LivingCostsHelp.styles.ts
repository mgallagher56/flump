import { cva } from "@repo/ui/styled-system/css";

export const livingCostsRoot = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "2" },
});

export const livingCostsText = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const livingCostsList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
});

export const livingCostsLink = cva({
  base: {
    textStyle: "body.sm",
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
    minHeight: "6",
    "@media (pointer: coarse)": { minHeight: "touch" },
    color: "primary",
    textDecoration: "underline",
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});

export const livingCostsSrOnly = cva({ base: { srOnly: true } });
