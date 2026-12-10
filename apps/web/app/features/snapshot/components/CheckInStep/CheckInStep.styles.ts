import { cva } from "@repo/ui/styled-system/css";

export const stepRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "12px", minWidth: 0 },
});

export const stepHead = cva({
  base: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
});

export const stepName = cva({
  base: {
    margin: 0,
    // Focus moves here by script for screen readers; a heading is not a control, so no ring.
    _focus: { outline: "none" },
    _focusVisible: { outline: "none" },
    textStyle: "label.md",
    color: "text.primary",
    overflowWrap: "anywhere",
  },
  variants: {
    layout: {
      card: { textStyle: "heading.sm" },
      row: {},
    },
  },
});

export const stepMeta = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const doneRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "8px",
    minWidth: 0,
  },
});

export const doneStatus = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/** The calculated figure and its lines: flat on the step's own surface, no box inside the card. */
export const calculatedBlock = cva({
  base: { display: "flex", flexDirection: "column", gap: "4px" },
});

export const calculatedFigure = cva({
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    margin: 0,
  },
});

export const calculatedValue = cva({
  base: { textStyle: "numeric.md", color: "text.primary", fontVariantNumeric: "tabular-nums" },
});

export const quietLine = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const fieldLabel = cva({
  base: { display: "block", marginBottom: "4px", textStyle: "label.sm", color: "text.primary" },
});

/**
 * The step's buttons at their own width on both layouts, so each looks the same on a phone. 12px
 * apart, so two that wrap onto two lines are not cramped.
 */
export const actions = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "12px",
  },
  variants: {
    layout: {
      card: {},
      row: {},
    },
  },
});

/**
 * The check-in's choices (A10, prototype r4 section 8): teal outline buttons whose hover is a soft
 * mint fill, never black. Every rule sits under `&[data-variant='outline']` so it outranks
 * Button's own outline rules instead of racing them in stylesheet order. The hover fill is
 * primary.subtleHover (the prototype's mix at 74/8 for AA; coordinator sign-off, 3 Dec 2026), whose
 * primary ink the contrast matrix proves over the card and the overlay, and the border moves to
 * primary too, so hover is never shown by fill alone. A disabled Update is dashed and grey and
 * does not change on hover or focus.
 *
 * A hovered enabled button rises 2px as the prototype's does: Button's own lift, a transform (so
 * nothing around it moves) under the device's motion-allowed condition. Flump's Pause motion
 * (`useMotionPreference`, `data-motion` on <html>) stops it here too.
 */
export const checkInButton = cva({
  base: {
    "&[data-variant='outline']": {
      borderRadius: "lg",
      borderWidth: "1px",
    },
    "html[data-motion=reduce] &": { transform: "none" },
  },
  variants: {
    emphasis: {
      update: {},
      secondary: {
        "&[data-variant='outline']": {
          bg: "surface.card",
          borderColor: "primary.border",
          color: "primary",
          _enabled: {
            _hover: {
              bg: "primary.subtleHover",
              borderColor: "primary",
              color: "primary",
            },
          },
        },
      },
    },
    isDisabled: {
      true: {
        // Native :disabled only, and a disabled button never takes focus, so the key names no
        // focus state and resets no outline (nothing draws one on an unfocused button); unquoted,
        // the long class name it becomes stays within the app's CSS limit.
        "&[data-variant=outline]:disabled, &[data-variant=outline]:disabled:hover, &[data-variant=outline]:disabled:active":
          {
            bg: "transparent",
            borderStyle: "dashed",
            borderColor: "border.strong",
            color: "text.secondary",
            opacity: "1",
            transform: "none",
            boxShadow: "none",
          },
        _highContrast: { borderColor: "GrayText", color: "GrayText" },
      },
      false: {
        _highContrast: { borderColor: "ButtonText", color: "ButtonText" },
      },
    },
  },
  compoundVariants: [
    {
      emphasis: "update",
      isDisabled: false,
      css: {
        "&[data-variant='outline']": {
          bg: "primary.subtle",
          borderColor: "primary.border",
          color: "primary",
          fontWeight: "bold",
          _enabled: {
            _hover: {
              bg: "primary.subtleHover",
              borderColor: "primary",
            },
          },
        },
      },
    },
  ],
});

/**
 * The amount field and its buttons. 12px apart on both layouts: in a narrow column the row layout
 * wraps the buttons under the field, where 8px read as cramped between two bordered controls.
 */
export const controls = cva({
  base: { display: "flex", gap: "12px", minWidth: 0 },
  variants: {
    layout: {
      card: { flexDirection: "column" },
      row: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" },
    },
  },
});

export const fieldWrap = cva({
  base: { minWidth: 0 },
  variants: {
    layout: {
      card: {},
      row: { flex: "1 1 9rem", minWidth: "9rem" },
    },
  },
});
