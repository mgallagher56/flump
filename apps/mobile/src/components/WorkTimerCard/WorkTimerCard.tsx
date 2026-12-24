/**
 * Web's `WorkTimerCard` (Work log page): start a timer for a task, see it run and stop it to save
 * the time to the work log (owner, 21 Dec 2026; one timer at a time). The timer lives on Flump's
 * server, so the time is read from its start, never counted here: closing the app loses nothing.
 * Starting, stopping and discarding need the connection.
 */
import type { StartWorkTimerRequest, WorkTimerDto } from "@flump/api-contract";
import {
  buildStartWorkTimerRequest,
  formatWorkTimerElapsed,
  validateStartWorkTimerFields,
  WORK_TIMER_COPY,
  WORK_TIMER_LONG_RUN_MS,
  WORK_TIMER_STARTED_AGO_MINUTES,
  workTimerAddsToLine,
  workTimerEntryLabel,
  workTimerStartedAgoLabel,
  workTimerTaskLine,
} from "@flump/finance-engine/invoicing";
import type {
  StartWorkTimerFieldErrors,
  WorkTimerStartedAgo,
} from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./WorkTimerCard.styles";

const C = WORK_TIMER_COPY;
const NEW_TASK = "new";

interface WorkTimerEntryChoice {
  id: string;
  date: string;
  description: string;
  clientName: string | null;
}

export interface WorkTimerCardProps {
  /** The running timer, or null when none is running. */
  timer: WorkTimerDto | null;
  /** Unbilled entries the time can be added to, newest first. */
  entries: ReadonlyArray<WorkTimerEntryChoice>;
  /** The settings' default hourly rate, or null. */
  defaultHourlyRate: number | null;
  /** A start, stop or discard is on its way. */
  busy?: boolean;
  /** No connection: the buttons say so and send nothing. */
  offline?: boolean;
  /** A refusal or failure line from the last write. */
  error?: string | null;
  /** The clock the running time is read from (tests and the gallery fix it). */
  now?: () => Date;
  onStart: (payload: StartWorkTimerRequest) => void;
  /** Stop the timer with this id (the one shown), saving its time. */
  onStop: (timerId: string) => void;
  /** Discard the timer with this id (the one shown). */
  onDiscard: (timerId: string) => void;
  /** Defaults to "work-timer". */
  testID?: string;
}

const formatEntryDate = (iso: string) => formatDate(iso, { placeholder: iso });

