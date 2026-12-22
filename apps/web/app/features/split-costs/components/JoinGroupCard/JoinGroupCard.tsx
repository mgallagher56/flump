import { joinGroupTitle, SPLIT_JOIN as COPY } from "@flump/copy/splitCosts";
import { Button, Card, Heading, InlineAlert, PageBody } from "@repo/ui";
import type { FC } from "react";
import { Form, Link } from "react-router";
import { SPLIT_LINK_ROUTE } from "../../splitCosts";
import { joinActions, joinCard, joinText } from "./JoinGroupCard.styles";

export interface JoinGroupCardProps {
  group: string;
  /** The name in the group the reader said was theirs. */
  name: string;
  pending: boolean;
  /** Why the last try was refused. */
  error: string | null;
}

/** `/split/join`: signed in, the last question before taking a place in the group. */
export const JoinGroupCard: FC<JoinGroupCardProps> = ({ group, name, pending, error }) => (
  <PageBody>
    <Card className={joinCard()} grain="standard" id="split-join">
      <Heading as="h1" size="md">
        {joinGroupTitle(group, name)}
      </Heading>
      <p className={joinText()}>{COPY.description}</p>
      {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      <Form className={joinActions()} method="post">
        <Button pending={pending} type="submit">
          {COPY.join}
        </Button>
        <Button asChild variant="outline">
          <Link to={SPLIT_LINK_ROUTE}>{error ? COPY.chooseAgain : COPY.notNow}</Link>
        </Button>
      </Form>
    </Card>
  </PageBody>
);
