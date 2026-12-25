import { cva } from "@repo/ui/styled-system/css";

export const preview = cva({
  base: { display: "flex", flexDirection: "column", gap: "6", minWidth: 0 },
});

/** Focus lands here from script only, so it draws no ring. */
export const focused = cva({
  base: { _focus: { outline: "none" }, _focusVisible: { outline: "none" } },
});

export const previewActions = cva({ base: { display: "flex", flexWrap: "wrap", gap: "3" } });
