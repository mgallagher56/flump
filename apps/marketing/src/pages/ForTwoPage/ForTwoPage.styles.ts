import { css } from "@repo/ui/styled-system/css";

const gap = "clamp(18px, 2vw, 28px)";

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

/** The shared costs, wider than the breathing room beside them. */
export const wideLeft = css({
  display: "grid",
  gap,
  "@media (min-width: 60rem)": { gridTemplateColumns: "minmax(0, 1.45fr) minmax(0, 1fr)" },
});

export const pair = css({
  display: "grid",
  gap,
  "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
});

export const beside = css({ display: "grid", gap: "4", alignContent: "center" });

export const total = css({ textStyle: "heading.lg", fontVariantNumeric: "tabular-nums" });

export const text = css({ textStyle: "body.md", color: "text.secondary", margin: 0 });
