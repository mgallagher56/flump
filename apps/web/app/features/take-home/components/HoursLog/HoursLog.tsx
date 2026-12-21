import type { CreatePayHoursRequest } from "@flump/api-contract";
import {
  HOURS_KIND_OPTIONS,
  HOURS_LOG,
  hoursLogSummary as hoursLogSummaryText,
  hoursOverProblem,
  hoursText,
  removeHoursLabel,
  removeHoursTitle,
} from "@flump/copy/pay";
import {
  daysInPeriod,
  finishedMonthStarts,
  formatHoursStretch,
  formatMonthStart,
  hoursStretch,
  latestWeekStart,
  stretchHasEnded,
} from "@flump/finance-engine";
import type { HoursStretchKind } from "@flump/finance-engine";
import { Clock, Trash2 } from "@flump/icons/web";
import {
  Button,
  Card,
  CollapsibleDrawer,
  ConfirmDialog,
  controlProps,
  DatePicker,
  DecimalInput,
  FormField,
  Icon,
  IconButton,
  InlineAlert,
  PageSection,
  Select,
  Tabs,
} from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import type { PayHoursList } from "../../usePayHours";
import {
  hoursLogActions,
  hoursLogBody,
  hoursLogForm,
  hoursLogKindLabel,
  hoursLogKindRow,
  hoursLogList,
  hoursLogRow,
  hoursLogRowHours,
  hoursLogRowText,
  hoursLogStatus,
  hoursLogSummary,
  numericField,
} from "./HoursLog.styles";

/** Months offered in the month picker: the 12 newest that have ended. */
const MONTHS_OFFERED = 12;

export interface HoursLogProps {
  /** Null while loading. */
  list: PayHoursList | null;
  loadError: string | null;
  usualHoursAWeek: number | null;
  /** Today in London, an ISO date: only stretches that have ended by then can be logged. */
  today: string;
  onAdd: (input: CreatePayHoursRequest) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}

interface RemoveTarget {
  id: string;
  name: string;
}

/**
 * The hours log for people paid by the hour: log a week or a month of hours already worked, see
 * the average the pay figures use, and remove a stretch logged by mistake (after a confirm).
 */
