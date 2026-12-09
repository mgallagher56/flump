import { css } from "@repo/ui/styled-system/css";

export const root = css({ display: "grid", gap: "3" });

/** The badges, then the waitlist button; wrapping under each other on a phone. */
export const badgeRow = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "3",
});

export const badgeList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "flex",
  flexWrap: "wrap",
  gap: "3",
});

/**
 * A store badge's shape (a rounded, outlined tile with a small line over the store's name), greyed:
 * muted text on the sunken surface with a dashed edge, so it reads as not there yet.
 */
export const badge = css({
  display: "grid",
  minWidth: "9.5rem",
  py: "2",
  px: "4",
  borderRadius: "12px",
  borderWidth: "1px",
  borderStyle: "dashed",
  borderColor: "border.strong",
  backgroundColor: "surface.sunken",
  color: "text.secondary",
  lineHeight: "tight",
});

export const badgeLead = css({ textStyle: "body.sm", fontSize: "xs" });

export const badgeName = css({ textStyle: "body.lg", fontWeight: "semibold", fontSize: "lg" });

export const availability = css({ margin: 0, textStyle: "body.sm", color: "text.secondary" });
