import type { StartWorkTimerRequest, WorkLogEntryDto, WorkTimerDto } from "@flump/api-contract";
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
import { Play } from "@flump/icons/web";
import {
  Button,
  ConfirmDialog,
  controlProps,
  Dialog,
  FormActions,
  formatDate,
  FormField,
  Icon,
  InlineAlert,
  Select,
  TextInput,
} from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import {
  startForm,
  timerActions,
  timerCard,
  timerElapsed,
  timerHeaderRow,
  timerTask,
  timerSaved,
  timerText,
  timerTitle,
} from "./WorkTimerCard.styles";

const C = WORK_TIMER_COPY;
const NEW_TASK = "new";

type WorkTimerEntryChoice = Pick<WorkLogEntryDto, "id" | "date" | "description" | "clientName">;

export interface WorkTimerCardProps {
  /** The running timer, or null when none is running. */
  timer: WorkTimerDto | null;
  /** Unbilled entries the time can be added to, newest first. */
  entries: ReadonlyArray<WorkTimerEntryChoice>;
  /** The settings' default hourly rate as typed text, or empty. */
  defaultRateText: string;
  /** A write is on its way: the buttons wait. */
  pending?: boolean;
  /** "Saved 1.25 hours to Logo design." after a stop. */
  savedLine?: string | null;
  /** The clock the running time is read from (tests and stories fix it). */
  now?: () => Date;
  onStart: (payload: StartWorkTimerRequest) => void;
  /** Stop the timer with this id (the one shown), saving its time. */
  onStop: (timerId: string) => void;
  /** Discard the timer with this id (the one shown). */
  onDiscard: (timerId: string) => void;
}

const formatEntryDate = (iso: string) => formatDate(iso, { placeholder: iso });

/**
 * The work timer (owner, 21 Dec 2026): start a timer for a task, see it run and stop it to save
 * the time to the work log. One timer at a time. The timer lives on the server, so the time is
 * read from its start, never counted here: closing the page loses nothing.
 */
