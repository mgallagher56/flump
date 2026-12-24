import { cva } from "@repo/ui/styled-system/css";

export const approveBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const signedInLine = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const waitingApp = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
    padding: "4",
    borderRadius: "panel",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "primary",
    backgroundColor: "surface.tint.teal",
  },
});

export const waitingLine = cva({
  base: { flex: "1 1 200px", margin: 0, textStyle: "body.md", color: "text.primary" },
});
