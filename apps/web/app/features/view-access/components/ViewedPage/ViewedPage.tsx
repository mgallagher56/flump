import { leaveDescription, leaveLabel, leaveTitle, VIEWED } from "@flump/copy/viewAccess";
import { Button, ConfirmDialog, PageBody, Text } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { ViewedFigures } from "../ViewedFigures/ViewedFigures";
import type { ViewedFiguresProps } from "../ViewedFigures/ViewedFigures";
import { ViewerBar } from "../ViewerBar/ViewerBar";
import { leaveRow, page } from "./ViewedPage.styles";

export interface ViewedPageProps extends ViewedFiguresProps {
  onPrint: () => void;
  onLeave: () => void;
  leaving: boolean;
  /** Why stopping did not work, or null. */
  leaveError: string | null;
}

/**
 * Somebody else's figures, as the person let in sees them: plain rows and totals, nothing to change
 * and nothing worked out here. Printing prints the sheet alone (`data-print-root`, index.css).
 */
export const ViewedPage: FC<ViewedPageProps> = ({
  onPrint,
  onLeave,
  leaving,
  leaveError,
  ...shown
}) => {
  const { name } = shown;
  const [asking, setAsking] = useState(false);
  // An earlier try's error is not about what is asked now.
  const [tried, setTried] = useState(false);
  return (
    <PageBody>
      <div className={page()} data-testid="viewed-page" id="viewed-page">
        <ViewerBar onPrint={onPrint} />
        <div data-print-root="page">
          <ViewedFigures {...shown} />
        </div>
        <div className={leaveRow()}>
          <Text color="secondary" textStyle="body.sm">
            {VIEWED.looked}
          </Text>
          <Button
            onClick={() => {
              setTried(false);
              setAsking(true);
            }}
            size="sm"
            variant="outline"
          >
            {leaveLabel(name)}
          </Button>
        </div>
        <ConfirmDialog
          cancelLabel={VIEWED.leaveCancel}
          confirmLabel={VIEWED.leave}
          description={leaveDescription(name)}
          error={tried ? leaveError : null}
          id="view-access-leave-dialog"
          onConfirm={() => {
            setTried(true);
            onLeave();
          }}
          onOpenChange={setAsking}
          open={asking}
          pending={leaving}
          pendingLabel={VIEWED.leaving}
          scope="bulk"
          title={leaveTitle(name)}
          tone="danger"
        />
      </div>
    </PageBody>
  );
};
