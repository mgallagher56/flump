import type { IconComponent } from "@flump/icons/web";
import type { FC, SVGAttributes } from "react";
import { ICON_STROKE_WIDTH, iconRecipe, iconSizePx } from "./Icon.styles";

export type IconSize = keyof typeof iconSizePx;

export type IconProps = Omit<
  SVGAttributes<SVGSVGElement>,
  "children" | "aria-hidden" | "aria-label" | "role"
> & {
  /**
   * A stamp glyph, e.g. `import { TrendingUp } from "@flump/icons/web"`, or a direction glyph from
   * lucide-react (chevrons, arrows, close, tick, external link, minus). A stamp glyph shows its
   * solid form, and its line form in a filled primary button and in forced colours (app-look.css).
   */
  icon: IconComponent;
  /** `sm` 16px, `md` 20px (default), `lg` 24px. */
  size?: IconSize;
  /**
   * Stroke width, defaults to the design token (1.75): a direction glyph's lines and a stamp glyph's
   * line form (its solid form keeps its own weights). In the web app the small stamp draws a
   * direction glyph at 2.2 (STAMP_STROKE_WIDTH, through CSS) unless a width is given here.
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
  icon: Glyph,
  size = "md",
  strokeWidth,
  stamp = "none",
  label,
  className,
  ...rest
}) => {
  // Direction glyphs stay plain: app-look.css skips them by their lucide class (spec 3.5).
  const stamped = stamp === "small";
  const classes = [iconRecipe({ size }), className].filter(Boolean).join(" ");
  const a11y = label
    ? ({ role: "img", "aria-label": label } as const)
    : ({ "aria-hidden": true, focusable: false } as const);
  return (
    <Glyph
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
