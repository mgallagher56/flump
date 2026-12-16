import { cva } from "@repo/ui/styled-system/css";

export const checklistRoot = cva({
  base: { listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column" },
});

export const checklistStep = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    paddingY: "3",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: "0" },
  },
});

export const checklistStepTitle = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "2",
    textStyle: "label.md",
    color: "text.primary",
  },
});

export const checklistReviews = cva({
  base: {
    listStyle: "none",
    margin: "0",
    padding: "0",
    display: "flex",
    flexDirection: "column",
    gap: "2",
  },
});

export const checklistReview = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "2",
  },
});

export const checklistReviewMain = cva({
  base: { display: "flex", flexDirection: "column", gap: "1", minWidth: "0" },
});

/** Who checked it and when: the date in tabular figures. */
export const checklistReviewMeta = cva({
  base: { textStyle: "body.sm", color: "text.primary", fontVariantNumeric: "tabular-nums" },
});

/** A link or note as typed: long ones wrap rather than widen the row. */
export const checklistReviewDetail = cva({
  base: { textStyle: "body.sm", color: "text.secondary", overflowWrap: "anywhere", margin: "0" },
});

export const checklistLink = cva({
  base: { color: "primary", textDecoration: "underline", overflowWrap: "anywhere" },
});
