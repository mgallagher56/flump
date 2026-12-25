import { VIEW_JOIN, VIEW_JOIN_PROBLEM, VIEWED } from "@flump/copy/viewAccess";
import { Button, Card, DocumentIllustration, EmptyState, Heading, PageBody, Text } from "@repo/ui";
import { useEffect, useRef } from "react";
import type { FC } from "react";
import { Form, Link } from "react-router";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { VIEW_JOIN_MARK_FIELD, VIEW_JOIN_PATH, VIEW_LIST_PATH } from "../../viewAccess";
import type { ViewJoinOutcome } from "../../viewAccess";
import { focused } from "../ViewAccessPreview/ViewAccessPreview.styles";
import { actions, card, points, words } from "./ViewJoin.styles";

export interface ViewJoinProps {
  outcome: ViewJoinOutcome;
  /** The address the person is signed in with, or null when signed out or not known. */
  email: string | null;
  signedIn: boolean;
  /** Which link this is about, sent back with the form. Never the token. */
  linkMark: string;
  opening: boolean;
  supportEmail: string;
  privacyHref: string;
}

/** What a link that did not open says, with the one thing that may help. */
const Problem: FC<{ outcome: Exclude<ViewJoinOutcome, "ready">; signedIn: boolean }> = ({
  outcome,
  signedIn,
}) => (
  <EmptyState
    action={
      outcome === "wrongEmail" ? (
        <SignInAgainButton label={VIEW_JOIN.signOut} returnPath={VIEW_JOIN_PATH} />
      ) : outcome === "unusable" ? (
        signedIn ? (
          <Button asChild variant="outline">
            <Link to={VIEW_LIST_PATH}>{VIEWED.everyone}</Link>
          </Button>
        ) : undefined
      ) : (
        <Button asChild variant="outline">
          <Link to={VIEW_JOIN_PATH}>{VIEWED.tryAgain}</Link>
        </Button>
      )
    }
    description={VIEW_JOIN_PROBLEM[outcome].description}
    headingLevel="h1"
    id="view-join-outcome"
    illustration={<DocumentIllustration scene="not-found-app" />}
    orbs={false}
    title={VIEW_JOIN_PROBLEM[outcome].title}
  />
);

/**
 * A view-only link: who may open it, what the figures are, what the person who shared can see, and
 * what Flump holds about whoever was sent it. It is also read signed out, because somebody with no
 * account must be told what is held too (docs/legal/dpia-view-only-access.md, section 4). It never
 * says whose link it is or which address it was made for.
 */
export const ViewJoin: FC<ViewJoinProps> = ({
  outcome,
  email,
  signedIn,
  linkMark,
  opening,
  supportEmail,
  privacyHref,
}) => {
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(outcome);
  // Whichever takes the other's place is where the reader goes on from. Not on the first load.
  useEffect(() => {
    if (shown.current !== outcome) {
      shown.current = outcome;
      top.current?.focus();
    }
  }, [outcome]);
  return (
    <PageBody>
      {outcome === "ready" ? (
        <Card className={card()} data-testid="view-join" grain="standard" id="view-join">
          <div className={focused()} ref={top} tabIndex={-1}>
            <Heading as="h1" size="lg">
              {VIEW_JOIN.title}
            </Heading>
          </div>
          <Text>{VIEW_JOIN.lead}</Text>
          <div className={words()}>
            <Text>{VIEW_JOIN.who}</Text>
            {email === null ? null : <Text>{VIEW_JOIN.signedInAs(email)}</Text>}
          </div>
          <Heading as="h2" size="sm">
            {VIEW_JOIN.knowTitle}
          </Heading>
          <ul className={points()}>
            {VIEW_JOIN.know.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          {signedIn ? (
            <div className={actions()}>
              <Form method="post">
                <input name={VIEW_JOIN_MARK_FIELD} type="hidden" value={linkMark} />
                <Button pending={opening} type="submit" variant="primary">
                  {VIEW_JOIN.open}
                </Button>
              </Form>
              <SignInAgainButton label={VIEW_JOIN.signOut} returnPath={VIEW_JOIN_PATH} />
            </div>
          ) : (
            <div className={actions()}>
              <Button asChild variant="primary">
                {/* A full load: `/login` answers with another site's address. */}
                <a href={`/login?returnTo=${encodeURIComponent(VIEW_JOIN_PATH)}`}>
                  {VIEW_JOIN.signIn}
                </a>
              </Button>
            </div>
          )}
          <Heading as="h2" size="sm">
            {VIEW_JOIN.heldTitle}
          </Heading>
          {VIEW_JOIN.held.map((paragraph) => (
            <Text color="secondary" key={paragraph} textStyle="body.sm">
              {paragraph}
            </Text>
          ))}
          <Text color="secondary" textStyle="body.sm">
            {VIEW_JOIN.remove(supportEmail)}
          </Text>
          <Button asChild variant="link">
            <a href={privacyHref}>{VIEW_JOIN.privacy}</a>
          </Button>
        </Card>
      ) : (
        <div className={focused()} ref={top} role="alert" tabIndex={-1}>
          <Problem outcome={outcome} signedIn={signedIn} />
        </div>
      )}
    </PageBody>
  );
};
