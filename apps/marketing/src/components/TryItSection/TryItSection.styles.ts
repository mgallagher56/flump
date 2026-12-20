import { cva } from "@repo/ui/styled-system/css";

/** The toggle between the two debt and borrowing calculators, with the shown one below it. */
export const switcher = cva({
  base: { display: "flex", flexDirection: "column", gap: { base: "2", md: "4" } },
});

export const tool = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

/** "If you have a mortgage": the mortgage part opens with it, so the page reads the same for renters. */
export const toolLead = cva({
  base: { textStyle: "label.md", color: "text.secondary", margin: 0 },
});

export const toolTitle = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: 0 },
});

export const toolLine = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: 0 },
});

/** The two debt ways, one bullet each, with the same weight. */
export const methodList = cva({
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    margin: 0,
    paddingInlineStart: "5",
    listStyleType: "disc",
    display: "flex",
    flexDirection: "column",
    gap: "1",
  },
});

export const methodItem = cva({
  base: { margin: 0 },
});
