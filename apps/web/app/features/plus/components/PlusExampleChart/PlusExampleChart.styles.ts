import { cva } from "@repo/ui/styled-system/css";

/** As tall as the chart is before it arrives, so nothing below it moves. */
export const chartRoom = cva({
  base: { display: "flex", flexDirection: "column", position: "relative", minHeight: "24.5rem" },
});

/** Clear of the stamp, as a chart's own title is. */
export const chartName = cva({ base: { paddingInlineStart: "52px" } });
