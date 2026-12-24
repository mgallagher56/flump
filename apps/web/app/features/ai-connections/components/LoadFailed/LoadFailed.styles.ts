import { css } from "@repo/ui/styled-system/css";

export const loadFailed = () =>
  css({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "3",
  });

export const messageText = () =>
  css({ textStyle: "body.sm", margin: 0, color: "text.muted", fontVariantNumeric: "tabular-nums" });