export const WorkTimerCard: FC<WorkTimerCardProps> = ({
  timer,
  entries,
  defaultRateText,
  pending = false,
  savedLine = null,
  now = () => new Date(),
  onStart,
  onStop,
  onDiscard,
}) => {
  const [startOpen, setStartOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const section = useRef<HTMLElement>(null);
  const running = timer !== null;
  const shownRunning = useRef(running);
  // Starting, stopping or discarding takes away the button that was pressed: focus moves to the
  // card's heading instead of dropping to the page.
  useEffect(() => {
    if (shownRunning.current === running) {
      return;
    }
    shownRunning.current = running;
    section.current?.querySelector<HTMLElement>("#work-timer-title")?.focus();
  }, [running]);

  return (
    <section
      ref={section}
      id="work-timer"
      className={timerCard()}
      aria-labelledby="work-timer-title"
      data-testid="work-timer"
    >
      {timer ? (
        <RunningTimer
          timer={timer}
          entries={entries}
          pending={pending}
          now={now}
          onStop={() => onStop(timer.id)}
          onDiscard={() => setDiscardOpen(true)}
        />
      ) : (
        <div className={timerHeaderRow()}>
          <div>
            <h2 id="work-timer-title" tabIndex={-1} className={timerTitle()}>
              {C.title}
            </h2>
            <p className={timerText()}>{C.startDescription}</p>
          </div>
          <Button
            id="work-timer-start"
            data-testid="work-timer-start"
            type="button"
            disabled={pending}
            onClick={() => setStartOpen(true)}
          >
            <Icon icon={Play} size="sm" />
            {C.startButton}
          </Button>
        </div>
      )}
      <p
        id="work-timer-saved"
        className={timerSaved()}
        aria-live="polite"
        data-testid="work-timer-saved"
      >
        {timer ? null : savedLine}
      </p>
      <Dialog
        id="work-timer-start-dialog"
        open={startOpen && timer === null}
        onOpenChange={setStartOpen}
        title={C.startTitle}
        description={C.startDescription}
        size="sm"
      >
        {startOpen ? (
          <StartTimerForm
            entries={entries}
            defaultRateText={defaultRateText}
            onCancel={() => setStartOpen(false)}
            onStart={(payload) => {
              setStartOpen(false);
              onStart(payload);
            }}
          />
        ) : null}
      </Dialog>
      <ConfirmDialog
        id="work-timer-discard-dialog"
        scope="single"
        tone="danger"
        open={discardOpen && timer !== null}
        pending={pending}
        title={C.discardTitle}
        description={C.discardDescription}
        confirmLabel={C.discardConfirm}
        onOpenChange={setDiscardOpen}
        onConfirm={() => {
          setDiscardOpen(false);
          if (timer) {
            onDiscard(timer.id);
          }
        }}
      />
    </section>
  );
};

interface RunningTimerProps {
  timer: WorkTimerDto;
  entries: ReadonlyArray<WorkTimerEntryChoice>;
  pending: boolean;
  now: () => Date;
  onStop: () => void;
  onDiscard: () => void;
}

const RunningTimer: FC<RunningTimerProps> = ({
  timer,
  entries,
  pending,
  now,
  onStop,
  onDiscard,
}) => {
  const startedMs = Date.parse(timer.startedAt);
  const [nowMs, setNowMs] = useState(() => now().getTime());
  // The latest clock without restarting the tick when a parent passes a new function.
  const clock = useRef(now);
  useEffect(() => {
    clock.current = now;
  }, [now]);
  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(clock.current().getTime()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  const target = entries.find((entry) => entry.id === timer.workLogEntryId);

  return (
    <>
      <div className={timerHeaderRow()}>
        <h2 id="work-timer-title" tabIndex={-1} className={timerTitle()}>
          {C.runningTitle}
        </h2>
        <p
          id="work-timer-elapsed"
          role="timer"
          className={timerElapsed()}
          data-testid="work-timer-elapsed"
        >
          {formatWorkTimerElapsed(startedMs, nowMs)}
        </p>
      </div>
      <p id="work-timer-task" className={timerTask()} data-testid="work-timer-task">
        {workTimerTaskLine(timer)}
      </p>
      <p className={timerText()}>
        {target ? workTimerAddsToLine(formatEntryDate(target.date)) : C.addsToNewEntry}
      </p>
      {nowMs - startedMs > WORK_TIMER_LONG_RUN_MS ? (
        <InlineAlert id="work-timer-long-run" data-testid="work-timer-long-run" tone="info">
          {C.longRun}
        </InlineAlert>
      ) : null}
      <div className={timerActions()}>
        <Button
          id="work-timer-stop"
          data-testid="work-timer-stop"
          type="button"
          disabled={pending}
          onClick={onStop}
        >
          {C.stop}
        </Button>
        <Button
          id="work-timer-discard"
          data-testid="work-timer-discard"
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={onDiscard}
        >
          {C.discard}
        </Button>
      </div>
    </>
  );
};

interface StartTimerFormProps {
  entries: ReadonlyArray<WorkTimerEntryChoice>;
  defaultRateText: string;
  onCancel: () => void;
  onStart: (payload: StartWorkTimerRequest) => void;
}

const StartTimerForm: FC<StartTimerFormProps> = ({
  entries,
  defaultRateText,
  onCancel,
  onStart,
}) => {
  const [entryId, setEntryId] = useState<string>(NEW_TASK);
  const [description, setDescription] = useState("");
  const [clientName, setClientName] = useState("");
  const [rateText, setRateText] = useState(defaultRateText);
  const [startedAgo, setStartedAgo] = useState<WorkTimerStartedAgo>(0);
  // As the page's other forms: the lines show on a submit and clear on the next edit.
  const [errors, setErrors] = useState<StartWorkTimerFieldErrors>({});
  const isNewTask = entryId === NEW_TASK;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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
    <form className={startForm()} noValidate onSubmit={handleSubmit}>
      {entries.length > 0 ? (
        <FormField id="work-timer-task-choice" label={C.taskLabel}>
          {(field) => (
            <Select
              {...controlProps(field)}
              data-testid="work-timer-task-choice"
              value={entryId}
              onChange={(e) => {
                setEntryId(e.target.value);
                setErrors({});
              }}
            >
              <option value={NEW_TASK}>{C.newTask}</option>
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {workTimerEntryLabel(entry, formatEntryDate(entry.date))}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      ) : null}
      {isNewTask ? (
        <>
          <FormField
            id="work-timer-description"
            label={C.descriptionLabel}
            error={errors.description}
            required
          >
            {(field) => (
              <TextInput
                {...controlProps(field)}
                data-testid="work-timer-description"
                value={description}
                maxLength={500}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setErrors((prev) => ({ ...prev, description: undefined }));
                }}
              />
            )}
          </FormField>
          <FormField id="work-timer-client" label={C.clientLabel} error={errors.clientName}>
            {(field) => (
              <TextInput
                {...controlProps(field)}
                data-testid="work-timer-client"
                value={clientName}
                onChange={(e) => {
                  setClientName(e.target.value);
                  setErrors((prev) => ({ ...prev, clientName: undefined }));
                }}
              />
            )}
          </FormField>
          <FormField id="work-timer-rate" label={C.rateLabel} error={errors.rate} required>
            {(field) => (
              <TextInput
                {...controlProps(field)}
                data-testid="work-timer-rate"
                inputMode="decimal"
                value={rateText}
                onChange={(e) => {
                  setRateText(e.target.value);
                  setErrors((prev) => ({ ...prev, rate: undefined }));
                }}
              />
            )}
          </FormField>
        </>
      ) : null}
      <FormField id="work-timer-started" label={C.startedLabel}>
        {(field) => (
          <Select
            {...controlProps(field)}
            data-testid="work-timer-started"
            value={String(startedAgo)}
            onChange={(e) => {
              const minutes = WORK_TIMER_STARTED_AGO_MINUTES.find(
                (choice) => String(choice) === e.target.value,
              );
              if (minutes !== undefined) {
                setStartedAgo(minutes);
              }
            }}
          >
            {WORK_TIMER_STARTED_AGO_MINUTES.map((minutes) => (
              <option key={minutes} value={String(minutes)}>
                {workTimerStartedAgoLabel(minutes)}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FormActions>
        <Button
          id="work-timer-cancel"
          data-testid="work-timer-cancel"
          type="button"
          variant="ghost"
          onClick={onCancel}
        >
          {C.cancel}
        </Button>
        <Button id="work-timer-confirm" data-testid="work-timer-confirm" type="submit">
          {C.startConfirm}
        </Button>
      </FormActions>
    </form>
  );
};
