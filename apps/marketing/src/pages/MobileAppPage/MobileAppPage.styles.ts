import { css } from "@repo/ui/styled-system/css";

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

/** The facts beside the phone from 60rem; the phone under them on narrower screens. */
export const split = css({
  display: "grid",
  gap: "8",
  alignItems: "center",
  "@media (min-width: 60rem)": {
    gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 0.8fr)",
    gap: "12",
  },
});

export const splitPhone = css({ display: "flex", justifyContent: "center" });

export const factList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "3",
  gridTemplateColumns: "minmax(0, 1fr)",
});

export const factCard = css({
  display: "flex",
  gap: "3",
  alignItems: "flex-start",
  py: "4",
  px: "5",
  color: "text.primary",
  "& p": { margin: 0 },
});

export const factOrb = css({ "--orb-size": "20px", flex: "none", mt: "2px" });

/** The close, centred like the area pages' own, with bubbles in the band around it. */
export const closeCard = css({
  display: "grid",
  justifyItems: "center",
  textAlign: "center",
  gap: "4",
  p: "clamp(24px, 3vw, 48px)",
  color: "text.primary",
});

export const closeOrb = css({ "--orb-size": "72px", mb: "2" });

export const closeTitle = css({
  textStyle: "heading.xl",
  lineHeight: "heading",
  margin: 0,
});

export const closeText = css({
  textStyle: "body.lg",
  lineHeight: "prose",
  color: "text.secondary",
  margin: 0,
});
