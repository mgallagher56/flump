import { CLEAR_VIEW } from "@flump/copy/clearView";
import type { MainFigure } from "@flump/copy/clearView";
import type { FC } from "react";
import { figureHint, figureLabel, figures, figureValue } from "./ClearViewFigures.styles";

/** The main figures in a row, each with the words that say what it counts. */
export const ClearViewFigures: FC<{ figures: ReadonlyArray<MainFigure> }> = ({
  figures: shown,
}) => (
  <dl aria-label={CLEAR_VIEW.figuresLabel} className={figures()}>
    {shown.map((figure) => (
      <div key={figure.key}>
        <dt className={figureLabel()}>{figure.label}</dt>
        <dd className={figureValue({ known: figure.isAmount })}>{figure.value}</dd>
        <dd className={figureHint()}>{figure.hint}</dd>
      </div>
    ))}
  </dl>
);
