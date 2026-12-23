import type { FC, ReactNode } from "react";
import { area, bar, barSummary, reviewed } from "./ReviewSaveArea.styles";

export interface ReviewSaveAreaProps {
  /** What is being reviewed, starting with its heading. */
  children: ReactNode;
  /** One sentence on what saving will do. */
  summary: ReactNode;
  /** The save button. */
  action: ReactNode;
}

/**
 * The rows of an import under review with the save bar after them. On a wide screen the bar stays in
 * view while the rows scroll, and never covers the heading they start with.
 */
export const ReviewSaveArea: FC<ReviewSaveAreaProps> = ({ children, summary, action }) => (
  <div className={area()}>
    <div className={reviewed()}>{children}</div>
    <div className={bar()} data-testid="import-save-bar">
      <p aria-live="polite" className={barSummary()} data-testid="import-plan" id="import-plan">
        {summary}
      </p>
      {action}
    </div>
  </div>
);
