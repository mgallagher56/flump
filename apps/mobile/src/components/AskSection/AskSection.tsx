import {
  AI_ANSWERS_COPY,
  allowanceLine,
  ASK_COPY,
  fallbackLine,
  limitLine,
  missingLine,
  questionsLeft,
} from "@flump/api-contract";
import type { AskQuestionId, AskResponse, AskStatusResponse } from "@flump/api-contract";
import { askQuestionsForPage } from "@flump/finance-engine";
import type { AskPage, AskQuestion } from "@flump/finance-engine";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, Ref } from "react";
import type { ComponentRef } from "react";
import { View } from "react-native";
import {
  askFailure,
  askFlagOn,
  isAiDataAccessRequired,
  isAskClosed,
  isConsentRequired,
  useAskClient,
} from "../../data/ask";
import type { AskClient, AskFailure } from "../../data/ask";
import { isFeatureOn, useFeatures } from "../../data/features";
import type { RolloutFeatures } from "../../data/features";
import { trackAppEvent } from "../../data/visitCounting";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { focusScreenReader } from "../../device/focusScreenReader";
import { reportAiAnswer } from "../../navigation/reportAiAnswer";
import { ShellContext } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { AskAnswer } from "../AskAnswer/AskAnswer";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./AskSection.styles";

type MissingResponse = Extract<AskResponse, { status: "missing" }>;

type AskView =
  | { kind: "list" }
  | { kind: "consent"; questionId: AskQuestionId; saving: boolean; failed: boolean }
  | { kind: "writing"; questionId: AskQuestionId }
  | { kind: "answer"; response: Extract<AskResponse, { status: "answer" }> }
  | { kind: "missing"; response: MissingResponse }
  | { kind: "limit"; resetsOn: string }
  | { kind: "failed"; line: string };

const FAILURE_LINE: Readonly<Record<AskFailure, string>> = {
  sessionEnded: ASK_COPY.failed.sessionEnded,
  rateLimited: ASK_COPY.failed.rateLimited,
  noReply: ASK_COPY.failed.noReply,
};

/** The questions a page offers, less any whose own area is off for this person. */
function openQuestions(page: AskPage, features: RolloutFeatures): Array<AskQuestion> {
  if (!askFlagOn(features)) {
    return [];
  }
  return askQuestionsForPage(page).filter((q) => isFeatureOn(features, q.area));
}

/** The backend's own line when it gives one, else the shared line for the first missing figure. */
function missingText(response: MissingResponse): string {
  return response.notice ?? missingLine(response.missing).text;
}

export interface AskSectionProps {
  /** The page help's page; only Budget has questions (finance-engine `AskPage`). */
  page: AskPage;
  /** The calls it makes: the app's clients (`useAskClient`), or the gallery's or a test's own. */
  client: AskClient;
  /** The rollout flags as read (`useFeatures`); unknown (null) counts as off for AI questions. */
  features: RolloutFeatures;
  /** No connection: the questions stay, disabled, and nothing is sent. */
  offline?: boolean;
  /** Opens Send feedback about the answer shown. */
  onReport: () => void;
}

/**
 * "Ask about this page" at the foot of the phone's page help (web's `AskSection`; design 19
 * December 2026): the page's preset questions, shown once the `ask` flag is known to be on and the
 * backend says AI questions are open to this person. A first press before AI answers are on asks
 * for consent in place; an answer replaces the questions. Offline the questions stay, disabled,
 * with "Needs a connection", and nothing is sent. One request at a time: a second press while a
 * call is in flight does nothing. Results that stay beside the questions are read out once.
 */
