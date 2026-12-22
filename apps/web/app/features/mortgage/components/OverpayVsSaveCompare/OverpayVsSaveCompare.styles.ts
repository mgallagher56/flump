import { css, cva } from "@repo/ui/styled-system/css";

const numeric = { fontVariantNumeric: "tabular-nums" } as const;

/** Controls and results sit on the scenario zone surface: no cards (E16 PR 6). */
export const controlPanel = cva({
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});

export const resultsBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0, ...numeric },
});

/** One quiet line: the rate after the chosen tax, and when the mortgage ends the comparison. */
export const quietLine = css({
  textStyle: "body.sm",
  color: "text.secondary",
  m: 0,
  ...numeric,
});

/** Both totals at one size, side by side where both fit, else one under the other. */
export const totals = css({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))",
  gap: "4",
});

export const chartWrapper = css({
  height: "260px",
  width: "100%",
  minWidth: 0,
  mt: "8px",
  "& .recharts-cartesian-axis-tick-value": {
    fill: "text.muted",
  },
});

export const dataTable = css({
  width: "100%",
  borderCollapse: "collapse",
  fontSize: "xs",
  color: "text.primary",
  "& caption": { textAlign: "left", color: "text.muted", pb: "8px" },
  "& th, & td": { textAlign: "left", p: "6px 8px" },
});

export const dataCell = css({ ...numeric });
