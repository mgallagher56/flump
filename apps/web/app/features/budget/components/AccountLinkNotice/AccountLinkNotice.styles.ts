import { sva } from "@repo/ui/styled-system/css";

/**
 * An inset paper suggestion slip under a category row: indented to read as part of the row above,
 * holding Link (outlined) beside the quieter "Keep my own figure" action.
 */
export const accountLinkNotice = sva({
  slots: ["root", "copy", "entry", "text", "amount", "actions", "keepButton"],
  base: {
    root: {
      display: "grid",
      gridTemplateColumns: { base: "1fr", md: "minmax(0, 1fr) auto" },
      alignItems: "center",
      gap: { base: "3", md: "4" },
      mt: "1",
      mb: "4",
      ml: { base: "0", md: "10" },
      mr: { base: "0", md: "2" },
      p: "4",
      bg: "surface.subtle",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.subtle",
      borderRadius: "lg",
      textStyle: "body.sm",
      color: "text.secondary",
    },
    copy: { display: "flex", flexDirection: "column", gap: "1", minWidth: 0 },
    entry: { margin: "0", fontWeight: "semibold", color: "text.primary" },
    text: { margin: "0" },
    amount: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
    actions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "3" },
    keepButton: {
      color: "primary",
      _hover: { color: "primary.emphasis", bg: "surface.card" },
    },
  },
});
