import { APPROVE_SIGN_IN, APPROVE_SIGN_IN_PROBLEM, GO_TO_DATA_ACCESS } from "@flump/copy/connectAi";
import type { ApproveSignInProblem } from "@flump/copy/connectAi";
import { Bot } from "@flump/icons/web";
import {
  Button,
  Card,
  EmptyState,
  FlumpLogo,
  Heading,
  Icon,
  InlineAlert,
  PageBody,
  Text,
  useFocusWhen,
} from "@repo/ui";
import { useRef, useState } from "react";
import type { FC } from "react";
import { Form, Link } from "react-router";
import { SignInAgainButton } from "~/components/structure/SignInAgainButton/SignInAgainButton";
import { PLUS_PAGE_PATH } from "~/features/plus/plusCopy";
import { APPROVE_SIGN_IN_PATH } from "~/features/sign-in/returnPaths";
import { SIGN_IN_ANSWER_FIELD, SIGN_IN_MARK_FIELD } from "../../approveSignIn";
import { AI_DATA_ACCESS_ANCHOR } from "../AiDataAccessCard/AiDataAccessCard";
import { actions, answer, card, logo, points, top, warning } from "./ApproveSignIn.styles";

const CONNECT_AI = "/app/settings?tab=connect-ai";

export interface ApproveSignInProps {
  outcome: "ready" | ApproveSignInProblem;
  appName: string | null;
  email: string | null;
  sharedNames: ReadonlyArray<string>;
  sharesDetails: boolean;
  mark: string;
  canAnswer: boolean;
  sending: "approve" | "cancel" | null;
}

const NEXT: Partial<Record<ApproveSignInProblem, { to: string; label: string }>> = {
  cancelled: { to: CONNECT_AI, label: APPROVE_SIGN_IN.toConnectAi },
  needsData: { to: `${CONNECT_AI}#${AI_DATA_ACCESS_ANCHOR}`, label: GO_TO_DATA_ACCESS },
  needsPlus: { to: PLUS_PAGE_PATH, label: APPROVE_SIGN_IN.toPlus },
  notAllowed: { to: CONNECT_AI, label: APPROVE_SIGN_IN.toConnectAi },
  unavailable: { to: APPROVE_SIGN_IN_PATH, label: APPROVE_SIGN_IN.tryAgain },
};

const Problem: FC<{ outcome: ApproveSignInProblem }> = ({ outcome }) => {
  const next = NEXT[outcome];
  return (
    <EmptyState
      action={
        next ? (
          <Button asChild variant="outline">
            <Link to={next.to}>{next.label}</Link>
          </Button>
        ) : outcome === "signInAgain" ? (
          <SignInAgainButton returnPath={APPROVE_SIGN_IN_PATH} />
        ) : undefined
      }
      description={APPROVE_SIGN_IN_PROBLEM[outcome].description}
      headingLevel="h1"
      id="approve-sign-in-outcome"
      icon={<Icon icon={Bot} size="lg" />}
      title={APPROVE_SIGN_IN_PROBLEM[outcome].title}
      tone="card"
    />
  );
};

export const ApproveSignIn: FC<ApproveSignInProps> = ({
  outcome,
  appName,
  email,
  sharedNames,
  sharesDetails,
  mark,
  canAnswer,
  sending,
}) => {
  const answered = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState({ outcome, changes: 0 });
  if (shown.outcome !== outcome) {
    setShown({ outcome, changes: shown.changes + 1 });
  }
  useFocusWhen(answered, shown.changes);
  return (
    <PageBody>
      <div className={logo()}>
        <FlumpLogo label="Flump" size="md" />
      </div>
      {outcome === "ready" ? (
        <Card
          className={card()}
          data-testid="approve-sign-in"
          grain="standard"
          id="approve-sign-in"
        >
          <div className={top()} ref={answered} tabIndex={-1}>
            <Heading as="h1" size="lg">
              {APPROVE_SIGN_IN.title(appName)}
            </Heading>
          </div>
          {appName === null ? <Text>{APPROVE_SIGN_IN.unnamed}</Text> : null}
          {email === null ? null : <Text>{APPROVE_SIGN_IN.signedInAs(email)}</Text>}
          <InlineAlert id="approve-sign-in-check" title={APPROVE_SIGN_IN.checkTitle} tone="warning">
            <p className={warning()}>{APPROVE_SIGN_IN.check}</p>
          </InlineAlert>
          <Heading as="h2" size="sm">
            {APPROVE_SIGN_IN.canTitle}
          </Heading>
          <ul className={points()}>
            <li>{APPROVE_SIGN_IN.reads(sharedNames)}</li>
            {sharesDetails ? <li>{APPROVE_SIGN_IN.details}</li> : null}
            <li>{APPROVE_SIGN_IN.proposes}</li>
          </ul>
          <Text color="secondary" textStyle="body.sm">
            {appName === null
              ? APPROVE_SIGN_IN.stop
              : `${APPROVE_SIGN_IN.replaces} ${APPROVE_SIGN_IN.stop}`}
          </Text>
          <Text color="secondary" textStyle="body.sm">
            {APPROVE_SIGN_IN.next}
          </Text>
          <Form className={actions()} method="post">
            <input name={SIGN_IN_MARK_FIELD} type="hidden" value={mark} />
            <Button
              disabled={!canAnswer || sending === "approve"}
              id="approve-sign-in-cancel"
              name={SIGN_IN_ANSWER_FIELD}
              pending={sending === "cancel"}
              type="submit"
              value="cancel"
              variant="outline"
            >
              {APPROVE_SIGN_IN.cancel}
            </Button>
            <Button
              disabled={!canAnswer || sending === "cancel"}
              id="approve-sign-in-approve"
              name={SIGN_IN_ANSWER_FIELD}
              pending={sending === "approve"}
              type="submit"
              value="approve"
              variant="primary"
            >
              {APPROVE_SIGN_IN.approve}
            </Button>
          </Form>
        </Card>
      ) : (
        <div className={answer()} ref={answered} role="alert" tabIndex={-1}>
          <Problem outcome={outcome} />
        </div>
      )}
    </PageBody>
  );
};
