import { css } from "@repo/ui/styled-system/css";

export const rows = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "3",
});

export const words = css({
  display: "flex",
  justifyContent: "space-between",
  gap: "3",
  mb: "1",
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
  "& strong": { color: "text.primary" },
});

export const hidden = css({ srOnly: true });

export const track = css({ display: "block", width: "full", height: "5" });

export const trackFill = css({ fill: "text.primary", opacity: "0.05" });

export const amountFill = css({ fill: "currentColor" });
