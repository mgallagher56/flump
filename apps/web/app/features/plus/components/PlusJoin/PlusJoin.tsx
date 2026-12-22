import { PLUS_REMOVAL_NOTICE_DAYS } from "@flump/api-contract";
import { PLUS_FOR_TWO_JOIN, PLUS_FOR_TWO_JOIN_PROBLEM } from "@flump/copy/plusForTwo";
import { Button, Card, DocumentIllustration, EmptyState, Heading, PageBody } from "@repo/ui";
import type { FC } from "react";
import { Form, Link } from "react-router";
import { joinActions, joinCard, joinText } from "./PlusJoin.styles";

/** Whether the link can be accepted, or why not. */
export type PlusJoinOutcome = "ready" | keyof typeof PLUS_FOR_TWO_JOIN_PROBLEM;

/** The form field that says which link the person read about. */
export const PLUS_JOIN_MARK_FIELD = "link";

export interface PlusJoinProps {
  outcome: PlusJoinOutcome;
  /** The person has Plus of their own, which joining does not cancel. */
  hasOwnPlus: boolean;
  /** Which link this is about, sent back with the form. Never the token. */
  linkMark: string;
  joining: boolean;
}

/**
 * A link to somebody's plan for two: what the person gets, that nothing is shared, and when it
 * stops, before they accept. A link that cannot be used gets one message that does not say why.
 */
export const PlusJoin: FC<PlusJoinProps> = ({ outcome, hasOwnPlus, linkMark, joining }) => {
  if (outcome !== "ready") {
    const problem = PLUS_FOR_TWO_JOIN_PROBLEM[outcome];
    return (
      <PageBody>
        <EmptyState
          action={
            <Button asChild variant="outline">
              <Link to="/app">{PLUS_FOR_TWO_JOIN.goToApp}</Link>
            </Button>
          }
          description={problem.description}
          headingLevel="h1"
          id="plus-join-outcome"
          illustration={<DocumentIllustration scene="not-found-app" />}
          orbs={false}
          title={problem.title}
        />
      </PageBody>
    );
  }
  return (
    <PageBody>
      <Card grain="standard" className={joinCard()} data-testid="plus-join" id="plus-join">
        <Heading as="h1" size="md">
          {PLUS_FOR_TWO_JOIN.title}
        </Heading>
        <p className={joinText()}>{PLUS_FOR_TWO_JOIN.lead}</p>
        <p className={joinText()}>{PLUS_FOR_TWO_JOIN.private}</p>
        <p className={joinText()}>{PLUS_FOR_TWO_JOIN.ends(PLUS_REMOVAL_NOTICE_DAYS)}</p>
        {hasOwnPlus ? <p className={joinText()}>{PLUS_FOR_TWO_JOIN.ownPlus}</p> : null}
        <p className={joinText()}>{PLUS_FOR_TWO_JOIN.caution}</p>
        <Form className={joinActions()} method="post">
          <input name={PLUS_JOIN_MARK_FIELD} type="hidden" value={linkMark} />
          <Button disabled={joining} type="submit" variant="primary">
            {joining ? PLUS_FOR_TWO_JOIN.accepting : PLUS_FOR_TWO_JOIN.accept}
          </Button>
          <Button asChild variant="outline">
            <Link to="/app">{PLUS_FOR_TWO_JOIN.notNow}</Link>
          </Button>
        </Form>
      </Card>
    </PageBody>
  );
};
