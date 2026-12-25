import type { ViewedAccessListResponse } from "@flump/api-contract";
import {
  accessEnds,
  leaveDescription,
  leaveLabel,
  leaveTitle,
  lookLabel,
  VIEWED,
  viewedTitle,
} from "@flump/copy/viewAccess";
import { Button, Card, ConfirmDialog, Heading, PageBody, Text } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { viewedPath } from "../../viewAccess";
import { page } from "../ViewedPage/ViewedPage.styles";
import { ViewerBar } from "../ViewerBar/ViewerBar";
import { people, person, personActions } from "./ViewedList.styles";

type Viewed = ViewedAccessListResponse["items"][number];

export interface ViewedListProps {
  items: ReadonlyArray<Viewed>;
  /** False while view-only access is off: the figures are closed, but a person can still leave. */
  open: boolean;
  onLeave: (id: string) => void;
  leaving: boolean;
  leaveError: string | null;
}

/** Everyone who lets the signed-in person look, by first name, with the last day of each. */
export const ViewedList: FC<ViewedListProps> = ({ items, open, onLeave, leaving, leaveError }) => {
  const [asked, setAsked] = useState<Viewed | null>(null);
  // Once it has been left it is no longer in the list, which closes the check.
  const asking = asked !== null && items.some(({ id }) => id === asked.id);
  return (
    <PageBody>
      <div className={page()} data-testid="viewed-list" id="viewed-list">
        <ViewerBar onList />
        <Heading as="h1">{VIEWED.everyone}</Heading>
        {items.length === 0 ? <Text>{VIEWED.nobody}</Text> : null}
        {items.length > 0 && !open ? <Text>{VIEWED.closed}</Text> : null}
        {items.length > 0 ? (
          <ul className={people()}>
            {items.map((item) => (
              <li key={item.id}>
                <Card className={person()} grain="standard">
                  <div>
                    <Heading as="h2" size="md">
                      {viewedTitle(item.name)}
                    </Heading>
                    <Text color="secondary" tabular>
                      {accessEnds(item.endsOn)}
                    </Text>
                  </div>
                  <div className={personActions()}>
                    {open ? (
                      <Button asChild size="sm" variant="primary">
                        <Link to={viewedPath(item.id)}>{lookLabel(item.name)}</Link>
                      </Button>
                    ) : null}
                    <Button onClick={() => setAsked(item)} size="sm" variant="outline">
                      {leaveLabel(item.name)}
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        ) : null}
        <Button asChild className={personActions()} variant="link">
          <Link to="/">{VIEWED.ownFlump}</Link>
        </Button>
        {asked ? (
          <ConfirmDialog
            cancelLabel={VIEWED.leaveCancel}
            confirmLabel={VIEWED.leave}
            description={leaveDescription(asked.name)}
            error={leaveError}
            id="view-access-leave-dialog"
            onConfirm={() => onLeave(asked.id)}
            onOpenChange={(isOpen) => {
              if (!isOpen) {
                setAsked(null);
              }
            }}
            open={asking}
            pending={leaving}
            pendingLabel={VIEWED.leaving}
            scope="bulk"
            title={leaveTitle(asked.name)}
            tone="danger"
          />
        ) : null}
      </div>
    </PageBody>
  );
};
