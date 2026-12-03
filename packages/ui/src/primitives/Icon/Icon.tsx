import type { LucideIcon } from "lucide-react";
import type { FC, SVGAttributes } from "react";
import { ICON_STROKE_WIDTH, iconRecipe, iconSizePx } from "./Icon.styles";

export type IconSize = keyof typeof iconSizePx;

export type IconProps = Omit<
  SVGAttributes<SVGSVGElement>,
  "children" | "aria-hidden" | "aria-label" | "role"
> & {
  /** A Lucide icon component, e.g. `import { TrendingUp } from "lucide-react"`. */
  icon: LucideIcon;
  /** `sm` 16px, `md` 20px (default), `lg` 24px. */
  size?: IconSize;
  /**
   * Stroke width, defaults to the design token (1.75). In the web app the small stamp draws it at
   * 2.2 (STAMP_STROKE_WIDTH, through CSS) unless a width is given here.
   */
  strokeWidth?: number;
  /**
   * `small` sets the glyph in the small stamp, a paper disc that grows into the control's padding
   * without changing its size (opt-in per call site: inline icons in outline, secondary and ghost
   * buttons, notices, alerts, info buttons, status icons). Direction glyphs always stay plain.
   */
  stamp?: "none" | "small";
  /**
   * Accessible name. Omit for decorative icons (rendered `aria-hidden`). Provide it when the icon
   * is the only content that conveys meaning (role="img"). Icon-only buttons should put the label
   * on the button instead and leave the icon decorative.
   */
  label?: string;
};

export const Icon: FC<IconProps> = ({
  icon: LucideComponent,
  size = "md",
  strokeWidth,
  stamp = "none",
  label,
  className,
  ...rest
}) => {
  // Direction glyphs stay plain: app-look.css skips them by their Lucide class (spec 3.5).
  const stamped = stamp === "small";
  const classes = [iconRecipe({ size }), className].filter(Boolean).join(" ");
  const a11y = label
    ? ({ role: "img", "aria-label": label } as const)
    : ({ "aria-hidden": true, focusable: false } as const);
  return (
    <LucideComponent
      {...rest}
      {...a11y}
      className={classes}
      data-stamp={stamped ? "small" : undefined}
      data-stamp-stroke={stamped && strokeWidth === undefined ? "" : undefined}
      size={iconSizePx[size]}
      strokeWidth={strokeWidth ?? ICON_STROKE_WIDTH}
    />
  );
};

export default Icon;
