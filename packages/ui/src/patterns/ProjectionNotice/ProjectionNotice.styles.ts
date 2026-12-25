import { cva } from "../../../styled-system/css";

/**
 * E16 P4.2 `note` style: quiet text on whatever surface holds it. No fill, no status colour, a
 * top hairline to separate it from the content it qualifies. Disclaimers never use `status.info`.
 */
export const projectionNotice = cva({
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "2",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    backgroundColor: "transparent",
    color: "text.secondary",
    textStyle: "body.sm",
    paddingTop: "3",
    margin: "0",
  },
});

export const projectionNoticeIcon = cva({
  base: {
    flexShrink: 0,
    display: "inline-flex",
    // Within a pixel of the first line's middle, both with the 24px pill on it and with words alone.
    marginTop: "3px",
    color: "text.muted",
  },
});

export const projectionNoticeText = cva({
  base: { margin: "0", flex: "1", minWidth: "0" },
});

/**
 * "About these estimates": a quiet disclosure toggle inside the sentence, a hairline pill with a
 * chevron that turns when open, so it reads as "show more here" and not as a link elsewhere
 * (owner, 20 December 2026).
 */
export const projectionNoticeToggle = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
    verticalAlign: "middle",
    minHeight: "6",
    // No margin: it would make this line taller than the 24px that the icon is set for.
    marginBlock: "0",
    paddingBlock: "0",
    paddingInlineStart: "2.5",
    paddingInlineEnd: "1.5",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    borderRadius: "full",
    backgroundColor: "transparent",
    color: "text.primary",
    textStyle: "label.sm",
    cursor: "pointer",
    _hover: { backgroundColor: "surface.subtle", borderColor: "border" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});

export const projectionNoticeChevron = cva({
  base: {
    display: "inline-flex",
    color: "text.secondary",
    _motionSafe: { transition: "transform token(durations.base) token(easings.standard)" },
    "[aria-expanded='true'] > &": { transform: "rotate(180deg)" },
  },
});