export const HoursLog: FC<HoursLogProps> = ({
  list,
  loadError,
  usualHoursAWeek,
  today,
  onAdd,
  onRemove,
}) => {
  const months = finishedMonthStarts(today, MONTHS_OFFERED);
  const [kind, setKind] = useState<HoursStretchKind>("week");
  const [weekStart, setWeekStart] = useState("");
  const [monthStart, setMonthStart] = useState(months[0] ?? "");
  const [hours, setHours] = useState<number | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);
  const [hoursError, setHoursError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<RemoveTarget | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  // What the last save or remove did, said once it went through (as the paid-off-by month's
  // "Month saved."): the form only empties, and a removed row's button takes focus with it.
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const statusRef = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    if (statusNote) {
      statusRef.current?.focus();
    }
  }, [statusNote]);

  const submit = async () => {
    const day = kind === "week" ? weekStart : monthStart;
    const stretch = day ? hoursStretch(kind, day) : null;
    // Most hours a stretch holds: 24 for each of its days (7 for a week, the month's days).
    const maxHours = stretch ? 24 * daysInPeriod(stretch.periodStart, stretch.periodEnd) : 0;
    const nextDayError = !stretch
      ? HOURS_LOG.dayProblem
      : stretchHasEnded(stretch, today)
        ? null
        : HOURS_LOG.weekNotEnded;
    const nextHoursError =
      hours === null
        ? HOURS_LOG.hoursProblem
        : stretch && hours > maxHours
          ? hoursOverProblem(maxHours)
          : null;
    setDayError(nextDayError);
    setHoursError(nextHoursError);
    setFormError(null);
    setStatusNote(null);
    if (!stretch || hours === null || nextDayError || nextHoursError) {
      return;
    }
    setSaving(true);
    try {
      await onAdd({ ...stretch, hours });
      setHours(null);
      setWeekStart("");
      setStatusNote(HOURS_LOG.logged);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget) {
      return;
    }
    setRemoving(true);
    setRemoveError(null);
    try {
      await onRemove(removeTarget.id);
      setRemoveTarget(null);
      setStatusNote(HOURS_LOG.removed);
    } catch (error) {
      setRemoveError(error instanceof Error ? error.message : String(error));
    } finally {
      setRemoving(false);
    }
  };

  const entries = list?.entries ?? [];

  return (
    <PageSection
      description={HOURS_LOG.description}
      headingId="hours-log-heading"
      icon={Clock}
      id="hours-log"
      title={HOURS_LOG.title}
      tone="neutral"
    >
      <Card grain="standard">
        <div className={hoursLogBody()} data-testid="hours-log" id="hours-log-body">
          {loadError ? (
            <InlineAlert tone="danger">{loadError}</InlineAlert>
          ) : (
            <p className={hoursLogSummary()} data-testid="hours-log-summary" id="hours-log-summary">
              {hoursLogSummaryText(list?.loggedHoursAWeek ?? null, usualHoursAWeek)}
            </p>
          )}
          <form
            className={hoursLogForm()}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className={hoursLogKindRow()}>
              <p aria-hidden="true" className={hoursLogKindLabel()}>
                {HOURS_LOG.kindLabel}
              </p>
              <Tabs
                aria-label={HOURS_LOG.kindLabel}
                items={[...HOURS_KIND_OPTIONS]}
                size="sm"
                value={kind}
                onValueChange={(value) => {
                  setKind(value === "month" ? "month" : "week");
                  setDayError(null);
                }}
              />
            </div>
            {kind === "week" ? (
              <FormField
                error={dayError ?? undefined}
                id="hours-week-start"
                label={HOURS_LOG.firstDay}
              >
                {(field) => (
                  <DatePicker
                    {...controlProps(field)}
                    clearable={false}
                    max={latestWeekStart(today)}
                    value={weekStart}
                    onValueChange={setWeekStart}
                  />
                )}
              </FormField>
            ) : (
              <FormField id="hours-month" label={HOURS_LOG.month}>
                {(field) => (
                  <Select
                    {...controlProps(field)}
                    data-testid="hours-month"
                    options={months.map((start) => ({
                      value: start,
                      label: formatMonthStart(start),
                    }))}
                    value={monthStart}
                    onChange={(event) => setMonthStart(event.target.value)}
                  />
                )}
              </FormField>
            )}
            <FormField
              error={hoursError ?? undefined}
              id="hours-worked-input"
              label={HOURS_LOG.hoursWorked}
            >
              {(field) => (
                <DecimalInput
                  {...controlProps(field)}
                  className={numericField()}
                  data-testid="hours-worked-input"
                  min={0}
                  suffix="hours"
                  value={hours}
                  onValueChange={setHours}
                />
              )}
            </FormField>
            {formError ? (
              <div className={hoursLogActions()}>
                <InlineAlert tone="danger">{formError}</InlineAlert>
              </div>
            ) : null}
            <div className={hoursLogActions()}>
              <Button data-testid="hours-log-add" pending={saving} size="sm" type="submit">
                {HOURS_LOG.add}
              </Button>
            </div>
          </form>
          {statusNote ? (
            <output
              className={hoursLogStatus()}
              data-testid="hours-log-status"
              id="hours-log-status"
              ref={statusRef}
              tabIndex={-1}
            >
              {statusNote}
            </output>
          ) : null}
          {entries.length > 0 ? (
            <CollapsibleDrawer title={HOURS_LOG.show} variant="quiet">
              <ul className={hoursLogList()} data-testid="hours-log-list">
                {entries.map((entry) => {
                  const name = formatHoursStretch(entry.periodStart, entry.periodEnd);
                  return (
                    <li key={entry.id} className={hoursLogRow()}>
                      <span className={hoursLogRowText()}>
                        <span>{name}</span>
                        <span className={hoursLogRowHours()}>{hoursText(entry.hours)}</span>
                      </span>
                      <IconButton
                        data-testid={`remove-hours-${entry.id}`}
                        id={`remove-hours-${entry.id}`}
                        label={removeHoursLabel(name)}
                        size="sm"
                        variant="dangerSubtle"
                        onClick={() => {
                          setRemoveError(null);
                          setStatusNote(null);
                          setRemoveTarget({ id: entry.id, name });
                        }}
                      >
                        <Icon icon={Trash2} size="sm" />
                      </IconButton>
                    </li>
                  );
                })}
              </ul>
            </CollapsibleDrawer>
          ) : null}
        </div>
      </Card>
      <ConfirmDialog
        confirmLabel={HOURS_LOG.removeConfirm}
        description={HOURS_LOG.removeMessage}
        error={removeError}
        id="remove-hours-dialog"
        open={removeTarget !== null}
        pending={removing}
        scope="single"
        title={removeTarget ? removeHoursTitle(removeTarget.name) : ""}
        tone="danger"
        onConfirm={confirmRemove}
        onOpenChange={(next) => {
          if (!next && !removing) {
            setRemoveTarget(null);
          }
        }}
      />
    </PageSection>
  );
};
