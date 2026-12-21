import { taxEstimateNote as estimateNoteText } from "@flump/copy/pay";
import type { FC } from "react";
import { taxEstimateNote } from "./TaxEstimateNote.styles";

export interface TaxEstimateNoteProps {
  /** Tax year whose rates produced the figure, e.g. "2026/27". */
  taxYear: string;
  /** Extra assumption to state next to the figure, e.g. "Assumes a 4% drawdown rate." */
  assumption?: string;
  className?: string;
  /** `onHero` when the note sits on the hero surface, `onContrast` on the charcoal one. */
  tone?: "default" | "onContrast" | "onHero";
}

/**
 * The one shared line under every tax-derived figure: says it is an estimate, for which tax
 * year, and that it rests on what the user entered. Not advice, not an exact liability.
 */
export const TaxEstimateNote: FC<TaxEstimateNoteProps> = ({
  taxYear,
  assumption,
  className,
  tone = "default",
}) => (
  <p
    className={`${taxEstimateNote({ tone })} ${className ?? ""}`.trim()}
    data-testid="tax-estimate-note"
  >
    {estimateNoteText(taxYear)}
    {assumption ? `. ${assumption}` : ""}
  </p>
);
