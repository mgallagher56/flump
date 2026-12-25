import { cva } from "@repo/ui/styled-system/css";

export const railTooltip = cva({
  base: { _motionSafe: { animationName: "none", _closed: { animationName: "none" } } },
});
