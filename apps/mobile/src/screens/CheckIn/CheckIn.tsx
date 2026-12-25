import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import {
  accountCategory,
  countsTowardNetWorth,
  doneKind,
  selectHouseholdCheckInOffer,
} from "@flump/finance-engine/check-in";
import type { CheckInStep } from "@flump/finance-engine/check-in";
import { currencyWords } from "@flump/format";
import { durations, easings } from "@flump/tokens/native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CurrencyInput } from "../../components/CurrencyInput/CurrencyInput";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FillBar } from "../../components/FillBar/FillBar";
import { FormField } from "../../components/FormField/FormField";
import { HouseholdMatch } from "../../components/HouseholdMatch/HouseholdMatch";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Money } from "../../components/Money/Money";
import { PictureScene } from "../../components/PictureScene/PictureScene";
import { Screen } from "../../components/Screen/Screen";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import {
  CHECK_IN,
  calculatedExplain,
  cardSummary,
  doneText,
  keepRestLabel,
  keptText,
  lastFigureText,
  lastMonthText,
  progressText,
  statementPromptText,
  typeLabel,
} from "../../copy/checkIn";
import { OFFLINE_EDITS, rowNotes } from "../../copy/offline";
import { checkInTarget, isAccountField } from "../../data/checkInEdit";
import { useFeaturesRead } from "../../data/features";
import { useHouseholdCheckIn } from "../../data/household";
import { useOutboxContext, useOutboxState } from "../../data/OutboxProvider";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useCheckInFlow } from "../../features/check-in/checkInFlow";
import type { CheckInFlow } from "../../features/check-in/checkInFlow";
import { useCheckInData } from "../../features/check-in/useCheckInData";
import type { CheckInInputs } from "../../features/check-in/useCheckInData";
import { useSaveCheckIn } from "../../features/check-in/useSaveCheckIn";
import type { MonthReadAgain } from "../../features/check-in/useSaveCheckIn";
import { useEntrance } from "../../theme/entrance";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CheckInDone } from "../CheckInDone/CheckInDone";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles, STEP_TRAVEL } from "./CheckIn.styles";

/** The accounts whose figure for `month` is kept on this phone and not sent yet. */
function useNotSent(month: string): ReadonlySet<string> {
  const { edits } = useOutboxState();
  return useMemo(() => {
    const target = checkInTarget(month);
    const ids = new Set<string>();
    for (const edit of edits) {
      if (edit.kind === "checkIn.save" && edit.target === target) {
        for (const field of Object.keys(edit.body).filter(isAccountField)) {
          ids.add(field);
        }
      }
    }
    return ids;
  }, [edits, month]);
}

/** Whether a check-in of `month` is kept on this phone and not sent yet (a finish alone too). */
function useMonthWaiting(month: string): boolean {
  const { edits } = useOutboxState();
  const target = checkInTarget(month);
  return edits.some((edit) => edit.kind === "checkIn.save" && edit.target === target);
}

/** Under the stack header, which already clears the top edge. */
const EDGES = ["bottom", "left", "right"] as const;

export interface CheckInProps {
  /** Signed in but offline: the cards show, saving is off and says why. */
  offline?: boolean;
  /** For the terms screen. */
  marketingOrigin: string;
  /** Opens the app's add account form (S8) from the empty state. */
  onAddAccount: () => void;
  onClose: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * The monthly check-in (E12 S3, plan 9.6): loading, a failed load (never shown as "no accounts"),
 * the empty state, the walk-through and the summary.
 */
export function CheckIn({
  offline = false,
  marketingOrigin,
  onAddAccount,
  onClose,
  now,
}: CheckInProps) {
  const data = useCheckInData(now);
  // The walk-through runs on one copy of the data: taken once every read has settled (never from a
  // cache that is being fetched again after the last check-in), and kept while it is open, so a
  // background refetch never resets the cards or the answers. Only a figure found changed somewhere
  // else brings newer ones in.
  const [inputs, setInputs] = useState<CheckInInputs | null>(null);
  const settled = data.status === "ready" && !data.fetching ? data.inputs : null;
  useEffect(() => {
    if (settled) {
      setInputs((held) => held ?? settled);
    }
  }, [settled]);
  const held = inputs ?? settled;
  const readAgain = useCallback(
    ({ accounts, details }: MonthReadAgain, moved: ReadonlySet<string>) => {
      const latest = new Map(accounts.map((account) => [String(account.id), account]));
      setInputs(
        (current) =>
          current && {
            ...current,
            details,
            accounts: current.accounts.map((account) =>
              moved.has(String(account.id)) ? (latest.get(String(account.id)) ?? account) : account,
            ),
          },
      );
    },
    [],
  );
  const skeleton = useDelayedLoading(!held && data.status === "loading");

  if (held) {
    return (
      <Walkthrough
        inputs={held}
        offline={offline}
        onReadAgain={readAgain}
        onAddAccount={onAddAccount}
        onClose={onClose}
      />
    );
  }
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    // The terms changed while signed in (PR #939): agree, then read again.
    return <TermsRequired marketingOrigin={marketingOrigin} onRetry={data.retry} />;
  }
  if (data.status === "notSetUp") {
    return <NotSetUp edges={EDGES} />;
  }
  if (data.status === "error") {
    return (
      <Screen edges={EDGES} testID="check-in-load-error">
        <ErrorState
          heading={CHECK_IN.loadErrorHeading}
          body={
            data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
          }
          retryLabel={CHECK_IN.tryAgain}
          retryTestID="check-in-retry"
          onRetry={data.retry}
        />
      </Screen>
    );
  }
  return (
    <Screen edges={EDGES} testID="check-in-loading">
      {skeleton ? <Skeleton label={CHECK_IN.loading} testID="check-in-skeleton" /> : null}
    </Screen>
  );
}

