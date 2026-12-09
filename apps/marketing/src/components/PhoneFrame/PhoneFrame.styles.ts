import { css } from "@repo/ui/styled-system/css";

/** The phone's body: about a phone's shape at 300px wide, a thick rounded edge, no make's details. */
export const frame = css({
  position: "relative",
  width: "min(100%, 300px)",
  minHeight: "500px",
  p: "2",
  pt: "8",
  borderRadius: "40px",
  borderWidth: "8px",
  borderStyle: "solid",
  borderColor: "border.strong",
  backgroundColor: "surface.card",
  boxShadow: "card",
  display: "flex",
  flexDirection: "column",
});

export const speaker = css({
  position: "absolute",
  top: "3",
  left: "50%",
  transform: "translateX(-50%)",
  width: "64px",
  height: "6px",
  borderRadius: "full",
  backgroundColor: "border.strong",
});

/** The screen: the sample sits at the top, as an app's Home does. */
export const screen = css({
  flex: "1",
  display: "flex",
  flexDirection: "column",
  gap: "3",
  borderRadius: "24px",
  overflow: "hidden",
});