export function WorkTimerCard({
  timer,
  entries,
  defaultHourlyRate,
  busy = false,
  offline = false,
  error = null,
  now = () => new Date(),
  onStart,
  onStop,
  onDiscard,
  testID = "work-timer",
}: WorkTimerCardProps) {
  const styles = createStyles(useTheme());
  const [formOpen, setFormOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  return (
    <View style={styles.base} testID={testID}>
      {timer ? (
        <RunningTimer
          timer={timer}
          entries={entries}
          busy={busy}
          offline={offline}
          now={now}
          onStop={() => onStop(timer.id)}
          onDiscard={() => setDiscardOpen(true)}
          testID={testID}
        />
      ) : formOpen ? (
        <StartTimerForm
          entries={entries}
          defaultHourlyRate={defaultHourlyRate}
          offline={offline}
          onCancel={() => setFormOpen(false)}
          onStart={(payload) => {
            setFormOpen(false);
            onStart(payload);
          }}
          testID={testID}
        />
      ) : (
        <>
          <SectionHeader title={C.title} description={C.startDescription} />
          <Button
            label={C.startButton}
            icon="play"
            variant="secondary"
            pending={busy}
            disabled={offline}
            onPress={() => setFormOpen(true)}
            testID={`${testID}-start`}
          />
        </>
      )}
      {offline ? (
        <InlineAlert tone="info" message={C.needsConnection} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <ConfirmDialog
        visible={discardOpen && timer !== null}
        title={C.discardTitle}
        message={C.discardDescription}
        confirmLabel={C.discardConfirm}
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => {
          setDiscardOpen(false);
          if (timer) {
            onDiscard(timer.id);
          }
        }}
      />
    </View>
  );
}

function RunningTimer({
  timer,
  entries,
  busy,
  offline,
  now,
  onStop,
  onDiscard,
  testID,
}: {
  timer: WorkTimerDto;
  entries: ReadonlyArray<WorkTimerEntryChoice>;
  busy: boolean;
  offline: boolean;
  now: () => Date;
  onStop: () => void;
  onDiscard: () => void;
  testID: string;
}) {
  const styles = createStyles(useTheme());
  const startedMs = Date.parse(timer.startedAt);
  const [nowMs, setNowMs] = useState(() => now().getTime());
  // The latest clock without restarting the tick when a parent passes a new function.
  const clock = useRef(now);
  useEffect(() => {
    clock.current = now;
  }, [now]);
  useEffect(() => {
    const tick = setInterval(() => setNowMs(clock.current().getTime()), 1000);
    return () => clearInterval(tick);
  }, []);
  const target = entries.find((entry) => entry.id === timer.workLogEntryId);

  return (
    <>
      <View style={styles.running}>
        <Text textStyle="heading.sm" accessibilityRole="header">
          {C.runningTitle}
        </Text>
        <Text
          textStyle="numeric.kpi"
          tabular
          accessibilityRole="timer"
          testID={`${testID}-elapsed`}
        >
          {formatWorkTimerElapsed(startedMs, nowMs)}
        </Text>
        <Text testID={`${testID}-task`}>{workTimerTaskLine(timer)}</Text>
        <Text textStyle="body.sm" color="secondary">
          {target ? workTimerAddsToLine(formatEntryDate(target.date)) : C.addsToNewEntry}
        </Text>
      </View>
      {nowMs - startedMs > WORK_TIMER_LONG_RUN_MS ? (
        <InlineAlert tone="info" message={C.longRun} testID={`${testID}-long-run`} />
      ) : null}
      <View style={styles.actions}>
        <Button
          label={C.stop}
          pending={busy}
          disabled={offline}
          onPress={onStop}
          testID={`${testID}-stop`}
        />
        <Button
          label={C.discard}
          variant="ghost"
          disabled={busy || offline}
          onPress={onDiscard}
          testID={`${testID}-discard`}
        />
      </View>
    </>
  );
}

function StartTimerForm({
  entries,
  defaultHourlyRate,
  offline,
  onCancel,
  onStart,
  testID,
}: {
  entries: ReadonlyArray<WorkTimerEntryChoice>;
  defaultHourlyRate: number | null;
  offline: boolean;
  onCancel: () => void;
  onStart: (payload: StartWorkTimerRequest) => void;
  testID: string;
}) {
  const styles = createStyles(useTheme());
  const [entryId, setEntryId] = useState<string>(NEW_TASK);
  const [description, setDescription] = useState("");
  const [clientName, setClientName] = useState("");
  const [rateValue, setRateValue] = useState<number | null>(defaultHourlyRate);
  const [rateText, setRateText] = useState(
    defaultHourlyRate === null ? "" : String(defaultHourlyRate),
  );
  const [startedAgo, setStartedAgo] = useState<WorkTimerStartedAgo>(0);
  // As the work log form: the lines show on a press and clear on the next edit.
  const [errors, setErrors] = useState<StartWorkTimerFieldErrors>({});
  const isNewTask = entryId === NEW_TASK;

  const submit = () => {
    if (offline) {
      return;
    }
    const input = {
      entryId: isNewTask ? null : entryId,
      description,
      clientName,
      hourlyRateText: rateText,
      startedAgoMinutes: startedAgo,
    };
    const payload = buildStartWorkTimerRequest(input);
    if (payload === null) {
      setErrors(validateStartWorkTimerFields(input));
      return;
    }
    onStart(payload);
  };

  return (
    <>
      <SectionHeader title={C.startTitle} description={C.startDescription} />
      {entries.length > 0 ? (
        <FormField label={C.taskLabel}>
          <SelectField
            label={C.taskLabel}
            options={[
              { value: NEW_TASK, label: C.newTask },
              ...entries.map((entry) => ({
                value: entry.id,
                label: workTimerEntryLabel(entry, formatEntryDate(entry.date)),
              })),
            ]}
            value={entryId}
            onChange={(next) => {
              setEntryId(next);
              setErrors({});
            }}
            testID={`${testID}-task-choice`}
          />
        </FormField>
      ) : null}
      {isNewTask ? (
        <>
          <FormField label={C.descriptionLabel} error={errors.description}>
            <TextField
              value={description}
              onChangeText={(text) => {
                setDescription(text);
                setErrors((prev) => ({ ...prev, description: undefined }));
              }}
              accessibilityLabel={C.descriptionLabel}
              autoComplete="off"
              maxLength={500}
              testID={`${testID}-description`}
            />
          </FormField>
          <FormField label={C.clientLabel} error={errors.clientName}>
            <TextField
              value={clientName}
              onChangeText={(text) => {
                setClientName(text);
                setErrors((prev) => ({ ...prev, clientName: undefined }));
              }}
              accessibilityLabel={C.clientLabel}
              autoComplete="off"
              testID={`${testID}-client`}
            />
          </FormField>
          <FormField label={C.rateLabel} error={errors.rate}>
            <CurrencyInput
              value={rateValue}
              onValueChange={(parsed, text) => {
                setRateValue(parsed);
                // Formatted numbers stay clean for the engine's check; typed words stay as typed.
                setRateText(parsed !== null ? String(parsed) : text);
                setErrors((prev) => ({ ...prev, rate: undefined }));
              }}
              accessibilityLabel={C.rateLabel}
              testID={`${testID}-rate`}
            />
          </FormField>
        </>
      ) : null}
      <FormField label={C.startedLabel}>
        <SelectField
          label={C.startedLabel}
          options={WORK_TIMER_STARTED_AGO_MINUTES.map((minutes) => ({
            value: String(minutes),
            label: workTimerStartedAgoLabel(minutes),
          }))}
          value={String(startedAgo)}
          onChange={(next) => {
            const minutes = WORK_TIMER_STARTED_AGO_MINUTES.find((m) => String(m) === next);
            if (minutes !== undefined) {
              setStartedAgo(minutes);
            }
          }}
          testID={`${testID}-started`}
        />
      </FormField>
      <View style={styles.actions}>
        <Button
          label={C.startConfirm}
          disabled={offline}
          onPress={submit}
          testID={`${testID}-confirm`}
        />
        <Button label={C.cancel} variant="ghost" onPress={onCancel} testID={`${testID}-cancel`} />
      </View>
    </>
  );
}
