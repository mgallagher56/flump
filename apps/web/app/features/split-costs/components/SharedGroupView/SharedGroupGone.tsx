import { SPLIT_GUEST } from "@flump/copy/splitCosts";
import { EmptyState, PageBody } from "@repo/ui";
import type { FC } from "react";

/** A share link that is not complete, was turned off, or whose group has gone. It never says which. */
export const SharedGroupGone: FC = () => (
  <PageBody>
    <EmptyState
      description={SPLIT_GUEST.goneDescription}
      headingLevel="h1"
      id="split-link-gone"
      orbs={false}
      title={SPLIT_GUEST.goneTitle}
    />
  </PageBody>
);
