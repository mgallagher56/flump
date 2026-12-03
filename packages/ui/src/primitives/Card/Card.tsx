import type { ElementType, HTMLAttributes } from "react";
import { cx } from "../../../styled-system/css";
import type { RecipeVariantProps } from "../../../styled-system/css";
import { cardRecipe } from "./Card.styles";

export type CardVariants = RecipeVariantProps<typeof cardRecipe> & {
  /**
   * The grain layer (G1; app redesign 2.1). `figure` is the fainter tile, for any card holding a
   * headline figure; `standard` for every other foreground card; `none` (the default) is the card
   * as it was. A grained plain card is the figure and control card: 20px corners,
   * `surface.overlay` in Midnight and the medium depth shadow; a grained glass card stays glass
   * under the tile. Drawn by `@repo/ui/app-look.css` from the card's data attributes, so it
   * ships in no page's script (G11).
   */
  grain?: "none" | "standard" | "figure";
};

export type CardElement = "div" | "section" | "article" | "aside" | "li";

export type CardProps = HTMLAttributes<HTMLElement> &
  CardVariants & {
    /** Rendered element. Use `section` or `article` when the card has its own heading. */
    as?: CardElement;
  };

export const Card = ({
  as = "div",
  className,
  elevation,
  grain,
  material,
  padding,
  radius,
  surface,
  ...props
}: CardProps) => {
  const Component = as as ElementType;
  // The grain's rules read the card's resolved variants, so a grained card names them.
  const grained =
    grain && grain !== "none"
      ? {
          "data-card": "",
          "data-grain": grain,
          "data-material": material ?? "plain",
          "data-elevation": elevation ?? "resting",
          "data-surface": surface ?? "default",
          "data-radius": radius ?? "card",
        }
      : undefined;
  return (
    <Component
      className={cx(cardRecipe({ elevation, material, padding, radius, surface }), className)}
      {...grained}
      {...props}
    />
  );
};

export default Card;
