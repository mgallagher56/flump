import {
  AI_ANSWERS_COPY,
  allowanceLine,
  ASK_COPY,
  fallbackLine,
  limitLine,
  missingLine,
  questionsLeft,
} from "@flump/api-contract";
import type {
  AskMissingPage,
  AskQuestionId,
  AskResponse,
  AskStatusResponse,
} from "@flump/api-contract";
import { askQuestionsForPage } from "@flump/finance-engine";
import type { AskPage, AskQuestion } from "@flump/finance-engine";
import { Button, LiveRegion } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { PLUS_PAGE_PATH } from "~/features/plus/plusCopy";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { trackAppEvent } from "~/services/analytics";
import { BackendError, isAreaClosed } from "~/services/backend-error";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import { askClient, isAiDataAccessRequired, isConsentRequired } from "../../askClient";
import type { AskClient } from "../../askClient";
import { askFlagOn } from "../../askPages";
import { useOnline } from "../../useOnline";
import { AskAnswer } from "../AskAnswer/AskAnswer";
import { askSectionRecipe } from "./AskSection.styles";

type MissingResponse = Extract<AskResponse, { status: "missing" }>;

type View =
  | { kind: "list" }
  | { kind: "consent"; questionId: AskQuestionId; saving: boolean; failed: boolean }
  | { kind: "writing"; questionId: AskQuestionId }
  | { kind: "answer"; response: Extract<AskResponse, { status: "answer" }> }
  | { kind: "missing"; response: MissingResponse }
  | { kind: "limit"; resetsOn: string }
  | { kind: "failed"; line: string };

/** Where each page a missing figure is added on opens (the shared copy names the page). */
const MISSING_HREF: Readonly<Record<AskMissingPage, string>> = { budget: "/app/budget" };

const HEADING_ID = "ask-section-heading";
const CONSENT_HEADING_ID = "ask-consent-heading";
const ANSWER_ID = "ask-answer";
const questionButtonId = (id: AskQuestionId) => `ask-question-${id}`;

/** The questions a page offers, less any whose own area is off for this person. */
function openQuestions(page: AskPage, features: RolloutFeatures): Array<AskQuestion> {
  if (!askFlagOn(features)) {
    return [];
  }
  return askQuestionsForPage(page).filter((q) => isFeatureOn(features, q.area));
}

/**
 * The line for a call that failed. A 429 is refused before the question is looked at; a timeout
 * or a lost connection cannot know whether the backend finished, so it says nothing about the
 * allowance either way.
 */
function failureLine(error: unknown): string {
  if (error instanceof BackendError && error.status === 401) {
    return ASK_COPY.failed.sessionEnded;
  }
  if (error instanceof BackendError && error.status === 429) {
    return ASK_COPY.failed.rateLimited;
  }
  return ASK_COPY.failed.noReply;
}

function missingText(response: MissingResponse): string {
  return response.notice ?? missingLine(response.missing).text;
}

export interface AskSectionProps {
  /** The page help's page; only Budget, Self Assessment, Mortgage, Home and pay have questions. */
  page: AskPage;
  /** The calls it makes. The real `/api` client unless a story or test passes its own. */
  client?: AskClient;
}

/**
 * "Ask about this page" (design 19 December 2026, "Inside the ? page help"): the page's preset
 * questions at the foot of its help, shown once the backend says AI questions are open to this
 * person (the `ask` flag and the server switch) and the page's own area is on. A first press
 * before AI answers are on asks for consent in place; an answer replaces the questions.
 *
 * One request at a time: a second press while the consent call or a question is in flight does
 * nothing. Each change of view moves focus to the new view (the consent heading, the answer, or
 * back to the question pressed), and a result that stays beside the questions (no answer, a
 * missing figure, the limit) is announced once through the polite live region.
 */
