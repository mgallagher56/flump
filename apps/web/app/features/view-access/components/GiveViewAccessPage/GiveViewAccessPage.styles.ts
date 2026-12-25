import { cva } from "@repo/ui/styled-system/css";

/** One column at a reading width: the form, the check and the link. */
export const page = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8",
    width: "100%",
    maxWidth: "42rem",
    minWidth: 0,
  },
});

export const actions = cva({ base: { display: "flex", flexWrap: "wrap", gap: "3" } });

export const points = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    margin: 0,
    paddingInlineStart: "5",
    listStyle: "disc",
    textStyle: "body.md",
    color: "text.secondary",
  },
});

export const checkBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "3", minWidth: 0 },
});

export const checkAddress = cva({
  base: { textStyle: "label.md", color: "text.primary", overflowWrap: "anywhere" },
});