function Walkthrough({
  inputs,
  offline,
  onReadAgain,
  onAddAccount,
  onClose,
}: {
  inputs: CheckInInputs;
  offline: boolean;
  onReadAgain: (latest: MonthReadAgain, moved: ReadonlySet<string>) => void;
  onAddAccount: () => void;
  onClose: () => void;
}) {
  const saver = useSaveCheckIn(inputs.month, inputs.details, onReadAgain);
  const flow = useCheckInFlow(inputs, saver);
  // On a phone that keeps changes to send later (11 December 2026) the check-in works offline and
  // each answer is kept here; otherwise saving is off and says why.
  const keepsEdits = useOutboxContext() !== null;
  const savesLater = offline && keepsEdits;
  const blocked = offline && !keepsEdits;
  const waiting = useMonthWaiting(inputs.month);
  // The shared check-in (E34 C5): asked only while online and only with a joint account to match.
  const asksHousehold =
    !offline && inputs.accounts.some((a) => a.ownership === "joint" && !a.connectionId);
  // It waits for the rollout flags' first read, so a closed area is never asked.
  const flags = useFeaturesRead({ enabled: asksHousehold });
  const household = useHouseholdCheckIn({
    enabled: asksHousehold && !flags.waiting,
    features: flags.features,
  });

  if (flow.steps.length === 0) {
    return (
      <Screen edges={EDGES} testID="check-in-empty">
        <Text>{CHECK_IN.empty}</Text>
        <Button
          label={CHECK_IN.addAccount}
          icon="plus"
          variant="secondary"
          accessibilityRole="link"
          disabled={offline}
          testID="check-in-empty-add-account"
          onPress={onAddAccount}
        />
      </Screen>
    );
  }
  if (flow.finished && flow.summary) {
    return (
      <CheckInDone
        month={flow.month}
        summary={flow.summary}
        onDone={onClose}
        onChangeBalance={flow.reopen}
        waiting={waiting}
      />
    );
  }
  return (
    <Cards
      flow={flow}
      household={household}
      inputs={inputs}
      offline={blocked}
      savesLater={savesLater}
      waiting={waiting}
    />
  );
}

type HouseholdCheckIn = ReturnType<typeof useHouseholdCheckIn>;

