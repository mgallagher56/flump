import { css } from "@repo/ui/styled-system/css";

export const root = css({ display: "grid", gap: "3" });

/** The badges, then the waitlist button; wrapping under each other on a phone. */
export const badgeRow = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "4",
});

/**
 * The two badges side by side. Their 12px gap is at least a quarter of the badges' height (44 or
 * 48px), the clear space both stores ask for round their badges.
 */
export const badgeList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "flex",
  flexWrap: "wrap",
  gap: "3",
});

export const badge = css({ display: "flex" });

/**
 * Both badges at 48px tall, 44px on a phone so they sit side by side (Apple's onscreen minimum is 40px, Google's 28px), keeping each one's
 * own shape. The artwork carries its own black and grey edge, so it reads on light and dark alike.
 */
export const badgeImage = css({
  display: "block",
  height: { base: "44px", md: "48px" },
  width: "auto",
});

export const availability = css({ margin: 0, textStyle: "body.sm", color: "text.secondary" });

/** The stores' trademark credit: small and quiet, under the line that says when. */
export const trademarks = css({
  margin: 0,
  maxWidth: "36rem",
  textStyle: "body.sm",
  fontSize: "xs",
  lineHeight: "normal",
  color: "text.muted",
});
