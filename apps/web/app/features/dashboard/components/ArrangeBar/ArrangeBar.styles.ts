import { cva } from "@repo/ui/styled-system/css";

/** Stays under the page's header while the cards below it are moved. */
export const arrangeBar = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "3",
    minWidth: 0,
    position: "sticky",
    top: "calc(var(--app-header-offset, 0px) + 8px)",
    zIndex: "docked",
    p: "3",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "primary",
    backgroundColor: "surface.card",
  },
});

export const arrangeHint = cva({
  base: { flex: "1 1 16rem", margin: 0, textStyle: "body.sm", color: "text.secondary" },
});