function Cards({
  flow,
  household,
  inputs,
  offline,
  savesLater,
  waiting,
}: {
  flow: CheckInFlow;
  household: HouseholdCheckIn;
  inputs: CheckInInputs;
  /** Offline with nowhere to keep a change: saving is off. */
  offline: boolean;
  /** Offline, and each answer is kept on this phone until it reconnects. */
  savesLater: boolean;
  /** Some answer of this month is saved on this phone and not sent yet. */
  waiting: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { steps, index } = flow;
  const step = steps[index] as CheckInStep;
  const position = index + 1;
  const total = steps.length;
  const done = flow.isDone(step.accountId);
  const next = position < total ? position : flow.nextOpen(index);
  const keepCount = flow.keepable.length;
  // An answer saved on this phone since the cards opened (not one left from before).
  const notSentCount = useNotSent(flow.month).size;
  const [notSentAtOpen] = useState(notSentCount);
  const savedHere = waiting && notSentCount > notSentAtOpen;

  // Which side the next card comes from: the right going on, the left going back, and neither for
  // the card the check-in opens on.
  const [shown, setShown] = useState<{ index: number; from: StepSide }>({ index, from: null });
  if (shown.index !== index) {
    setShown({ index, from: index > shown.index ? "right" : "left" });
  }

  // The new position is said without moving focus (plan 9.6 acceptance 11), never on first open.
  const firstCard = useRef(true);
  useEffect(() => {
    if (firstCard.current) {
      firstCard.current = false;
      return;
    }
    AccessibilityInfo.announceForAccessibility(progressText(position, total));
  }, [position, total]);

  return (
    <Screen edges={EDGES} testID="check-in-cards">
      <Text color="secondary" testID="check-in-progress">
        {progressText(position, total)}
      </Text>
      {/* The line says what the words above it do, so it is drawn only. */}
      <FillBar percent={(position / total) * 100} size="sm" testID="check-in-line" />
      {index === 0 ? <Text color="secondary">{CHECK_IN.description}</Text> : null}
      {offline ? <InlineAlert tone="info" message={CHECK_IN.offline} /> : null}
      {savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.checkInNote} testID="check-in-later" />
      ) : null}
      {/*
       * Said once an answer is kept here, as the other forms' toast after a save: by what happened
       * to the save, offline or when Flump could not be reached with the network up.
       */}
      <Toast
        message={flow.lastSave === "kept" && savedHere ? OFFLINE_EDITS.kept : null}
        testID="check-in-saved-here"
      />
      {keepCount >= 2 ? (
        <Button
          label={keepRestLabel(keepCount, keepCount === total)}
          variant="secondary"
          testID="check-in-keep-rest"
          disabled={offline}
          onPress={() => void flow.keepRest()}
        />
      ) : null}
      <Toast
        message={flow.kept !== null ? keptText(flow.kept) : null}
        stays
        testID="check-in-kept"
      />
      <StepArrival key={step.accountId} from={shown.from}>
        <StepCard
          flow={flow}
          household={household}
          inputs={inputs}
          offline={offline}
          position={position}
          step={step}
        />
      </StepArrival>
      <View style={styles.nav}>
        {position > 1 ? (
          <Button
            label={CHECK_IN.back}
            variant="ghost"
            flush="start"
            testID="check-in-back"
            onPress={() => flow.setIndex(index - 1)}
          />
        ) : null}
        {done && next !== -1 ? (
          <Button
            label={CHECK_IN.next}
            variant="ghost"
            flush={position > 1 ? undefined : "start"}
            testID="check-in-next"
            onPress={() => flow.setIndex(next)}
          />
        ) : null}
      </View>
      {flow.canFinish ? (
        <Button
          label={CHECK_IN.finish}
          testID="check-in-finish"
          disabled={offline}
          onPress={() => void flow.finish()}
        />
      ) : null}
      {flow.finishFailed ? <InlineAlert message={CHECK_IN.finishError} /> : null}
      {/* Web's check-in picture, under the first step on a phone (CheckInSheet, A11). */}
      {index === 0 ? <PictureScene scene="check-in" testID="check-in-scene" /> : null}
    </Screen>
  );
}

/** The side a card arrives from, or null for the one already there. */
type StepSide = "left" | "right" | null;

/**
 * The next account's card arriving (STYLE-GUIDE 11.1, "The check-in moves to the next account"):
 * 24 points of travel and a fade over `base`, from the side the person is moving towards. It takes
 * touches and typing from its first frame. With reduced motion the card is simply there.
 */
function StepArrival({ from, children }: { from: StepSide; children: ReactNode }) {
  const arrival = useEntrance({
    duration: durations.base,
    easing: easings.enter,
    enabled: from !== null,
  });
  const travel = from === "left" ? -STEP_TRAVEL : STEP_TRAVEL;
  return (
    <Animated.View
      style={{
        opacity: arrival,
        transform: [
          { translateX: arrival.interpolate({ inputRange: [0, 1], outputRange: [travel, 0] }) },
        ],
      }}
      testID="check-in-arrival"
    >
      {children}
    </Animated.View>
  );
}

