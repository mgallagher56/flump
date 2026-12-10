import { cva } from "@repo/ui/styled-system/css";

export const goalForm = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
  },
});

export const goalFields = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
    gap: "3",
  },
});

export const goalActions = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "2",
  },
});
