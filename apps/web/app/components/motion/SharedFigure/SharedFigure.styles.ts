import { cva } from "@repo/ui/styled-system/css";

/** Only as wide as the figure, so its small and large sizes keep one shape as it grows. */
export const sharedFigure = cva({ base: { display: "inline-block", maxWidth: "100%" } });