function StepCard({
  flow,
  household,
  inputs,
  offline,
  position,
  step,
}: {
  flow: CheckInFlow;
  household: HouseholdCheckIn;
  inputs: CheckInInputs;
  offline: boolean;
  position: number;
  step: CheckInStep;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const id = step.accountId;
  const calc = step.calculated;
  const saving = flow.isSaving(id);
  const draft = flow.draft(id);
  const figure = flow.figure(id);
  const done = flow.isDone(id);
  const notSent = useNotSent(flow.month).has(id);
  // While it saves, the answer is on its way: "Not sent yet" waits for the save to end.
  const waiting = notSent && !saving;
  const status =
    done && figure
      ? saving
        ? CHECK_IN.saving
        : doneText(doneKind(step, figure), figure.value)
      : null;
  const outside = !countsTowardNetWorth(accountCategory(step), inputs.basis);
  const fieldLabel = step.isLiability ? CHECK_IN.owedNow : CHECK_IN.newBalance;
  const type = typeLabel(step.type, step.name);
  const offer = selectHouseholdCheckInOffer(
    step,
    inputs.accounts.find((a) => String(a.id ?? "").toLowerCase() === id),
    flow.month,
    household.data,
  );
  const matchFailure = household.failure?.accountId === id ? household.failure.kind : null;
  const update = () => {
    if (draft !== null) {
      void flow.answer(step, { kind: "update", value: draft });
    }
  };

  return (
    <Card testID="check-in-card">
      {/* One group for screen readers: name, figure, month and position in one sentence. */}
      <View
        accessible
        accessibilityLabel={cardSummary({
          name: step.name,
          figure: calc ? calc.value : step.lastValue,
          lastMonth: step.lastMonth,
          position,
          total: flow.steps.length,
          type,
          outsideNetWorth: outside,
        })}
        style={styles.head}
      >
        <Text accessibilityRole="header" textStyle="heading.sm">
          {step.name}
        </Text>
        {type ? <Text color="secondary">{type}</Text> : null}
        {calc ? null : (
          <Text color="secondary" tabular>
            {lastFigureText(step.lastValue)}
          </Text>
        )}
        <Text color="secondary" tabular>
          {lastMonthText(step.lastMonth)}
        </Text>
        {outside ? <Text color="secondary">{CHECK_IN.outsideNetWorth}</Text> : null}
      </View>

      {flow.wasChanged(id) && !saving ? (
        <InlineAlert message={CONFLICT_MESSAGE} testID="check-in-step-changed" />
      ) : null}

      {calc ? (
        <View style={styles.calculated} testID="check-in-calculated">
          <StatusBadge label={CHECK_IN.calculated} />
          <Money value={calc.value} size="lg" testID="check-in-calculated-figure" />
          <Text color="secondary" tabular>
            {calculatedExplain(calc)}
          </Text>
          {step.statementPrompt ? (
            <Text color="secondary">{statementPromptText(step.statementPrompt)}</Text>
          ) : null}
        </View>
      ) : null}

      {done && figure ? (
        <View style={styles.actions}>
          {/* The answer and "Not sent yet" as one label, so the note is heard with its answer. */}
          <View
            accessible
            accessibilityLabel={rowNotes([
              status,
              waiting ? OFFLINE_EDITS.notSent : null,
            ])?.replaceAll(" · ", ", ")}
            testID="check-in-done-group"
          >
            <Text testID="check-in-done-status" tabular>
              {status}
            </Text>
            {waiting ? (
              <Text color="secondary" testID="check-in-not-sent">
                {OFFLINE_EDITS.notSent}
              </Text>
            ) : null}
          </View>
          <Button
            label={CHECK_IN.change}
            accessibilityLabel={`${CHECK_IN.change} ${step.name}`}
            variant="choice"
            testID="check-in-change"
            disabled={saving || offline}
            onPress={() => flow.edit(id)}
          />
        </View>
      ) : (
        <View style={styles.section}>
          <FormField label={fieldLabel}>
            <CurrencyInput
              value={draft}
              onValueChange={(v) => flow.setDraft(id, v)}
              accessibilityLabel={`${fieldLabel} in ${currencyWords()}, ${step.name}`}
              editable={!saving}
              onSubmitEditing={offline ? undefined : update}
              testID="check-in-input"
            />
          </FormField>
          <View style={styles.actions}>
            <Button
              label={CHECK_IN.update}
              variant="choiceStrong"
              testID="check-in-update"
              disabled={draft === null || offline}
              pending={saving}
              onPress={update}
            />
            {calc ? (
              <Button
                label={CHECK_IN.keep}
                variant="choice"
                testID="check-in-keep"
                disabled={saving || offline}
                onPress={() => void flow.answer(step, { kind: "keepCalculated" })}
              />
            ) : (
              <Button
                label={CHECK_IN.noChange}
                variant="choice"
                testID="check-in-no-change"
                disabled={step.lastValue === null || saving || offline}
                onPress={() => void flow.answer(step, { kind: "noChange" })}
              />
            )}
          </View>
          {offer || matchFailure ? (
            <HouseholdMatch
              accountName={step.name}
              failure={matchFailure}
              offer={offer}
              onMatch={(ref) => household.match(id, ref)}
              onUse={(balance) => flow.setDraft(id, balance)}
              saving={household.savingId === id}
            />
          ) : null}
          {flow.hasError(id) ? (
            <>
              <InlineAlert message={CHECK_IN.stepError} testID="check-in-step-error" />
              <Button
                label={CHECK_IN.tryAgain}
                variant="secondary"
                testID="check-in-retry-save"
                disabled={offline}
                pending={saving}
                onPress={() => void flow.retry(step)}
              />
            </>
          ) : null}
        </View>
      )}
    </Card>
  );
}
