import { CircleAlert, Info, TriangleAlert } from "@flump/icons/web";
import { Check } from "lucide-react";
import type { FC, HTMLAttributes, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import type { RecipeVariantProps } from "../../../styled-system/css";
import { Icon } from "../Icon/Icon";
import { statusBadgeIcon, statusBadgeRecipe } from "./StatusBadge.styles";

export type StatusBadgeVariants = RecipeVariantProps<typeof statusBadgeRecipe>;

export interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement>, StatusBadgeVariants {
  children: ReactNode;
  /** A custom icon. It wins over `showIcon`. Keep it decorative: the words carry the meaning. */
  icon?: ReactNode;
  /**
   * Adds the standard icon for the tone (tick, circle alert, triangle alert, info), so status is
   * never conveyed by colour alone. `neutral` and `brand` have no standard icon.
   */
  showIcon?: boolean;
}

const toneIcons = {
  positive: Check,
  warning: CircleAlert,
  danger: TriangleAlert,
  info: Info,
} as const;

const isToneVariant = (variant: string): variant is keyof typeof toneIcons => variant in toneIcons;

export const StatusBadge: FC<StatusBadgeProps> = ({
  children,
  icon,
  showIcon = false,
  className,
  variant,
  size,
  ...props
}) => {
  const toneIcon = showIcon && variant && isToneVariant(variant) ? toneIcons[variant] : undefined;
  const resolvedIcon = icon ?? (toneIcon ? <Icon icon={toneIcon} size="sm" /> : null);
  return (
    <span className={cx(statusBadgeRecipe({ variant, size }), className)} {...props}>
      {resolvedIcon ? <span className={statusBadgeIcon()}>{resolvedIcon}</span> : null}
      {children}
    </span>
  );
};

export default StatusBadge;
