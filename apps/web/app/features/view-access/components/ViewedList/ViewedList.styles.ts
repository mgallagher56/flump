import { cva } from "@repo/ui/styled-system/css";

export const people = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
});

export const person = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column", md: "row" },
    alignItems: { base: "flex-start", md: "center" },
    justifyContent: "space-between",
    gap: "4",
  },
});

export const personActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignSelf: "flex-start", gap: "3" },
});
