import { currencyWords } from "@flump/format";
import { Button, CurrencyInput, InlineAlert, StatusBadge, VisuallyHidden } from "@repo/ui";
import { lazy, Suspense } from "react";
import type { FC, KeyboardEvent } from "react";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import { calculatedExplain, doneKind, statementPromptText } from "../../checkInModel";
import type { CheckInAnswer, CheckInStep as CheckInStepModel } from "../../checkInModel";
import { CHECK_IN_COPY, checkInWholePounds, doneText, lastFigureText } from "../../snapshotCopy";
import type { CheckInController } from "../../useCheckIn";
import type { HouseholdCheckIn } from "../../useHouseholdCheckIn";
import type { HouseholdMatchProps } from "../HouseholdMatch/HouseholdMatch";
import {
  actions,
  calculatedBlock,
  calculatedFigure,
  calculatedValue,
  checkInButton,
  controls,
  doneRow,
  doneStatus,
  fieldLabel,
  fieldWrap,
  quietLine,
  stepHead,
  stepMeta,
  stepName,
  stepRoot,
} from "./CheckInStep.styles";

/** Only for a household member with a joint account; without its file the step is as for one person. */
const HouseholdMatch = lazy<FC<HouseholdMatchProps>>(() =>
  import("../HouseholdMatch/HouseholdMatch").then(
    (module) => ({ default: module.HouseholdMatch }),
    () => ({ default: () => null }),
  ),
);

export type CheckInStepLayout = "card" | "row";

export interface CheckInStepProps {
  step: CheckInStepModel;
  checkIn: CheckInController;
  /** `card`: one account per screen (phone). `row`: one row of the desktop list. */
  layout: CheckInStepLayout;
  /** The user chose an answer. The card waits for the save; the list moves on at once. */
  onAnswer: (step: CheckInStepModel, answer: CheckInAnswer) => void;
  /** Save a failed answer again. */
  onRetry: (step: CheckInStepModel) => void;
  /** What a joint account may take from the person's household (E34 C5). */
  household?: HouseholdCheckIn;
  /** The desktop list's keyboard flow (Enter and Tab on the balance field). */
  onFieldKeyDown?: (event: KeyboardEvent<HTMLInputElement>, step: CheckInStepModel) => void;
}

/** The balance field's id (and test id), also used to move focus to a step. */
const checkInFieldId = (accountId: string) => `checkin-value-${accountId}`;
/** The "Keep this figure" button's id, the first control of a calculated step. */
const checkInKeepId = (accountId: string) => `checkin-keep-${accountId}`;
export const checkInHeadingId = (accountId: string) => `checkin-name-${accountId}`;

/** Focus a step's balance field, so typing starts at once. */
export function focusCheckInStep(accountId: string): void {
  document.getElementById(checkInFieldId(accountId))?.focus();
}

/**
 * One account in the monthly check-in, worded and styled the same on a phone card and in the
 * desktop list: the account, its saved balance, the balance field and two choices (Update or No
 * change). A loan or mortgage with a known rate and payment shows its calculated figure instead
 * (no saved balance beside it), with the same field and "Keep this figure" in No change's place.
 * A done step
 * reads as a status ("Updated £3,400") with a Change button.
 */