export const AskSection: FC<AskSectionProps> = ({ page, client = askClient }) => {
  const classes = askSectionRecipe();
  const features = useRolloutFeatures();
  const questions = openQuestions(page, features);
  const online = useOnline();
  const plusOn = usePlusOn();
  const [status, setStatus] = useState<AskStatusResponse | null>(null);
  const [view, setView] = useState<View>({ kind: "list" });
  const hasQuestions = questions.length > 0;
  // Set synchronously on a press, so a second press in the same frame is refused too.
  const inFlight = useRef(false);
  const sectionRef = useRef<HTMLElement>(null);
  // Where focus goes once the next view has rendered; null leaves it where it is.
  const focusNext = useRef<string | null>(null);

  // The allowance and the opt-in, read when the help opens, and again on reconnecting while it
  // has not been read (an earlier read failed or the browser was offline).
  useEffect(() => {
    if (!hasQuestions || !online || status) {
      return;
    }
    const controller = new AbortController();
    client
      .status(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setStatus(next);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [client, hasQuestions, online, status]);

  useEffect(() => {
    const id = focusNext.current;
    if (id === null) {
      return;
    }
    focusNext.current = null;
    const section = sectionRef.current;
    const target = section?.querySelector<HTMLElement>(`#${id}`);
    // A question that cannot be pressed now (offline, at the limit) cannot take focus.
    const focusable = target && !target.matches(":disabled") ? target : null;
    (focusable ?? section?.querySelector<HTMLElement>(`#${HEADING_ID}`))?.focus();
  }, [view]);

  const show = (next: View, focus: string | null) => {
    focusNext.current = focus;
    setView(next);
  };

  /** Hides the section: the backend says the area (or the question's own area) is off. */
  const close = () => setStatus((s) => s && { ...s, enabled: false });

  const ask = async (questionId: AskQuestionId) => {
    const back = questionButtonId(questionId);
    setView({ kind: "writing", questionId });
    try {
      const response = await client.ask(questionId);
      if (response.status === "answer") {
        setStatus((s) => s && { ...s, used: Math.max(s.used, s.limit - response.remaining) });
        show({ kind: "answer", response }, ANSWER_ID);
      } else if (response.status === "missing") {
        show({ kind: "missing", response }, back);
      } else if (response.status === "limit_reached") {
        setStatus((s) => s && { ...s, used: s.limit });
        show({ kind: "limit", resetsOn: response.resetsOn }, back);
      } else {
        show({ kind: "failed", line: fallbackLine(response.reason) }, back);
      }
    } catch (error) {
      if (isConsentRequired(error)) {
        setStatus((s) => s && { ...s, optedIn: false });
        show({ kind: "consent", questionId, saving: false, failed: false }, CONSENT_HEADING_ID);
      } else if (isAreaClosed(error)) {
        close();
        setView({ kind: "list" });
      } else if (isAiDataAccessRequired(error)) {
        show({ kind: "failed", line: ASK_COPY.dataAccessRequired }, back);
      } else {
        show({ kind: "failed", line: failureLine(error) }, back);
      }
    } finally {
      inFlight.current = false;
    }
  };

  const press = (questionId: AskQuestionId) => {
    if (inFlight.current) {
      return;
    }
    if (status && !status.optedIn) {
      show({ kind: "consent", questionId, saving: false, failed: false }, CONSENT_HEADING_ID);
      return;
    }
    inFlight.current = true;
    void ask(questionId);
  };

  const turnOn = async (questionId: AskQuestionId) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setView({ kind: "consent", questionId, saving: true, failed: false });
    try {
      setStatus(await client.setConsent(true));
    } catch (error) {
      inFlight.current = false;
      if (isAreaClosed(error)) {
        close();
        setView({ kind: "list" });
        return;
      }
      if (isAiDataAccessRequired(error)) {
        show(
          { kind: "failed", line: AI_ANSWERS_COPY.dataAccessRequired },
          questionButtonId(questionId),
        );
        return;
      }
      setView({ kind: "consent", questionId, saving: false, failed: true });
      return;
    }
    // The question list comes back with the pressed question pending; focus goes to it.
    focusNext.current = questionButtonId(questionId);
    await ask(questionId);
  };

  // Counting visits: once each time the questions are shown in the page help.
  const shown = hasQuestions && status?.enabled === true;
  useEffect(() => {
    if (shown) {
      trackAppEvent({ name: "ask-open" });
    }
  }, [shown]);

  // Hidden until the backend says it is open, offline included: nothing shows that cannot be used.
  if (!shown) {
    return null;
  }

  const left = questionsLeft(status);
  const writing = view.kind === "writing";
  // At the limit from this answer, or already at it when the help opened.
  const limitResetsOn = view.kind === "limit" ? view.resetsOn : left === 0 ? status.resetsOn : null;
  const announcement = writing
    ? ASK_COPY.writing
    : view.kind === "failed"
      ? view.line
      : view.kind === "missing"
        ? missingText(view.response)
        : view.kind === "limit"
          ? limitLine(status.limit, view.resetsOn)
          : "";

  return (
    <section
      aria-labelledby={HEADING_ID}
      className={classes.root}
      data-testid="ask-section"
      id="ask-section"
      ref={sectionRef}
    >
      <h3 className={classes.heading} id={HEADING_ID} tabIndex={-1}>
        {ASK_COPY.heading}
      </h3>
      <LiveRegion announceInitial debounceMs={0} message={announcement} visuallyHidden />

      {view.kind === "consent" ? (
        <div className={classes.consent} data-testid="ask-consent" id="ask-consent">
          <h4 className={classes.consentHeading} id={CONSENT_HEADING_ID} tabIndex={-1}>
            {ASK_COPY.consent.heading}
          </h4>
          <dl className={classes.consentList}>
            <div>
              <dt className={classes.consentTerm}>{ASK_COPY.consent.whatLabel}</dt>
              <dd className={classes.consentText}>{ASK_COPY.consent.what}</dd>
            </div>
            <div>
              <dt className={classes.consentTerm}>{ASK_COPY.consent.whoLabel}</dt>
              <dd className={classes.consentText}>{ASK_COPY.consent.who}</dd>
            </div>
          </dl>
          {view.failed ? (
            <p className={classes.line} role="alert">
              {ASK_COPY.consent.failed}
            </p>
          ) : null}
          <div className={classes.buttons}>
            <Button
              data-testid="ask-consent-on"
              disabled={!online}
              id="ask-consent-on"
              onClick={() => void turnOn(view.questionId)}
              pending={view.saving}
              size="sm"
              type="button"
            >
              {ASK_COPY.consent.turnOn}
            </Button>
            <Button
              data-testid="ask-consent-not-now"
              disabled={view.saving}
              id="ask-consent-not-now"
              onClick={() => show({ kind: "list" }, questionButtonId(view.questionId))}
              size="sm"
              type="button"
              variant="ghost"
            >
              {ASK_COPY.consent.notNow}
            </Button>
          </div>
        </div>
      ) : view.kind === "answer" ? (
        <AskAnswer
          blocks={view.response.blocks}
          onAskAnother={() => show({ kind: "list" }, questionButtonId(view.response.questionId))}
        />
      ) : (
        <>
          <ul aria-label={ASK_COPY.questionsLabel} className={classes.questions}>
            {questions.map((q) => {
              const pressed = writing && view.questionId === q.id;
              return (
                <li key={q.id}>
                  <Button
                    data-testid={questionButtonId(q.id)}
                    // The pressed question stays focusable (pending) while it is answered.
                    disabled={!online || limitResetsOn !== null || (writing && !pressed)}
                    id={questionButtonId(q.id)}
                    onClick={() => press(q.id)}
                    pending={pressed}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    {q.label}
                  </Button>
                </li>
              );
            })}
          </ul>
          <ViewLine
            classes={classes}
            left={left}
            limit={status.limit}
            limitResetsOn={limitResetsOn}
            online={online}
            plusOn={plusOn}
            view={view}
          />
        </>
      )}
    </section>
  );
};

/** The one line under the questions: progress, why there is no answer, or the allowance. */
const ViewLine: FC<{
  classes: ReturnType<typeof askSectionRecipe>;
  left: number;
  limit: number;
  limitResetsOn: string | null;
  online: boolean;
  plusOn: boolean;
  view: View;
}> = ({ classes, left, limit, limitResetsOn, online, plusOn, view }) => {
  if (view.kind === "writing") {
    // Announced once through the live region above; the visible line is not read twice.
    return (
      <p aria-hidden="true" className={classes.line} data-testid="ask-writing" id="ask-writing">
        {ASK_COPY.writing}
      </p>
    );
  }
  if (!online) {
    return (
      <p className={classes.line} data-testid="ask-offline" id="ask-offline">
        {ASK_COPY.offline}
      </p>
    );
  }
  if (view.kind === "missing") {
    const line = missingLine(view.response.missing);
    return (
      <p className={classes.line} data-testid="ask-missing" id="ask-missing">
        {missingText(view.response)}
        {line.link && !view.response.notice ? (
          <>
            {" "}
            <Link className={classes.link} to={MISSING_HREF[line.link.page]}>
              {line.link.label}
            </Link>
          </>
        ) : null}
      </p>
    );
  }
  if (view.kind === "failed") {
    return (
      <p className={classes.line} data-testid="ask-fallback" id="ask-fallback">
        {view.line}
      </p>
    );
  }
  if (limitResetsOn !== null) {
    return (
      <p className={classes.line} data-testid="ask-limit" id="ask-limit">
        {limitLine(limit, limitResetsOn)}
        {plusOn ? (
          <>
            {" "}
            <Link className={classes.link} to={PLUS_PAGE_PATH}>
              {ASK_COPY.plusLink}
            </Link>
          </>
        ) : null}
      </p>
    );
  }
  return (
    <p className={classes.line} data-testid="ask-allowance" id="ask-allowance">
      {allowanceLine(left, limit)}
    </p>
  );
};
