import { cva } from "@repo/ui/styled-system/css";

export const newGroupForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const peopleFields = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    border: "none",
    margin: 0,
    padding: 0,
  },
});

export const peopleLegend = cva({
  base: { textStyle: "label.md", color: "text.primary", padding: 0 },
});

export const peopleHint = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

/** A name box and its remove button, level with each other. */
export const personRow = cva({
  base: { display: "flex", alignItems: "center", gap: "2", "& > :first-child": { flex: 1 } },
});