export const CheckInStep: FC<CheckInStepProps> = ({
  step,
  checkIn,
  layout,
  onAnswer,
  onRetry,
  household,
  onFieldKeyDown,
}) => {
  const id = step.accountId;
  const label = TYPE_LABEL[step.type] ?? step.type;
  // "Current account" named "Current account" needs its type only once.
  const typeLabel = label.toLowerCase() === step.name.toLowerCase() ? null : label;
  const figure = checkIn.figure(id);
  const done = checkIn.isDone(id);
  const saving = checkIn.isSaving(id);
  const draft = checkIn.draft(id);
  const nameEl =
    layout === "card" ? (
      <h3 className={stepName({ layout })} id={checkInHeadingId(id)} tabIndex={-1}>
        {step.name}
      </h3>
    ) : (
      <h3 className={stepName({ layout })} id={checkInHeadingId(id)}>
        {step.name}
      </h3>
    );

  if (done && figure) {
    const status = saving ? CHECK_IN_COPY.saving : doneText(doneKind(step, figure), figure.value);
    const change = (
      <Button
        aria-label={`${CHECK_IN_COPY.change} ${step.name}`}
        data-testid={`checkin-change-${id}`}
        disabled={saving}
        id={`checkin-change-${id}`}
        onClick={() => {
          checkIn.edit(id);
          setTimeout(() => focusCheckInStep(id), 0);
        }}
        size="sm"
        type="button"
        variant="secondary"
      >
        {CHECK_IN_COPY.change}
      </Button>
    );
    if (layout === "row") {
      return (
        <div className={doneRow()}>
          <div className={stepHead()}>
            {nameEl}
            <p
              className={doneStatus()}
              id={`checkin-status-${id}`}
              data-testid={`checkin-status-${id}`}
            >
              {status}
            </p>
          </div>
          {change}
        </div>
      );
    }
    return (
      <div className={stepRoot()}>
        <div className={stepHead()}>
          {nameEl}
          {typeLabel ? <p className={stepMeta()}>{typeLabel}</p> : null}
          {step.calculated ? null : <p className={stepMeta()}>{lastFigureText(step.lastValue)}</p>}
        </div>
        <div className={doneRow()}>
          <p
            className={doneStatus()}
            id={`checkin-status-${id}`}
            data-testid={`checkin-status-${id}`}
          >
            {status}
          </p>
          {change}
        </div>
      </div>
    );
  }

  const calc = step.calculated;
  const fieldLabelText = step.isLiability ? CHECK_IN_COPY.owedNow : CHECK_IN_COPY.newBalance;
  const canRepeat = step.lastValue !== null;
  const offer = household?.offer(step) ?? null;
  const matchFailure = household?.failure?.accountId === id ? household.failure.kind : null;

  return (
    <div className={stepRoot()}>
      <div className={stepHead()}>
        {nameEl}
        {typeLabel ? <p className={stepMeta()}>{typeLabel}</p> : null}
        {/* A calculated step shows its figure, the explain line and the statement prompt only:
            the saved balance beside it ("Current balance: £8,400" by "Calculated £8,402") reads
            as two answers. */}
        {calc ? null : <p className={stepMeta()}>{lastFigureText(step.lastValue)}</p>}
      </div>

      {calc ? (
        <div className={calculatedBlock()}>
          <p className={calculatedFigure()}>
            <StatusBadge variant="neutral">{CHECK_IN_COPY.calculated}</StatusBadge>
            <span className={calculatedValue()}>{checkInWholePounds(calc.value)}</span>
          </p>
          <p className={quietLine()}>{calculatedExplain(calc)}</p>
          {step.statementPrompt ? (
            <p className={quietLine()}>{statementPromptText(step.statementPrompt)}</p>
          ) : null}
        </div>
      ) : null}

      <div className={controls({ layout })}>
        <div className={fieldWrap({ layout })}>
          <label className={fieldLabel()} htmlFor={checkInFieldId(id)}>
            {fieldLabelText}
            {/* Read as "New balance in pounds, Current account": the unit, then the account. */}
            <VisuallyHidden>{` in ${currencyWords()}, ${step.name}`}</VisuallyHidden>
          </label>
          <CurrencyInput
            data-testid={checkInFieldId(id)}
            id={checkInFieldId(id)}
            min={0}
            onKeyDown={onFieldKeyDown ? (event) => onFieldKeyDown(event, step) : undefined}
            onValueChange={(v) => checkIn.setDraft(id, v)}
            value={draft}
          />
        </div>

        <div className={actions({ layout })}>
          <Button
            className={checkInButton({ emphasis: "update", isDisabled: draft === null || saving })}
            data-testid={`checkin-update-${id}`}
            disabled={draft === null}
            id={`checkin-update-${id}`}
            onClick={() => {
              if (draft !== null) {
                onAnswer(step, { kind: "update", value: draft });
              }
            }}
            pending={saving}
            size="sm"
            type="button"
            variant="outline"
          >
            {CHECK_IN_COPY.update}
          </Button>
          {/* A calculated step puts "Keep this figure" where No change sits: the same layout. */}
          {calc ? (
            <Button
              className={checkInButton({ emphasis: "secondary", isDisabled: saving })}
              data-testid={checkInKeepId(id)}
              disabled={saving}
              id={checkInKeepId(id)}
              onClick={() => onAnswer(step, { kind: "keepCalculated" })}
              size="sm"
              type="button"
              variant="outline"
            >
              {CHECK_IN_COPY.keep}
            </Button>
          ) : (
            <Button
              className={checkInButton({
                emphasis: "secondary",
                isDisabled: !canRepeat || saving,
              })}
              data-testid={`checkin-same-${id}`}
              disabled={!canRepeat || saving}
              id={`checkin-same-${id}`}
              onClick={() => onAnswer(step, { kind: "noChange" })}
              size="sm"
              type="button"
              variant="outline"
            >
              {CHECK_IN_COPY.noChange}
            </Button>
          )}
        </div>
      </div>

      {household && (offer || matchFailure) ? (
        <Suspense fallback={null}>
          <HouseholdMatch
            accountId={id}
            accountName={step.name}
            failure={matchFailure}
            offer={offer}
            onMatch={(ref) => household.match(id, ref)}
            onUse={(balance) => {
              checkIn.setDraft(id, balance);
              // On to Update, never into the field: Tab there saves a figure the person did not type.
              setTimeout(() => document.getElementById(`checkin-update-${id}`)?.focus(), 0);
            }}
            saving={household.savingId === id}
            waiting={household.savingId !== null}
          />
        </Suspense>
      ) : null}

      {checkIn.hasError(id) ? (
        <InlineAlert
          action={
            <Button
              data-testid={`checkin-retry-${id}`}
              id={`checkin-retry-${id}`}
              onClick={() => onRetry(step)}
              pending={saving}
              size="sm"
              type="button"
              variant="secondary"
            >
              {CHECK_IN_COPY.tryAgain}
            </Button>
          }
          tone="danger"
        >
          {CHECK_IN_COPY.stepError}
        </InlineAlert>
      ) : null}
    </div>
  );
};
