import { InlineAlert } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { area, bar, barActions, barRow, barSummary, reviewed } from "./ReviewSaveArea.styles";

export interface ReviewSaveAreaProps {
  /** What is being reviewed, starting with its heading. */
  children: ReactNode;
  /** One sentence on what saving will do. */
  summary: ReactNode;
  /** The save button. */
  action: ReactNode;
  /** Why the last press saved nothing. Beside the button, so it is seen wherever the page is. */
  error?: string | null;
}

/**
 * The rows of an import under review with the save bar after them. The bar stays in view while the
 * rows scroll, unless the window is too short, and never covers the heading they start with.
 */
export const ReviewSaveArea: FC<ReviewSaveAreaProps> = ({ children, summary, action, error }) => (
  <div className={area()}>
    <div className={reviewed()}>{children}</div>
    <div className={bar()} data-testid="import-save-bar" id="import-save-bar">
      {error ? (
        <InlineAlert data-testid="import-error" id="import-error" tone="danger">
          {error}
        </InlineAlert>
      ) : null}
      <div className={barRow()}>
        <p aria-live="polite" className={barSummary()} data-testid="import-plan" id="import-plan">
          {summary}
        </p>
        <div className={barActions()}>{action}</div>
      </div>
    </div>
  </div>
);
