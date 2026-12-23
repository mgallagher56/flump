import { FEATURE_NAME, FEATURE_REVIEW_STEPS, FeatureState } from "@flump/api-contract";
import type { AdminFeatureDto } from "@flump/api-contract";
import { Rocket } from "@flump/icons/web";
import {
  Button,
  CollapsibleSection,
  controlProps,
  FormField,
  InlineAlert,
  Select,
  StatusBadge,
  VisuallyHidden,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { useFetcher } from "react-router";
import {
  formatRolloutDate,
  isMoveUp,
  missingSteps,
  ROLLOUT_ACTION,
  STATE_LABEL,
  STATE_OPTIONS,
  STEP_LABEL,
} from "../../rolloutAdmin";
import { AddReviewForm } from "../AddReviewForm/AddReviewForm";
import type { AddReviewValues } from "../AddReviewForm/AddReviewForm";
import { ReviewChecklist } from "../ReviewChecklist/ReviewChecklist";
import {
  flagBlock,
  flagCard,
  flagMeta,
  flagStateForm,
  flagStateRow,
  flagSubheading,
} from "./FeatureFlagCard.styles";

export const STATE_SAVE_ERROR = "We could not save the state. Nothing has changed. Try again.";
const REVIEW_SAVE_ERROR = "We could not record the step. Try again.";
const DELETE_ERROR = "We could not delete that record. It is still here. Try again.";

interface ActionResult {
  success: boolean;
  error?: string;
}

const STATE_TONE = { off: "neutral", testers: "info", on: "positive" } as const;

export interface FeatureFlagCardProps {
  feature: AdminFeatureDto;
  /** Today's UK date (YYYY-MM-DD), the latest date a step can be recorded on. */
  today: string;
  /** Whether the area shows its form: the list opens one at a time. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** "The default is On. You set this on 4 Dec 2026." */
function savedLine(feature: AdminFeatureDto): string {
  const isDefault = feature.state === feature.defaultState;
  const defaultPart = isDefault
    ? `This is the default (${STATE_LABEL[feature.defaultState]}).`
    : `The default is ${STATE_LABEL[feature.defaultState]}.`;
  const savedPart =
    feature.saved && feature.updatedAt
      ? ` You set this on ${formatRolloutDate(feature.updatedAt)}.`
      : " You have not set it.";
  return `${defaultPart}${savedPart}`;
}

/**
 * One area on the rollout page. Closed, a line: its name, state and how many steps are recorded.
 * Open, its state with a control to change it, the review checklist and a
 * form to record a step. The gate is advisory: moving up with steps missing is allowed, and the
 * card names the missing steps first. A state change sends the version it read (If-Match), so a
 * change made elsewhere is refused and the page reloads.
 */
export const FeatureFlagCard: FC<FeatureFlagCardProps> = ({
  feature,
  today,
  open,
  onOpenChange,
}) => {
  // One fetcher per kind of change, keyed by area, so each shows its own outcome.
  const stateUpdate = useFetcher<ActionResult>({ key: `rollout-state-${feature.key}` });
  const review = useFetcher<ActionResult>({ key: `rollout-review-${feature.key}` });
  const remove = useFetcher<ActionResult>({ key: `rollout-delete-${feature.key}` });
  const name = FEATURE_NAME[feature.key];

  const [selected, setSelected] = useState<string>(feature.state);
  // A saved change (here or elsewhere) reloads the page: show the state as saved. Adjusted while
  // rendering, as React advises for state that follows a prop.
  const [shownState, setShownState] = useState(feature.state);
  if (shownState !== feature.state) {
    setShownState(feature.state);
    setSelected(feature.state);
  }

  // A fresh, empty form after each recorded step.
  const [formRound, setFormRound] = useState(0);
  const [seenReview, setSeenReview] = useState<ActionResult | undefined>(undefined);
  if (review.state === "idle" && review.data !== seenReview) {
    setSeenReview(review.data);
    if (review.data?.success) {
      setFormRound((round) => round + 1);
    }
  }

  const failure = (fetcher: { state: string; data?: ActionResult }, fallback: string) =>
    fetcher.state === "idle" && fetcher.data && !fetcher.data.success
      ? (fetcher.data.error ?? fallback)
      : null;
  const stateError = failure(stateUpdate, STATE_SAVE_ERROR);
  const reviewError = failure(review, REVIEW_SAVE_ERROR);
  const removeError = failure(remove, DELETE_ERROR);
  const savingState = stateUpdate.state !== "idle";

  const missing = missingSteps(feature.reviews);
  const recorded = FEATURE_REVIEW_STEPS.length - missing.length;
  const parsedSelected = FeatureState.safeParse(selected);
  const movingUp = parsedSelected.success && isMoveUp(feature.state, parsedSelected.data);
  const recordedLine = `${recorded} of ${FEATURE_REVIEW_STEPS.length} steps recorded.`;
  const stateId = `rollout-${feature.key}-state`;

  const saveState = (event: FormEvent) => {
    event.preventDefault();
    if (!parsedSelected.success || parsedSelected.data === feature.state || savingState) {
      return;
    }
    const fields = { intent: "setState", key: feature.key, state: parsedSelected.data };
    // The version read, only when a state is saved: an unsaved area has none.
    const version = feature.saved ? feature.updatedAt : null;
    void stateUpdate.submit(version ? { ...fields, version } : fields, {
      method: "POST",
      action: ROLLOUT_ACTION,
    });
  };

  const addReview = (values: AddReviewValues) => {
    void review.submit(
      { intent: "addReview", key: feature.key, ...values },
      { method: "POST", action: ROLLOUT_ACTION },
    );
  };

  const deleteReview = (id: string) => {
    void remove.submit(
      { intent: "deleteReview", key: feature.key, id },
      { method: "POST", action: ROLLOUT_ACTION },
    );
  };

  return (
    <CollapsibleSection
      icon={Rocket}
      id={`rollout-${feature.key}`}
      open={open}
      summary={recordedLine}
      title={name}
      titleAddon={
        <StatusBadge variant={STATE_TONE[feature.state]}>{STATE_LABEL[feature.state]}</StatusBadge>
      }
      onOpenChange={onOpenChange}
    >
      <div className={flagCard()}>
        <p className={flagMeta()}>{savedLine(feature)}</p>

        <form className={flagStateForm()} noValidate onSubmit={saveState}>
          <div className={flagStateRow()}>
            <FormField id={stateId} label={`State of ${name}`}>
              {(field) => (
                <Select
                  {...controlProps(field)}
                  disabled={savingState}
                  options={STATE_OPTIONS}
                  value={selected}
                  onChange={(event) => setSelected(event.target.value)}
                />
              )}
            </FormField>
            <Button
              disabled={savingState || selected === feature.state}
              size="sm"
              type="submit"
              variant="outline"
            >
              {savingState ? "Saving…" : "Save state"}
              <VisuallyHidden>{` of ${name}`}</VisuallyHidden>
            </Button>
          </div>
          {movingUp && missing.length > 0 ? (
            <InlineAlert tone="warning">
              {`Not recorded yet: ${missing.map((step) => STEP_LABEL[step]).join("; ")}. You can still save.`}
            </InlineAlert>
          ) : null}
          {stateError ? <InlineAlert tone="danger">{stateError}</InlineAlert> : null}
        </form>

        <div className={flagBlock()}>
          <h3 className={flagSubheading()}>Review steps</h3>
          <p className={flagMeta()}>{recordedLine}</p>
          <ReviewChecklist
            featureName={name}
            pendingId={remove.state !== "idle" ? String(remove.formData?.get("id") ?? "") : null}
            reviews={feature.reviews}
            onDelete={deleteReview}
          />
          {removeError ? <InlineAlert tone="danger">{removeError}</InlineAlert> : null}
        </div>

        <div className={flagBlock()}>
          <h3 className={flagSubheading()}>Record a step</h3>
          <AddReviewForm
            error={reviewError}
            featureName={name}
            idPrefix={`rollout-${feature.key}-review`}
            key={formRound}
            pending={review.state !== "idle"}
            today={today}
            onSubmit={addReview}
          />
        </div>
      </div>
    </CollapsibleSection>
  );
};
