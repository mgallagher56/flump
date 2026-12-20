import { goingOutShare } from "@flump/finance-engine";
import { VisuallyHidden } from "@repo/ui";
import type { FC } from "react";
import { goingOutShareLabel } from "./GoingOutShareLabel.styles";

export interface GoingOutShareLabelProps {
  /** The category's or entry's monthly figure. */
  monthly: number;
  /** Going out each month (`budgetGoingOutTotal`), or null while it is unknown. */
  goingOut: number | null;
  id?: string;
}

/**
 * A category's or entry's share of going out, beside its amount in "Where your money goes" (owner,
 * 20 Dec 2026): "12%", "<1%" under half a percent. The engine's `goingOutShare` works it out and
 * rounds it; this only shows it. Nothing shows when the share is unknown or the amount is £0.
 */
export const GoingOutShareLabel: FC<GoingOutShareLabelProps> = ({ monthly, goingOut, id }) => {
  const share = goingOutShare(monthly, goingOut);
  if (!share) {
    return null;
  }
  return (
    <span className={goingOutShareLabel()} data-testid={id} id={id}>
      {share.label}
      {/* Spoken before the amount it sits beside: "28% of going out, £400". */}
      <VisuallyHidden> of going out, </VisuallyHidden>
    </span>
  );
};
