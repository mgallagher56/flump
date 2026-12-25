import type { BusinessInvitationPreviewResponse } from "@flump/api-contract";
import { BUSINESS_JOIN as COPY, BUSINESS_JOIN_PROBLEM } from "@flump/copy/businessPeople";
import { Button, Card, DocumentIllustration, EmptyState, Heading, PageBody } from "@repo/ui";
import type { FC } from "react";
import { Form, Link } from "react-router";
import { BUSINESS_ROUTE } from "~/components/navigation/navConfig";
import { joinActions, joinCard, joinText } from "./BusinessJoin.styles";

export type BusinessJoinOutcome = "ready" | keyof typeof BUSINESS_JOIN_PROBLEM;

export const BUSINESS_JOIN_MARK_FIELD = "link";

export interface BusinessJoinProps {
  outcome: BusinessJoinOutcome;
  invitation: BusinessInvitationPreviewResponse | null;
  linkMark: string;
  joining: boolean;
}

export const BusinessJoin: FC<BusinessJoinProps> = ({ outcome, invitation, linkMark, joining }) => {
  if (outcome !== "ready" || !invitation) {
    const problem = BUSINESS_JOIN_PROBLEM[outcome === "ready" ? "unusable" : outcome];
    return (
      <PageBody>
        <EmptyState
          action={
            <Button asChild variant="outline">
              {outcome === "already" ? (
                <Link to={BUSINESS_ROUTE}>{COPY.openBusiness}</Link>
              ) : (
                <Link to="/app">{COPY.goToApp}</Link>
              )}
            </Button>
          }
          description={problem.description}
          headingLevel="h1"
          id="business-join-outcome"
          illustration={<DocumentIllustration scene="not-found-app" />}
          orbs={false}
          title={problem.title}
        />
      </PageBody>
    );
  }
  const { business, ownerName, name, role } = invitation;
  return (
    <PageBody>
      <Card grain="standard" className={joinCard()} data-testid="business-join" id="business-join">
        <Heading as="h1" size="md">
          {COPY.title}
        </Heading>
        <p className={joinText()}>{COPY.lead(business, ownerName)}</p>
        <p className={joinText()}>{COPY.as(name, role)}</p>
        <p className={joinText()}>{COPY.shared}</p>
        <p className={joinText()}>{COPY.leave}</p>
        <p className={joinText()}>{COPY.caution}</p>
        <Form className={joinActions()} method="post">
          <input name={BUSINESS_JOIN_MARK_FIELD} type="hidden" value={linkMark} />
          <Button disabled={joining} type="submit" variant="primary">
            {joining ? COPY.accepting : COPY.accept}
          </Button>
          <Button asChild variant="outline">
            <Link to="/app">{COPY.notNow}</Link>
          </Button>
        </Form>
      </Card>
    </PageBody>
  );
};
