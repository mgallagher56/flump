import { VIEWED } from "@flump/copy/viewAccess";
import { Button, DocumentIllustration, EmptyState, PageBody } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { VIEW_LIST_PATH } from "../../viewAccess";
import { page } from "../ViewedPage/ViewedPage.styles";
import { ViewerBar } from "../ViewerBar/ViewerBar";

/** The same words for access that ended, was stopped, was left or never was: never why. */
export const ViewedGone: FC = () => (
  <PageBody>
    <div className={page()}>
      <ViewerBar onList />
      <EmptyState
        action={
          <Button asChild variant="outline">
            <Link to={VIEW_LIST_PATH}>{VIEWED.everyone}</Link>
          </Button>
        }
        description={VIEWED.gone}
        headingLevel="h1"
        id="viewed-gone"
        illustration={<DocumentIllustration scene="not-found-app" />}
        orbs={false}
        title={VIEWED.goneTitle}
      />
    </div>
  </PageBody>
);
