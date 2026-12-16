import { cva } from "@repo/ui/styled-system/css";

export const addReviewForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

export const addReviewFields = cva({
  base: {
    display: "grid",
    gap: "3",
    gridTemplateColumns: { base: "1fr", md: "repeat(2, minmax(0, 1fr))" },
  },
});

export const addReviewActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
});
