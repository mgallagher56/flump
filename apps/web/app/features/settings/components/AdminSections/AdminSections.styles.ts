import { cva } from "@repo/ui/styled-system/css";

/** Two links in one card, side by side where they fit. */
export const buttonRow = cva({ base: { flexDirection: "row", flexWrap: "wrap" } });
