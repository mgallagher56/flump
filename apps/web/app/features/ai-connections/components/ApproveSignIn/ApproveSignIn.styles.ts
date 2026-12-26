import { cva } from "@repo/ui/styled-system/css";

export const card = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    maxWidth: "36rem",
    width: "100%",
    marginInline: "auto",
    overflowWrap: "anywhere",
  },
});

export const logo = cva({ base: { display: "flex", justifyContent: "center" } });

export const top = cva({
  base: { _focus: { outline: "none" }, _focusVisible: { outline: "none" } },
});

export const answer = cva({
  base: {
    maxWidth: "36rem",
    width: "100%",
    marginInline: "auto",
    _focus: { outline: "none" },
    _focusVisible: { outline: "none" },
  },
});

export const warning = cva({ base: { margin: 0, textStyle: "body.sm" } });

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

export const actions = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "3" },
});