export function AskSection({
  page,
  client: calls,
  features,
  offline = false,
  onReport,
}: AskSectionProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const online = !offline;
  const questions = openQuestions(page, features);
  const hasQuestions = questions.length > 0;
  const [status, setStatus] = useState<AskStatusResponse | null>(null);
  const [view, setView] = useState<AskView>({ kind: "list" });
  // Set synchronously on a press, so a second press in the same frame is refused too.
  const inFlight = useRef(false);
  // Where a screen reader's focus goes: the answer when it arrives, and the question that was
  // asked when the questions come back.
  const answerRef = useRef<TextRef>(null);
  const questionRefs = useRef(new Map<AskQuestionId, ComponentRef<typeof View> | null>());
  // The line that says why no question can be asked now (offline, or none left), while it shows:
  // the questions are disabled then, so the focus goes there instead.
  const stoppedRef = useRef<TextRef>(null);
  const returnTo = useRef<AskQuestionId | null>(null);
  const asked = useRef<AskQuestionId | null>(null);
  const viewKind = view.kind;

  useEffect(() => {
    if (viewKind === "answer") {
      focusScreenReader(answerRef.current);
    } else if (viewKind === "list" && returnTo.current) {
      focusScreenReader(stoppedRef.current ?? questionRefs.current.get(returnTo.current));
      returnTo.current = null;
    }
  }, [viewKind]);

  /** Back to the questions, with focus on the one that was asked. */
  const backToList = () => {
    returnTo.current = asked.current;
    setView({ kind: "list" });
  };

  // The allowance and the opt-in, read when the help opens, and again on reconnecting while it
  // has not been read (an earlier read failed or the phone was offline).
  useEffect(() => {
    if (!hasQuestions || !online || status) {
      return;
    }
    const controller = new AbortController();
    calls
      .status(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setStatus(next);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [calls, hasQuestions, online, status]);

  /** Hides the section: the backend says the area (or the question's own area) is off. */
  const close = () => setStatus((s) => s && { ...s, enabled: false });

  const ask = async (questionId: AskQuestionId) => {
    asked.current = questionId;
    setView({ kind: "writing", questionId });
    try {
      const response = await calls.ask(questionId);
      if (response.status === "answer") {
        setStatus((s) => s && { ...s, used: Math.max(s.used, s.limit - response.remaining) });
        setView({ kind: "answer", response });
      } else if (response.status === "missing") {
        setView({ kind: "missing", response });
      } else if (response.status === "limit_reached") {
        setStatus((s) => s && { ...s, used: s.limit });
        setView({ kind: "limit", resetsOn: response.resetsOn });
      } else {
        setView({ kind: "failed", line: fallbackLine(response.reason) });
      }
    } catch (error) {
      if (isConsentRequired(error)) {
        setStatus((s) => s && { ...s, optedIn: false });
        setView({ kind: "consent", questionId, saving: false, failed: false });
      } else if (isAskClosed(error)) {
        close();
        setView({ kind: "list" });
      } else if (isAiDataAccessRequired(error)) {
        setView({ kind: "failed", line: ASK_COPY.dataAccessRequired });
      } else {
        setView({ kind: "failed", line: FAILURE_LINE[askFailure(error)] });
      }
    } finally {
      inFlight.current = false;
    }
  };

  const press = (questionId: AskQuestionId) => {
    if (inFlight.current || offline) {
      return;
    }
    if (status && !status.optedIn) {
      asked.current = questionId;
      setView({ kind: "consent", questionId, saving: false, failed: false });
      return;
    }
    inFlight.current = true;
    void ask(questionId);
  };

  const turnOn = async (questionId: AskQuestionId) => {
    if (inFlight.current || offline) {
      return;
    }
    inFlight.current = true;
    asked.current = questionId;
    setView({ kind: "consent", questionId, saving: true, failed: false });
    try {
      setStatus(await calls.setConsent(true));
    } catch (error) {
      inFlight.current = false;
      if (isAskClosed(error)) {
        close();
        setView({ kind: "list" });
        return;
      }
      if (isAiDataAccessRequired(error)) {
        setView({ kind: "failed", line: AI_ANSWERS_COPY.dataAccessRequired });
        return;
      }
      setView({ kind: "consent", questionId, saving: false, failed: true });
      return;
    }
    await ask(questionId);
  };

  // Counting visits: once each time the questions are shown in the page help, as web's.
  const shown = hasQuestions && status?.enabled === true;
  useEffect(() => {
    if (shown) {
      trackAppEvent({ name: "ask-open" });
    }
  }, [shown]);

  // Hidden until the backend says it is open: nothing shows that cannot be used. Opened offline
  // with no status read, it stays hidden, as web's.
  if (!shown) {
    return null;
  }

  const left = questionsLeft(status);
  const writing = view.kind === "writing";
  // At the limit from this answer, or already at it when the help opened.
  const limitResetsOn = view.kind === "limit" ? view.resetsOn : left === 0 ? status.resetsOn : null;

  return (
    <View style={styles.base} testID="ask-section">
      <Text accessibilityRole="header" textStyle="heading.sm">
        {ASK_COPY.heading}
      </Text>
      {view.kind === "consent" ? (
        <View style={styles.group} testID="ask-consent">
          <Text accessibilityRole="header" textStyle="label.md">
            {ASK_COPY.consent.heading}
          </Text>
          <View style={styles.fact}>
            <Text textStyle="label.sm">{ASK_COPY.consent.whatLabel}</Text>
            <Text textStyle="body.sm" color="secondary">
              {ASK_COPY.consent.what}
            </Text>
          </View>
          <View style={styles.fact}>
            <Text textStyle="label.sm">{ASK_COPY.consent.whoLabel}</Text>
            <Text textStyle="body.sm" color="secondary">
              {ASK_COPY.consent.who}
            </Text>
          </View>
          {view.failed ? <ConsentFailed /> : null}
          {offline ? <Line testID="ask-offline" text={ASK_COPY.offline} /> : null}
          <View style={styles.buttons}>
            <Button
              label={ASK_COPY.consent.turnOn}
              size="sm"
              disabled={offline}
              pending={view.saving}
              testID="ask-consent-on"
              onPress={() => void turnOn(view.questionId)}
            />
            <Button
              label={ASK_COPY.consent.notNow}
              size="sm"
              variant="ghost"
              disabled={view.saving}
              testID="ask-consent-not-now"
              onPress={backToList}
            />
          </View>
        </View>
      ) : view.kind === "answer" ? (
        <AskAnswer
          blocks={view.response.blocks}
          focusRef={answerRef}
          onAskAnother={backToList}
          onReport={onReport}
        />
      ) : (
        <View style={styles.group}>
          <View accessibilityLabel={ASK_COPY.questionsLabel} style={styles.questions}>
            {questions.map((q) => {
              const pressed = writing && view.questionId === q.id;
              return (
                <Button
                  key={q.id}
                  label={q.label}
                  size="sm"
                  variant="outline"
                  // The pressed question stays (pending) while it is answered.
                  disabled={offline || limitResetsOn !== null || (writing && !pressed)}
                  pending={pressed}
                  testID={`ask-question-${q.id}`}
                  ref={(node) => {
                    questionRefs.current.set(q.id, node);
                  }}
                  style={styles.question}
                  onPress={() => press(q.id)}
                />
              );
            })}
          </View>
          <ViewLine
            left={left}
            limit={status.limit}
            limitResetsOn={limitResetsOn}
            stoppedRef={stoppedRef}
            offline={offline}
            view={view}
          />
        </View>
      )}
    </View>
  );
}

/**
 * The section on the app's own clients, flags and connection, as the signed-in layout gives it to
 * the page help (`PageHelpAskContext`). Mounted only inside the open help, so a closed one reads
 * nothing; with the `ask` flag off it reads no status either.
 */
function AppAskSection({ page }: { page: AskPage }) {
  const offline = useContext(ShellContext)?.offline ?? false;
  const features = useFeatures({ enabled: !offline });
  const client = useAskClient();
  if (!askFlagOn(features)) {
    return null;
  }
  return (
    <AskSection
      page={page}
      client={client}
      features={features}
      offline={offline}
      onReport={() => void reportAiAnswer()}
    />
  );
}

/** `AppAskSection` for a page, as `PageHelpAskContext` takes it. */
export const renderAppAskSection = (page: AskPage): ReactNode => <AppAskSection page={page} />;

/** The consent save's failure: read out on Android by its live region, on iOS by the hook. */
function ConsentFailed() {
  useAnnounceOnIos(ASK_COPY.consent.failed);
  return (
    <Text
      textStyle="body.sm"
      color="danger"
      accessibilityLiveRegion="polite"
      testID="ask-consent-failed"
    >
      {ASK_COPY.consent.failed}
    </Text>
  );
}

/**
 * One line under the questions, read out once when it appears or changes: on Android by its live
 * region, and on iOS (`announce`) by an announcement, for the lines that arrive after a press.
 */
function Line({
  text,
  testID,
  announce = false,
  ref,
}: {
  text: string;
  testID: string;
  announce?: boolean;
  ref?: Ref<TextRef>;
}) {
  useAnnounceOnIos(announce ? text : null);
  return (
    <Text
      textStyle="body.sm"
      color="secondary"
      accessibilityLiveRegion="polite"
      ref={ref}
      testID={testID}
    >
      {text}
    </Text>
  );
}

/** The one line under the questions: progress, why there is no answer, or the allowance. */
function ViewLine({
  left,
  limit,
  limitResetsOn,
  stoppedRef,
  offline,
  view,
}: {
  left: number;
  limit: number;
  limitResetsOn: string | null;
  stoppedRef: Ref<TextRef>;
  offline: boolean;
  view: AskView;
}) {
  if (view.kind === "writing") {
    return <Line announce testID="ask-writing" text={ASK_COPY.writing} />;
  }
  if (offline) {
    return <Line ref={stoppedRef} testID="ask-offline" text={ASK_COPY.offline} />;
  }
  if (view.kind === "missing") {
    // The phone's help sits on the Budget page itself, so the line names the figure, no link.
    return <Line announce testID="ask-missing" text={missingText(view.response)} />;
  }
  if (view.kind === "failed") {
    return <Line announce testID="ask-fallback" text={view.line} />;
  }
  if (limitResetsOn !== null) {
    return (
      <Line
        announce={view.kind === "limit"}
        ref={stoppedRef}
        testID="ask-limit"
        text={limitLine(limit, limitResetsOn)}
      />
    );
  }
  return <Line testID="ask-allowance" text={allowanceLine(left, limit)} />;
}
