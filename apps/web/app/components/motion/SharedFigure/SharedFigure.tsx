import { useCarriedFigure } from "@repo/ui";
import { useRef } from "react";
import type { FC, ReactNode } from "react";
import { carriedFigure, sharedFigure } from "./SharedFigure.styles";

export interface SharedFigureProps {
  /**
   * The figure, by the same name on both pages. Only for one figure that both pages show, so a
   * number never turns into a different one on the way (UX-GUIDELINES M3). Not the mortgage: Home
   * adds every loan at the person's share, and the Mortgage page works on one whole loan.
   */
  name: "net-worth" | "pension-total" | "savings-total" | "tax-due";
  children: ReactNode;
}

/**
 * A figure on a Home card that is also the headline of a page: it grows from one
 * into the other as the page changes, and back again (STYLE-GUIDE 11.1). Does nothing by itself:
 * with no partner on the other page, or with reduced motion, the figure changes with its page.
 */
export const SharedFigure: FC<SharedFigureProps> = ({ name, children }) => {
  const ref = useRef<HTMLSpanElement>(null);
  useCarriedFigure(ref, name, carriedFigure());
  return (
    <span className={sharedFigure()} data-shared-figure={name} ref={ref}>
      {children}
    </span>
  );
};
