import { cva } from "@repo/ui/styled-system/css";

export const noteBox = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    marginTop: "5",
    padding: "4",
    borderRadius: "lg",
    background: "surface.subtle",
  },
});

export const noteTitle = cva({
  base: { margin: "0", textStyle: "label.md", color: "text.primary" },
});

export const noteText = cva({
  base: { display: "block", margin: "0", textStyle: "body.sm", color: "text.secondary" },
});

export const noteActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "3" },
});

export const noteMonth = cva({ base: { maxWidth: "24rem" } });
