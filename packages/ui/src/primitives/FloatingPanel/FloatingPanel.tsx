import { Presence } from "@radix-ui/react-presence";
import type { ComponentPropsWithRef, FC } from "react";
import { cx } from "../../../styled-system/css";
import { floatingPanelRecipe } from "./FloatingPanel.styles";

export interface FloatingPanelProps extends ComponentPropsWithRef<"div"> {
  open: boolean;
  /** The corner nearest the button that opens it, which the panel grows from and shrinks to. */
  origin: "topLeft" | "topRight";
}

/**
 * A menu panel placed by its own CSS (the top bar's menus), with `Menu`'s entrance and exit. The
 * caller owns its position, role, focus and closing; it is mounted only while open or leaving, and
 * cannot be used while it leaves.
 */
export const FloatingPanel: FC<FloatingPanelProps> = ({ open, origin, className, ...rest }) => (
  <Presence present={open}>
    <div
      {...rest}
      className={cx(floatingPanelRecipe({ origin }), className)}
      data-state={open ? "open" : "closed"}
      inert={!open}
    />
  </Presence>
);

export default FloatingPanel;
