import { cva } from "@repo/ui/styled-system/css";

export const introStamps = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, auto)",
    gap: "4",
    justifyContent: "center",
    paddingBlock: "8",
    "& [data-size]": { transform: "scale(2)", margin: "5" },
  },
});
