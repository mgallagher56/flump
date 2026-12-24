import { Button, ProgressBar, useStepTransition } from "@repo/ui";
import { useEffect } from "react";
import type { FC, KeyboardEvent } from "react";
import type { CheckInAnswer, CheckInStep as CheckInStepModel } from "../../checkInModel";
import { CHECK_IN_COPY, checkInProgress } from "../../snapshotCopy";
import type { CheckInController } from "../../useCheckIn";
import type { HouseholdCheckIn } from "../../useHouseholdCheckIn";
import { CheckInStep, checkInHeadingId, focusCheckInStep } from "../CheckInStep/CheckInStep";
import {
  cardBody,
  cardNav,
  cardNavGroup,
  cardRoot,
  cardSurface,
  progress,
} from "./CheckInCard.styles";

export interface CheckInCardProps {
  checkIn: CheckInController;
  /** What a joint account may take from the person's household (E34 C5). */
  household?: HouseholdCheckIn;
}

/**
 * The phone check-in (below md): one account at a time with "3 of 8" over a line that fills to it
 * as the check-in moves on (STYLE-GUIDE 11.1), then one row of quiet
 * buttons: Back, and Next on a done account. The balance field has
 * the focus as each account opens, so typing starts at once and Enter saves it as Update. A
 * confirmed answer is saved before the next account shows, so a failed save stays on its own card
 * with the error.
 */
export const CheckInCard: FC<CheckInCardProps> = ({ checkIn, household }) => {
  const { steps, index, setIndex } = checkIn;
  const step = steps[Math.min(index, steps.length - 1)];
  const { displayedStep, animationState } = useStepTransition(step, index);

  // Each account opens with its balance field focused, the first one too (the sheet keeps focus
  // that is already inside it). A done account (reached with Back, or with "Change a balance" from
  // the summary) focuses its name instead. Only
  // when the account changes: a save on the same account must not move focus.
  useEffect(() => {
    if (!displayedStep) {
      return;
    }
    if (!checkIn.isDone(displayedStep.accountId)) {
      focusCheckInStep(displayedStep.accountId);
    } else {
      document.getElementById(checkInHeadingId(displayedStep.accountId))?.focus();
    }
  }, [displayedStep?.accountId, checkIn]);

  if (!step || !displayedStep) {
    return null;
  }
  const position = steps.indexOf(step) + 1;
  const done = checkIn.isDone(step.accountId);
  const next = position < steps.length ? position : checkIn.nextOpen(position - 1);

  const answer = async (s: CheckInStepModel, a: CheckInAnswer) => {
    if (await checkIn.confirm(s, a)) {
      const n = checkIn.nextOpen(steps.indexOf(s), s.accountId);
      if (n !== -1) {
        setIndex(n);
      }
    }
  };
  // Enter in the balance field saves the typed figure as Update, as in the desktop list.
  const onFieldKeyDown = (event: KeyboardEvent<HTMLInputElement>, s: CheckInStepModel) => {
    if (event.key !== "Enter") {
      return;
    }
    event.preventDefault();
    const draft = checkIn.draft(s.accountId);
    if (draft === null || checkIn.isSaving(s.accountId)) {
      return;
    }
    void answer(s, { kind: "update", value: draft });
  };
  const retry = async (s: CheckInStepModel) => {
    if (await checkIn.retry(s)) {
      const n = checkIn.nextOpen(steps.indexOf(s), s.accountId);
      if (n !== -1) {
        setIndex(n);
      }
    }
  };

  return (
    <div className={cardRoot()} data-testid="checkin-card" id="checkin-card">
      <p className={progress()} data-testid="checkin-progress" id="checkin-progress">
        {checkInProgress(position, steps.length)}
      </p>
      {/* The line says what the words above it do, so it is drawn only. */}
      <div aria-hidden="true" data-testid="checkin-line" id="checkin-line">
        <ProgressBar max={steps.length} size="sm" value={position} />
      </div>
      <div className={cardBody()}>
        <section
          aria-labelledby={checkInHeadingId(displayedStep.accountId)}
          className={cardSurface({ motion: animationState })}
          data-animation={animationState}
        >
          <CheckInStep
            checkIn={checkIn}
            household={household}
            key={displayedStep.accountId}
            layout="card"
            onAnswer={(s, a) => void answer(s, a)}
            onFieldKeyDown={onFieldKeyDown}
            onRetry={(s) => void retry(s)}
            step={displayedStep}
          />
        </section>
        <div className={cardNav()}>
          <div className={cardNavGroup()}>
            {position > 1 ? (
              <Button
                data-testid="checkin-back"
                id="checkin-back"
                onClick={() => setIndex(position - 2)}
                size="sm"
                type="button"
                variant="ghost"
              >
                {CHECK_IN_COPY.back}
              </Button>
            ) : null}
            {done && next !== -1 ? (
              <Button
                data-testid="checkin-next"
                id="checkin-next"
                onClick={() => setIndex(next)}
                size="sm"
                type="button"
                variant="ghost"
              >
                {CHECK_IN_COPY.next}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
